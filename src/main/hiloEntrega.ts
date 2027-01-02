// La entrega de un hilo (mejora 6): al terminar bien, sus cambios van a su rama y, con GitHub, a su PR en borrador, que
// se vigila; si fallan sus comprobaciones, el chat dice qué falló y ofrece «Hacerlo» (o, con «Arreglar solo los PR que
// fallan» encendido, el hilo vuelve a trabajar solo, como mucho 2 veces) y al terminar se sube encima. La parte de git está en hiloRama.ts; aquí, lo que se guarda en el hilo y lo que se le dice.
// Lo que viene del orquestador (enviar, avisar, leer los cambios de una tarea) llega por parámetro: no lo importa.
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tr } from '@shared/i18n'
import type { ChatMessage, SendMessageInput, TaskChangeSet } from '@shared/types'
import { getConfig } from './config'
import { conversationView, hiloInfoOf, inConversation, listConversations, patchHilo } from './conversations'
import { diagnosticarPr, diagnosticoParaEncargo, lineasDeDiagnostico } from './diagnosticoPr'
import { parchesDe } from './agents/guardaMain'
import { emit } from './events'
import { HiloConflict, NothingNew, commitHiloBranch, hiloPrChecks, hiloPrState, openHiloPr, type HiloEdit } from './hiloRama'
import { sendToHilo } from './hilos'
import * as store from './projects'

export interface EntregaDeps {
  push: (m: ChatMessage) => void
  send: (input: SendMessageInput) => Promise<{ runId: string }>
  changes: (projectId: string, taskId: string) => Promise<TaskChangeSet>
  /** Un archivo tal como quedó en una instantánea (null si no existe en ella). */
  fileAt: (projectId: string, commit: string, path: string) => Promise<Buffer | null>
  agentName: (id: string) => string
}

/** Veces que el hilo vuelve a trabajar por las comprobaciones del PR. */
export const CI_FIXES = 2
/** Cada cuánto se miran las comprobaciones y cuántas veces como mucho (unos 40 minutos). */
const WATCH_MS = 2 * 60_000
const WATCH_TRIES = 20

const watching = new Map<string, ReturnType<typeof setTimeout>>()

function say(projectId: string, cid: string, deps: Pick<EntregaDeps, 'push'>, text: string, tone: 'normal' | 'error' = 'normal', extra: Pick<ChatMessage, 'ciOffer'> = {}): Promise<void> {
  return inConversation(projectId, cid, async () => deps.push({ id: randomUUID(), projectId, author: { type: 'system' }, text, createdAt: Date.now(), tone, ...extra }))
}

/** Una entrega por hilo a la vez: dos peticiones que acaban juntas no se pisan la rama. */
const delivering = new Map<string, Promise<void>>()

/**
 * El hilo terminó bien una petición (`runId`): a su rama y a su PR van los cambios de TODAS sus tareas terminadas que aún
 * no estaban (también las de una petición que acabó mientras seguía otra, o que falló a medias). No hace nada si los hilos
 * están apagados o no hay cambios nuevos.
 */
export function deliverHilo(projectId: string, cid: string, runId: string, deps: EntregaDeps): Promise<void> {
  const key = `${projectId}:${cid}`
  const next = (delivering.get(key) ?? Promise.resolve()).then(() => deliverNow(projectId, cid, runId, deps)).catch(() => undefined)
  delivering.set(key, next)
  void next.then(() => {
    if (delivering.get(key) === next) delivering.delete(key)
  })
  return next
}

async function deliverNow(projectId: string, cid: string, runId: string, deps: EntregaDeps): Promise<void> {
  if (getConfig().hilos === false) return
  const info = hiloInfoOf(projectId, cid)
  if (!info) return
  // Lo que espera tu permiso para subirse (o no lo dejaste) no sale: se entrega cuando lo permitas.
  const parches = parchesDe(projectId)
  const already = new Set([...(info.delivered ?? []), ...parches.flatMap((p) => [p.taskId, ...(p.tareas ?? [])])])
  const tasks = conversationView(projectId, cid)
    .tasks.filter((t) => !already.has(t.id) && t.changes && !t.changes.undoneAt && t.status === 'done')
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
  const fixRun = info.ciFixRun === runId
  if (!tasks.length) {
    if (fixRun) await say(projectId, cid, deps, tr('El arreglo de las comprobaciones no cambió ningún archivo: el PR sigue igual.'), 'error')
    return
  }
  // En la carpeta interna de kywai (la que tiene project.json) están también sus chats guardados y su historial: esos
  // archivos son de la app, nunca del hilo.
  const internal = existsSync(join(store.workRoot(projectId), 'project.json'))
  // .ai-cowork/ (entregables, adjuntos…) es siempre de kywai, esté donde esté la carpeta.
  const appFile = (path: string): boolean => path.startsWith('.ai-cowork/') || (internal && (path.startsWith('project.json') || store.APP_DIRS.has(path.split('/')[0]) || path.startsWith('attachments/')))
  const files = new Set<string>()
  // Lo que hizo cada tarea, archivo a archivo (antes → después), de sus instantáneas y no de la carpeta de ahora. Una
  // tarea cuyos cambios no se pudieron leer se deja para la próxima vez (no se da por entregada).
  const edits: HiloEdit[] = []
  const read: typeof tasks = []
  let retenido: string | undefined
  try {
    for (const t of tasks) {
      const set = await deps.changes(projectId, t.id).catch(() => null)
      if (!set) continue
      // Siguió con un archivo de un parche que espera: subirlo sería subir también lo que no has permitido.
      const choca = parches.find((p) => set.files.some((f) => p.archivos?.includes(resolve(store.workRoot(projectId), f.path).replace(/\\/g, '/'))))
      if (choca) {
        retenido = t.runId
        if (t.runId === runId) await say(projectId, cid, deps, tr('No he subido «{title}»: cambia un archivo de «{otra}», que espera tu permiso. Se sube con él cuando digas «súbelo».', { title: t.title, otra: choca.title }))
        continue
      }
      read.push(t)
      for (const f of set.files) {
        if (appFile(f.path)) continue
        files.add(f.path)
        edits.push({ path: f.path, before: await deps.fileAt(projectId, t.changes!.before, f.path), after: await deps.fileAt(projectId, t.changes!.after, f.path) })
      }
    }
  } catch (e) {
    await say(projectId, cid, deps, tr('No pude guardar los cambios del hilo en su rama: {msg}', { msg: e instanceof Error ? e.message : String(e) }), 'error')
    return
  }
  if (retenido !== info.retenido) patchHilo(projectId, cid, (h) => ({ ...h, retenido }))
  const markDelivered = (): void => patchHilo(projectId, cid, (h) => ({ ...h, delivered: [...new Set([...(h.delivered ?? []), ...read.map((t) => t.id)])] }))
  if (!files.size) return markDelivered()
  const title = listConversations(projectId).find((c) => c.id === cid)?.title ?? tr('Hilo')
  // Sin el encargo del chat: puede llevar cosas que no deben ir a un repositorio (quizá público).
  const body = [
    tr('Cambios del hilo «{title}», hechos con kywai.', { title }),
    '',
    ...read.map((t) => `- ${t.title} (${deps.agentName(t.agentId)}${t.verification?.by && t.verification.by !== t.agentId ? `, ${tr('revisó {name}', { name: deps.agentName(t.verification.by) })}` : ''})`)
  ].join('\n')
  const dir = store.workRoot(projectId)
  try {
    const r = await commitHiloBranch({ dir, title, body, files: [...files], edits, ...(info.branch ? { branch: info.branch } : {}) })
    markDelivered()
    const pr = await openHiloPr(dir, r, title, body)
    patchHilo(projectId, cid, (h) => ({ ...h, branch: r.branch, ...(pr ? { prUrl: pr.url } : {}) }))
    emit({ kind: 'conversations.updated', projectId })
    const lines = [
      r.initialized ? tr('La carpeta no usaba git: creé un repositorio local para guardar los cambios de cada hilo en su rama.') : '',
      tr('Los cambios de este hilo están en la rama `{branch}` ({n} archivos), sin tocar tu rama `{base}`.', { branch: r.branch, n: files.size, base: r.base }),
      r.conflicts?.length ? tr('Se quedaron fuera porque chocan con lo que ya hay en la rama: {files}. Júntalos a mano o pide al hilo que lo rehaga.', { files: r.conflicts.map((f) => `\`${f}\``).join(', ') }) : '',
      r.localOnly ? tr('Tu rama `{base}` no está en el remoto: dejé la del hilo solo en este equipo, para no subir commits tuyos.', { base: r.base }) : '',
      pr?.created ? tr('PR en borrador: {url}. Vigilo sus comprobaciones y te digo si algo falla. Tú decides cuándo fusionar.', { url: pr.url }) : pr ? tr('Crea el PR desde aquí: {url}', { url: pr.url }) : r.pushed ? tr('Subida a origin.') : ''
    ].filter(Boolean)
    await say(projectId, cid, deps, lines.join(' '))
    if (pr?.created && r.github) watchHiloPr(projectId, cid, r.github, r.branch, deps)
  } catch (e) {
    if (e instanceof NothingNew) {
      markDelivered()
      if (fixRun) await say(projectId, cid, deps, tr('El arreglo de las comprobaciones no cambió ningún archivo: el PR sigue igual.'), 'error')
      return
    }
    // Un choque no se reintenta igual cada vez: esas tareas se dan por vistas y lo que el hilo rehaga entra nuevo.
    if (e instanceof HiloConflict) markDelivered()
    const msg = e instanceof HiloConflict ? e.message : tr('No pude guardar los cambios del hilo en su rama: {msg}', { msg: e instanceof Error ? e.message : String(e) })
    await say(projectId, cid, deps, msg, 'error')
  }
}

/** Mira las comprobaciones del PR del hilo hasta que acaben: si fallan, el hilo vuelve a trabajar (tope CI_FIXES). */
export function watchHiloPr(projectId: string, cid: string, repo: string, branch: string, deps: EntregaDeps, tries = WATCH_TRIES, every = WATCH_MS): void {
  const prev = watching.get(cid)
  if (prev) clearTimeout(prev)
  const tick = async (left: number): Promise<void> => {
    watching.delete(cid)
    const c = await hiloPrChecks(store.workRoot(projectId), repo, branch)
    // Sin respuesta de GitHub (un fallo puntual) o aún en marcha: se vuelve a mirar más tarde.
    if ((!c || c.pending > 0 || c.total === 0) && left > 1) {
      watching.set(cid, setTimeout(() => void tick(left - 1), every))
      return
    }
    // Un repositorio sin comprobaciones (o que no contestó nunca): no hay nada que anunciar.
    if (!c || c.pending > 0 || c.total === 0) return
    if (!c.failing.length) {
      await say(projectId, cid, deps, tr('Las comprobaciones del PR #{n} pasan.', { n: c.number }))
      return
    }
    const dir = store.workRoot(projectId)
    const diagnostico = await diagnosticarPr(repo, c.failing, dir)
    const lineas = lineasDeDiagnostico(diagnostico).map((l) => `- ${l}`).join('\n')
    if (diagnostico.ajeno) {
      await say(projectId, cid, deps, `${tr('GitHub no arrancó las comprobaciones del PR #{n}', { n: c.number })}\n${lineas}`, 'error')
      return
    }
    const text =
      [
        tr('Fallan las comprobaciones del PR #{n} de este hilo ({url}):', { n: c.number, url: c.url }),
        ...c.failing.map((f) => `- ${f.name}${f.url ? ` (${f.url})` : ''}`),
        '',
        tr('Míralo con `gh pr checks {n}` y `gh run view <id> --log-failed`, arréglalo en la carpeta del proyecto y pasa las pruebas. No cambies de rama ni fusiones nada: al terminar, kywai sube el arreglo a la rama del hilo.', { n: c.number })
      ].join('\n') + diagnosticoParaEncargo(diagnostico)
    if (getConfig().vigilarPr !== true) {
      await say(projectId, cid, deps, `${tr('Fallan las comprobaciones del PR #{n}', { n: c.number })}\n${lineas}`, 'normal', { ciOffer: { number: c.number, request: text } })
      return
    }
    const info = hiloInfoOf(projectId, cid)
    const done = info?.ciFixes ?? 0
    if (done >= CI_FIXES) {
      await say(projectId, cid, deps, tr('Las comprobaciones del PR #{n} siguen fallando tras {k} arreglos: {names}. Míralo tú.', { n: c.number, k: done, names: c.failing.map((f) => f.name).join(', ') }), 'error')
      return
    }
    patchHilo(projectId, cid, (h) => ({ ...h, ciFixes: done + 1 }))
    const sent = await sendToHilo(projectId, cid, { text, filePaths: [] }, deps.send).catch(() => null)
    if (sent?.runId) patchHilo(projectId, cid, (h) => ({ ...h, ciFixRun: sent.runId }))
  }
  watching.set(cid, setTimeout(() => void tick(tries), every))
}

/** Cada cuánto se mira si el PR del hilo se fusionó y durante cuánto (unos 2 días; al abrir kywai se empieza otra vez). */
const MERGE_MS = 10 * 60_000
const MERGE_TRIES = 108
/** Un temporizador que no impide cerrar la app. */
const unref = <T extends ReturnType<typeof setTimeout>>(t: T): T => {
  ;(t as { unref?: () => void }).unref?.()
  return t
}
const mergeWatch = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * Un hilo con PR sigue abierto hasta que el PR se fusiona, como en Claude (27 dic 2026): al fusionarse, se cierra
 * solo y lo dice. Cerrado sin fusionar no lo cierra el vigilante: lo decide quien coordina sabiéndolo. Ya cerrado, o
 * reabierto con otro PR: se deja de mirar el viejo.
 */
export function watchHiloMerge(projectId: string, cid: string, deps: Pick<EntregaDeps, 'push'>, busyNow: () => boolean, onMerged: (url: string) => void, tries = MERGE_TRIES, every = MERGE_MS): void {
  const prev = mergeWatch.get(cid)
  if (prev) clearTimeout(prev)
  const url = hiloInfoOf(projectId, cid)?.prUrl
  // Solo un PR de verdad: la página para crearlo (sin `gh`) no se fusiona nunca.
  if (!url || url === hiloInfoOf(projectId, cid)?.mergedPr || !/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/.test(url)) return
  // Cada vez más espaciado: 10, 20 y 40 min; tras unas 42 h se deja hasta que se abra kywai otra vez.
  const wait = (left: number): number => every * 2 ** Math.min(Math.floor((tries - left) / 36), 2)
  const tick = async (left: number): Promise<void> => {
    mergeWatch.delete(cid)
    const info = hiloInfoOf(projectId, cid)
    if (!info || info.resolved || info.prUrl !== url || info.mergedPr === url) return
    const state = await hiloPrState(store.workRoot(projectId), url)
    if (state === 'MERGED') {
      const now = hiloInfoOf(projectId, cid)
      if (!now || now.resolved || now.prUrl !== url || now.mergedPr === url) return
      // Fusionado, pero el hilo te espera o está trabajando: se mira otra vez más tarde, sin cerrarlo.
      if (busyNow()) {
        if (left > 1) mergeWatch.set(cid, unref(setTimeout(() => void tick(left - 1), wait(left))))
        return
      }
      await say(projectId, cid, deps, tr('El PR de este hilo se fusionó: el hilo queda cerrado.'))
      onMerged(url)
      return
    }
    if (state === 'CLOSED' || left <= 1) return
    mergeWatch.set(cid, unref(setTimeout(() => void tick(left - 1), wait(left))))
  }
  mergeWatch.set(cid, unref(setTimeout(() => void tick(tries), every)))
}
