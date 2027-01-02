// Borrar un chat se lleva también lo que dejó: archivos entregados, adjuntos, notas y capturas de trabajo, lo que se
// anotó de él en la memoria, su registro de pasos, su resumen y sus avisos. Antes solo se quitaba de la lista, y los
// agentes de otro chat encontraban y leían sus archivos (28 dic 2026).
// Los archivos van a la Papelera de este equipo, como al eliminar un proyecto; donde no hay Papelera, se borran.
// No se toca: lo que otro chat también usa, el código de la carpeta del usuario, los documentos de referencia del
// proyecto ni, en un proyecto compartido, los archivos (son de más personas).
import { existsSync, mkdirSync, promises as fsp, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { Attachment, ProjectState } from '@shared/types'
import { deleteChatSummaries } from './chatSummary'
import { listConversations, POR_LIMPIAR, rastroDe } from './conversations'
import { olvidarMirado } from './dondeMirar'
import { emit, emitMobileOnly } from './events'
import { forgetInboxWhere } from './inbox'
import { forgetMemoryFrom } from './memory'
import { NOTES_DIR } from './notasDeTrabajo'
import { forgetBrief } from './projectBrief'
import * as store from './projects'
import { enEntregas, esDelRastro, piezaDe, sinRastro, sumarRastro, type Rastro } from './rastroDeChat'
import { revokeSharesWhere } from './shareLinks'
import { deleteTraces } from './taskTrace'
import { marcarParche, marcasDe, parchesDe } from './agents/guardaMain'
import { clearBoard } from './teamBoard'

export interface LimpiezaDeps {
  /** Hay trabajo en marcha en el proyecto: sus archivos esperan (el equipo podría estar usándolos). */
  busy(projectId: string): boolean
  /** Manda una carpeta a la Papelera; si no se puede, falla y se borra del todo. */
  trash(path: string): Promise<void>
}

/** Carpeta donde se junta todo lo de una limpieza antes de ir a la Papelera (así llega como una sola cosa). */
const JUNTOS = 'kywai-chat-borrado-'
const papelera = (st: ProjectState): string => join(st.project.dir, 'conversaciones', 'borradas')

function names(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

/** Proyectos con chats borrados cuya limpieza no terminó (kywai se cerró a medias o el equipo estaba trabajando). */
export function proyectosPorLimpiar(): string[] {
  return store
    .listProjects()
    .filter((p) => names(join(p.dir, 'conversaciones', 'borradas')).some((n) => n.endsWith(POR_LIMPIAR) || n.startsWith(JUNTOS)))
    .map((p) => p.id)
}

const resta = (a: Set<string>, b: Set<string>): Set<string> => new Set([...a].filter((x) => !b.has(x)))

/** Rutas (relativas a su carpeta) que se van, y qué archivos y adjuntos dejan de estar en el proyecto. */
interface Plan {
  move: Array<{ base: string; rel: string }>
  artifacts: Array<{ id: string; rel: string }>
  attachments: Array<{ id: string; rel: string }>
}

function planDe(st: ProjectState, dead: Rastro, alive: Rastro): Plan {
  const { dir, workDir } = st.project
  const move = new Map<string, { base: string; rel: string }>()
  const go = (base: string | undefined, rel: string): void => {
    if (!base || !store.resolveInProject(base, rel)) return
    move.set(`${base}\0${rel}`, { base, rel })
  }
  const gone = st.artifacts.filter((a) => esDelRastro(a, dead) && !esDelRastro(a, alive))
  const ids = new Set(gone.map((a) => a.id))
  // Una carpeta (una web, una app) en la que otro chat también trabajó se queda entera.
  const shared = new Set(st.artifacts.filter((a) => !ids.has(a.id)).map((a) => piezaDe(a.relPath)))
  const artifacts = gone.filter((a) => !shared.has(piezaDe(a.relPath)))
  for (const a of artifacts) {
    const rel = piezaDe(a.relPath)
    if (rel === 'project.json' || store.APP_DIRS.has(rel.split('/')[0])) continue
    go(dir, rel)
    // De la carpeta del usuario, solo lo que kywai guarda en su subcarpeta: el código es suyo.
    if (enEntregas(rel) && rel.startsWith('.ai-cowork/')) go(workDir, rel)
  }
  const context = new Set(st.contextIds ?? [])
  const attachments = st.attachments.filter((a) => dead.attachments.has(a.id) && !alive.attachments.has(a.id) && !context.has(a.id))
  for (const a of attachments) {
    if (!a.relPath.startsWith('attachments/')) continue
    go(dir, a.relPath)
    if (a.zip && 'dir' in a.zip && a.zip.dir.startsWith('attachments/')) go(dir, a.zip.dir)
    go(workDir, `.ai-cowork/adjuntos/${basename(a.relPath)}`)
  }
  for (const rel of resta(dead.avances, alive.avances)) go(dir, rel)
  for (const id of dead.tasks) for (const base of [dir, workDir]) go(base, `${NOTES_DIR}/${id.slice(0, 8)}`)
  const pair = (a: { id: string; relPath: string }): { id: string; rel: string } => ({ id: a.id, rel: a.relPath })
  return { move: [...move.values()].filter((m) => existsSync(join(m.base, m.rel))), artifacts: artifacts.map(pair), attachments: attachments.map(pair) }
}

async function mover(from: string, to: string): Promise<void> {
  mkdirSync(dirname(to), { recursive: true })
  try {
    await fsp.rename(from, to)
  } catch (e) {
    // La carpeta del usuario puede estar en otro disco.
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
    await fsp.cp(from, to, { recursive: true })
    await fsp.rm(from, { recursive: true, force: true })
  }
}

async function tirar(dir: string, d: LimpiezaDeps): Promise<void> {
  try {
    await d.trash(dir)
  } catch {
    await fsp.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

const running = new Map<string, Promise<boolean>>()

/**
 * Termina de borrar los chats que se quitaron de un proyecto. Devuelve true si queda algo para luego (el equipo está
 * trabajando o un archivo está abierto en otro programa): se puede volver a llamar las veces que haga falta.
 */
export function limpiarBorrados(projectId: string, d: LimpiezaDeps): Promise<boolean> {
  const prev = running.get(projectId)
  const next = (prev ?? Promise.resolve(false)).catch(() => true).then(() => limpiar(projectId, d))
  running.set(projectId, next)
  void next.catch(() => undefined).finally(() => running.get(projectId) === next && running.delete(projectId))
  return next
}

async function limpiar(projectId: string, d: LimpiezaDeps): Promise<boolean> {
  const st = store.getProject(projectId)
  const bin = papelera(st)
  // Lo que ya se había juntado cuando kywai se cerró.
  for (const n of names(bin).filter((x) => x.startsWith(JUNTOS))) await tirar(join(bin, n), d)
  const files = names(bin).filter((n) => n.endsWith(POR_LIMPIAR))
  if (!files.length) return false

  const gone = sinRastro()
  let unread = false
  for (const n of files) {
    try {
      const raw = JSON.parse(readFileSync(join(bin, n), 'utf8')) as { messages?: unknown; tasks?: unknown }
      sumarRastro({ messages: raw.messages, tasks: raw.tasks }, gone)
    } catch {
      /* ilegible: solo se puede borrar su archivo */
    }
  }
  const others = rastroDe(projectId, listConversations(projectId).map((c) => c.id))
  unread = others.unread
  const alive = others.rastro
  const dead: Rastro = {
    artifacts: resta(gone.artifacts, alive.artifacts),
    tasks: resta(gone.tasks, alive.tasks),
    runs: resta(gone.runs, alive.runs),
    attachments: resta(gone.attachments, alive.attachments),
    avances: resta(gone.avances, alive.avances)
  }

  forgetMemoryFrom(projectId, dead)
  deleteChatSummaries(files.map((n) => n.slice(0, -POR_LIMPIAR.length)))
  // Sus cambios siguen en la carpeta y nadie los ha autorizado: siguen sin poder subirse.
  deleteTraces([...dead.tasks], false)
  for (const p of parchesDe(projectId)) if (dead.tasks.has(p.taskId)) marcarParche({ ...p, estado: 'negado' }, marcasDe(p.taskId))
  for (const r of dead.runs) clearBoard(r)
  olvidarMirado(projectId, dead.runs)
  forgetInboxWhere((i) => i.projectId === projectId && ((!!i.runId && dead.runs.has(i.runId)) || (!!i.taskId && dead.tasks.has(i.taskId))))
  if (st.tasks.some((t) => dead.tasks.has(t.id))) {
    st.tasks = st.tasks.filter((t) => !dead.tasks.has(t.id))
    store.scheduleSave(projectId, false)
  }

  if (d.busy(projectId)) return true
  // Compartido con más personas, o con un chat que no se deja leer (¿usa estos archivos?): los archivos se quedan.
  const plan: Plan = st.project.shared || unread ? { move: [], artifacts: [], attachments: [] } : planDe(st, dead, alive)
  const pack = join(bin, `${JUNTOS}${Date.now()}`)
  const moved: string[] = []
  const stuck: string[] = []
  for (const { base, rel } of plan.move) {
    const from = join(base, rel)
    try {
      await mover(from, join(pack, base === st.project.dir ? '' : 'carpeta-del-proyecto', rel))
      moved.push(from)
    } catch (e) {
      stuck.push(rel)
      console.warn('[cowork] no se pudo borrar un archivo de un chat eliminado', rel, (e as Error).message)
    }
  }
  const still = (rel: string): boolean => stuck.some((s) => rel === s || rel.startsWith(`${s}/`))
  const artifactIds = plan.artifacts.filter((a) => !still(a.rel)).map((a) => a.id)
  const attachmentIds = plan.attachments.filter((a) => !still(a.rel)).map((a) => a.id)
  if (artifactIds.length || attachmentIds.length) {
    st.artifacts = st.artifacts.filter((a) => !artifactIds.includes(a.id))
    st.attachments = st.attachments.filter((a) => !attachmentIds.includes(a.id))
    store.scheduleSave(projectId, false)
    emit({ kind: 'files.deleted', projectId, artifactIds, attachmentIds })
    if (attachmentIds.length) emitMobileOnly({ kind: 'attachments.updated', projectId, attachments: JSON.parse(JSON.stringify(st.attachments)) as Attachment[] })
  }
  if (moved.length) {
    revokeSharesWhere((p) => moved.some((m) => p === m || p.startsWith(m + '/') || p.startsWith(m + '\\')))
    forgetBrief(store.workRoot(projectId))
  }
  // El chat, lo último: mientras quede algo sin borrar, es la lista de lo que falta.
  if (!stuck.length) for (const n of files) await mover(join(bin, n), join(pack, n))
  if (existsSync(pack)) await tirar(pack, d)
  return stuck.length > 0
}
