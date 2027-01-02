// @vitest-environment node
// 30 dic 2026: en un hilo la rama la sube kywai (hiloEntrega.ts), no el agente. Sin tu permiso tampoco puede subirla.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
vi.mock('./projectMap', async (real) => ({ ...(await real<object>()), autoMap: () => {}, buildMap: async () => true }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, approvePlan, cancelAll, cancelRun, resumeAfterRestart, sendMessage } from './orchestrator'
import { conversationMessages, inConversation, listConversations } from './conversations'
import * as store from './projects'
import { initAgentSessions } from './agentSessions'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox, openInbox, resolveInboxWhere } from './inbox'
import { answerPermission } from './permissions'
import { parchesDe, setGuardaBase } from './agents/guardaMain'
import { startCoworkMcp, stopCoworkMcp } from './coworkMcp'

vi.setConfig({ testTimeout: 90_000 })
const git = (cwd: string, ...a: string[]): string => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const trabajos: string[] = []
const una = [{ key: 't1', title: 'Arreglar el pago', description: 'Arregla el pago.', agent: 'codex', difficulty: 'medium', deliverable: 'file' }]
let plan: object[] = una
let todo: object | null = null
let vueltas = 0
const BASE = Array.from({ length: 30 }, (_, i) => `linea ${i}\n`).join('')
/** false: cambia los archivos con un comando y no lo avisa. */
let avisa = true
/** La tarea de la ayuda deja algo a medias y falla. */
let falla = false
/** Lo que contesta el agente en vez de trabajar. */
let pregunta = ''
/** Lo que pasa mientras el agente trabaja. */
let mientras: (() => Promise<unknown>) | null = null
/** El archivo que toca al retomar tras un reinicio. */
let alRetomar = ''
const PIDE = 'Arregla el botón de pagar de la tienda. No subas nada sin mi permiso.'

beforeAll(async () => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-mejoras-hilos-'))
  const cfg = loadConfig()
  Object.assign(cfg, { orquestadorLee: false, hilos: true, planApproval: false, planReview: false, soloEncargo: false })
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  store.initProjects(cfg.workspaceRoot)
  initAgentSessions(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  setGuardaBase(join(env.root, 'guarda'))
  await startCoworkMcp(cfg.workspaceRoot)
  const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, sessionId: 's' })
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) return ok(JSON.stringify(todo ?? { reply: 'Va.', hiloTitle: 'Arreglar el pago', tasks: plan }))
      if (o.prompt.includes('VEREDICTO: CUMPLE')) return ok('VEREDICTO: CUMPLE\nok')
      if (!/## Tu tarea: /.test(o.prompt)) return ok('Listo.')
      trabajos.push(o.prompt)
      if (pregunta) return ok(pregunta)
      if (mientras) {
        const dice = mientras
        mientras = null
        await dice()
      }
      if (falla && o.prompt.includes('Tu tarea: Escribir la ayuda')) {
        writeFileSync(join(o.cwd, 'medias.ts'), 'a medias\n')
        o.onFile?.(join(o.cwd, 'medias.ts'))
        return { ok: false as const, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed' as const, errorMessage: 'no arranca' }
      }
      // Dos tareas con el mismo archivo, cada una en una punta.
      const punta = o.prompt.includes('Tu tarea: Cambiar el principio') ? 'linea 0\n' : o.prompt.includes('Tu tarea: Cambiar el final') ? 'linea 29\n' : ''
      if (punta) {
        writeFileSync(join(o.cwd, 'base.ts'), readFileSync(join(o.cwd, 'base.ts'), 'utf8').replace(punta, 'cambiada\n'))
        return ok('El arreglo está hecho.')
      }
      const file = alRetomar || (o.prompt.includes('Tu tarea: Escribir la ayuda') ? 'ayuda.ts' : 'pago.ts')
      writeFileSync(join(o.cwd, file), `export const x = '${file} ${(vueltas += 1)}'\n`)
      if (avisa) o.onFile?.(join(o.cwd, file))
      return ok(`El arreglo está hecho.${o.prompt.includes('Tu tarea: Arreglar el PR 604') ? '\n\nOTROS PR:\n- PR #605: falta validar el permiso' : ''}`)
    }
  })
})
afterAll(() => stopCoworkMcp())

async function hastaElBoton(nombre: string, sub = '', botones = 1, pide = PIDE): Promise<{ projectId: string; ramas: () => string }> {
  const projectId = store.createProject(nombre).id
  const dir = sub ? mkdtempSync(join(tmpdir(), 'aicw-repo-')) : store.workRoot(projectId)
  const bare = mkdtempSync(join(tmpdir(), 'aicw-remoto-'))
  git(bare, 'init', '-q', '--bare')
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'remote', 'add', 'origin', bare)
  writeFileSync(join(dir, 'base.ts'), BASE)
  git(dir, 'add', 'base.ts')
  git(dir, 'commit', '-q', '-m', 'base')
  git(dir, 'push', '-q', '-u', 'origin', 'main')
  if (sub) {
    mkdirSync(join(dir, sub), { recursive: true })
    store.setWorkDir(projectId, join(dir, sub))
  }
  trabajos.length = 0
  await sendMessage({ projectId, text: pide, filePaths: [] })
  await vi.waitFor(() => expect(openInbox().filter((i) => i.kind === 'permission' && i.projectId === projectId)).toHaveLength(botones), { timeout: 30_000 })
  return { projectId, ramas: () => git(bare, 'for-each-ref', '--format=%(refname)') }
}
const boton = (projectId: string) => openInbox().find((i) => i.kind === 'permission' && i.projectId === projectId)
const contesta = async (projectId: string, r: 'once' | 'deny'): Promise<void> => {
  const id = boton(projectId)!.id
  answerPermission(id, r)
  resolveInboxWhere((i) => i.id === id, 'Contestado')
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 30_000 })
}

it('con el no, kywai tampoco sube la rama del hilo', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda A')
  await contesta(projectId, 'deny')
  await new Promise((r) => setTimeout(r, 4000))
  expect(ramas()).toBe('refs/heads/main')
  expect(parchesDe(projectId).map((p) => p.estado)).toEqual(['negado'])
})

it('con dos tareas seguidas y un no, no sale ninguna de las dos; con «súbelo», las dos', async () => {
  plan = [...una, { ...una[0], key: 't2', title: 'Escribir la ayuda', dependsOn: ['t1'] }]
  const { projectId, ramas } = await hastaElBoton('Tienda C')
  plan = una
  expect(trabajos).toHaveLength(2)
  await contesta(projectId, 'deny')
  await new Promise((r) => setTimeout(r, 4000))
  expect(ramas()).toBe('refs/heads/main')
  const p = parchesDe(projectId)[0]
  expect(p.tareas).toHaveLength(2)
  await inConversation(projectId, p.chat, () => sendMessage({ projectId, conversationId: p.chat, text: 'Súbelo', filePaths: [] }))
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
})

it('con el sí, la sube kywai una sola vez y el agente no vuelve a trabajar', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda B')
  expect(ramas()).toBe('refs/heads/main')
  await contesta(projectId, 'once')
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  expect(trabajos).toHaveLength(1)
  expect(parchesDe(projectId)).toEqual([])
})

it('también si cambió los archivos con un comando y no lo avisó', async () => {
  avisa = false
  const { projectId, ramas } = await hastaElBoton('Tienda D')
  avisa = true
  await contesta(projectId, 'deny')
  await new Promise((r) => setTimeout(r, 4000))
  expect(ramas()).toBe('refs/heads/main')
})

it('también si la carpeta del proyecto es una parte del repositorio', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda E', 'apps/web')
  expect(parchesDe(projectId)[0].archivos?.[0]).toMatch(/apps\/web\/pago\.ts$/)
  await contesta(projectId, 'deny')
  await new Promise((r) => setTimeout(r, 4000))
  expect(ramas()).toBe('refs/heads/main')
})

it('dos trabajos en dos hilos: vale en los dos, aunque quien coordina lo olvide en su encargo', async () => {
  const hilo = (title: string, brief: string) => ({ title, brief, tasks: [{ ...una[0], title, description: brief }] })
  todo = { reply: 'Va.', tasks: [], hilos: [hilo('Arreglar el pago', 'Arregla el pago.'), hilo('Escribir la ayuda', 'Escribe la ayuda.')] }
  const { projectId, ramas } = await hastaElBoton('Tienda F', '', 2)
  todo = null
  await new Promise((r) => setTimeout(r, 4000))
  expect(ramas()).toBe('refs/heads/main')
  expect(parchesDe(projectId)).toHaveLength(2)
})

const ayuda = [{ ...una[0], title: 'Escribir la ayuda', description: 'Escribe la ayuda.' }]
const quieto = async (projectId: string): Promise<void> => {
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 30_000 })
  await new Promise((r) => setTimeout(r, 4000))
}

it('«no subas nada sin mi permiso» vale para lo siguiente, en ese hilo y en el chat', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda G')
  await contesta(projectId, 'deny')
  const { chat } = parchesDe(projectId)[0]
  plan = ayuda
  for (const [n, manda] of [() => inConversation(projectId, chat, () => sendMessage({ projectId, text: 'Escribe también la página de ayuda.', filePaths: [] })), () => sendMessage({ projectId, text: 'Escribe otra página de ayuda.', filePaths: [] })].entries()) {
    trabajos.length = 0
    await manda()
    await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
    expect(trabajos[0], `mensaje ${n}`).toContain('No subas nada todavía')
    await contesta(projectId, 'deny')
    await quieto(projectId)
    expect(ramas()).toBe('refs/heads/main')
  }
  // Hasta que diga lo contrario.
  plan = [{ ...una[0], title: 'Cambiar el logo', description: 'Cambia el logo.' }]
  await sendMessage({ projectId, text: 'Cambia el logo. Ya puedes subir los cambios sin preguntarme.', filePaths: [] })
  await quieto(projectId)
  plan = una
  expect(boton(projectId)).toBeUndefined()
  expect(trabajos[1]).not.toContain('No subas nada todavía')
})

it('lo que otro hilo no subió por tocar el mismo archivo sale al permitirlo', async () => {
  plan = [{ ...una[0], title: 'Cambiar el principio', description: 'Cambia el principio.' }]
  const { projectId, ramas } = await hastaElBoton('Tienda H')
  await contesta(projectId, 'deny')
  plan = [{ ...una[0], title: 'Cambiar el final', description: 'Cambia el final.' }]
  await sendMessage({ projectId, text: 'Cambia el final del texto. Ya puedes subir los cambios sin preguntarme.', filePaths: [] })
  await quieto(projectId)
  expect(ramas()).toBe('refs/heads/main')
  const { chat } = parchesDe(projectId)[0]
  await inConversation(projectId, chat, () => sendMessage({ projectId, text: 'Súbelo', filePaths: [] }))
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(3), { timeout: 30_000 })
  plan = una
})

it('tras un no, permitir la versión nueva sube las dos', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda I')
  await contesta(projectId, 'deny')
  const { chat } = parchesDe(projectId)[0]
  await inConversation(projectId, chat, () => sendMessage({ projectId, text: 'Pon el botón en verde.', filePaths: [] }))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  await contesta(projectId, 'once')
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  expect(parchesDe(projectId)).toEqual([])
})

it('«/explorar»: el ganador también espera tu permiso', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda J')
  await contesta(projectId, 'deny')
  const { chat, taskId } = parchesDe(projectId)[0]
  await inConversation(projectId, chat, () => sendMessage({ projectId, text: '/explorar 2 Escribir la ayuda. No subas nada sin mi permiso.', filePaths: [] }))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 40_000 })
  await quieto(projectId)
  expect(ramas()).toBe('refs/heads/main')
  expect(parchesDe(projectId).filter((p) => p.taskId !== taskId)).toHaveLength(1)
})

it('hablar de subir otra cosa no es permiso', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda K')
  await contesta(projectId, 'deny')
  const { chat } = parchesDe(projectId)[0]
  plan = ayuda
  await inConversation(projectId, chat, () => sendMessage({ projectId, text: 'La foto del producto sale borrosa al subirla, arréglalo.', filePaths: [] }))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  plan = una
  expect(ramas()).toBe('refs/heads/main')
  await contesta(projectId, 'deny')
})

it.each(['otro.ts', 'pago.ts'])('si kywai se reinicia con el botón abierto y retoca %s, el sí lo sube todo', async (archivo) => {
  const { projectId, ramas } = await hastaElBoton(`Tienda L ${archivo}`)
  cancelAll()
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 10_000 })
  await vi.waitFor(() => expect(boton(projectId)).toBeUndefined(), { timeout: 10_000 })
  // Mientras estaba cerrado, otra cosa cambió en la carpeta: no es suya.
  writeFileSync(join(store.workRoot(projectId), 'ajeno.ts'), 'export const a = 1\n')
  const antes = vueltas
  alRetomar = archivo
  await resumeAfterRestart()
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  alRetomar = ''
  expect(parchesDe(projectId)[0].archivos!.some((a) => a.endsWith('pago.ts'))).toBe(true)
  await contesta(projectId, 'once')
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  git(store.workRoot(projectId), 'fetch', '-q', 'origin')
  const rama = ramas().split('\n').find((x) => !x.endsWith('main'))!.replace('refs/heads/', 'origin/')
  expect(git(store.workRoot(projectId), 'diff', '--name-only', 'main', rama).split('\n').sort()).toEqual([...new Set([archivo, 'pago.ts'])].sort())
  expect(git(store.workRoot(projectId), 'show', `${rama}:${archivo}`)).toBe(readFileSync(join(store.workRoot(projectId), archivo), 'utf8').trim())
  expect(vueltas).toBeGreaterThan(antes)
})

it('«súbelo» en otro chat, contestado sin crear tareas, saca el botón', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda M')
  await contesta(projectId, 'deny')
  todo = { reply: 'Vale.', tasks: [] }
  await sendMessage({ projectId, text: 'Súbelo', filePaths: [] })
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  todo = null
  await contesta(projectId, 'once')
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
})

const VERLO = 'Cambia el color del botón de pagar. Enséñame los cambios antes de subirlos.'
it('«enséñamelo antes de subirlo» sigue valiendo si quien coordina pregunta algo antes', async () => {
  todo = { reply: '¿Lo quieres en verde o en azul?', tasks: [] }
  const { projectId, ramas } = await hastaElBoton('Tienda N', '', 0, VERLO)
  await quieto(projectId)
  todo = null
  await sendMessage({ projectId, text: 'En verde', filePaths: [] })
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  expect(ramas()).toBe('refs/heads/main')
  await contesta(projectId, 'deny')
})

it('y si pregunta el agente dentro del hilo', async () => {
  pregunta = 'Antes de tocar nada necesito saber una cosa.\n\n¿Lo quieres en verde o en azul?'
  const { projectId, ramas } = await hastaElBoton('Tienda O', '', 0, VERLO)
  await vi.waitFor(() => expect(trabajos.length).toBeGreaterThan(0), { timeout: 30_000 })
  await quieto(projectId)
  pregunta = ''
  const hilo = listConversations(projectId).find((c) => c.hilo)!
  await inConversation(projectId, hilo.id, () => sendMessage({ projectId, conversationId: hilo.id, text: 'En verde.', filePaths: [] }))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  expect(ramas()).toBe('refs/heads/main')
  await contesta(projectId, 'deny')
})

it('si permites una tarea y otra falla, la permitida sale igual', async () => {
  falla = true
  plan = [...una, { ...ayuda[0], key: 't2' }]
  const { projectId, ramas } = await hastaElBoton('Tienda P')
  // Al fallar una se vuelve a planificar: se permite el botón de cada intento.
  await vi.waitFor(() => {
    const i = boton(projectId)
    if (i) {
      answerPermission(i.id, 'once')
      resolveInboxWhere((x) => x.id === i.id, 'Contestado')
    }
    expect(activeRunsFor(projectId)).toHaveLength(0)
  }, { timeout: 60_000, interval: 200 })
  plan = una
  falla = false
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  // La otra trabajaba en una copia aparte: lo suyo no llegó a la carpeta.
  expect(git(store.workRoot(projectId), 'status', '--porcelain')).not.toContain('medias.ts')
})

it('lo que deja a medias en la carpeta una tarea que falla no lo sube nadie', async () => {
  falla = true
  plan = ayuda
  const { projectId, ramas } = await hastaElBoton('Tienda Q', '', 0)
  await vi.waitFor(() => expect(parchesDe(projectId).length).toBeGreaterThan(0), { timeout: 40_000 })
  await quieto(projectId)
  plan = una
  falla = false
  expect(boton(projectId)).toBeUndefined()
  expect(parchesDe(projectId).every((p) => p.estado === 'negado' && p.archivos!.every((x) => x.endsWith('medias.ts')))).toBe(true)
  expect(ramas()).toBe('refs/heads/main')
})

it.each([
  ['el hilo', 'No subas nada sin mi permiso.', 'Arregla el botón de pagar de la tienda.'],
  ['el hilo', 'Espera, enséñame los cambios antes de subirlos.', 'Arregla el botón de pagar de la tienda y abre un PR.'],
  ['el chat principal', 'No subas nada sin mi permiso.', 'Arregla el botón de pagar de la tienda.']
])('dicho en %s con el equipo ya trabajando, «%s» también lo para (%s)', async (donde, frase, pide) => {
  let suyo = ''
  mientras = async () => {
    await vi.waitFor(() => expect(suyo).toBeTruthy())
    todo = { reply: 'Entendido.', tasks: [] }
    const hilo = listConversations(suyo).find((c) => c.hilo)!
    const input = { projectId: suyo, text: frase, filePaths: [] }
    await (donde === 'el hilo' ? inConversation(suyo, hilo.id, () => sendMessage({ ...input, conversationId: hilo.id })) : sendMessage(input))
    await new Promise((r) => setTimeout(r, 1500))
    todo = null
  }
  const { projectId, ramas } = await hastaElBoton('Tienda R', '', 0, pide)
  suyo = projectId
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 40_000 })
  expect(ramas()).toBe('refs/heads/main')
  await contesta(projectId, 'deny')
})

it('«súbelo» después de detener la tarea con el botón abierto sube lo que estaba hecho', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda S')
  const { chat, runId } = parchesDe(projectId)[0]
  cancelRun(runId)
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 20_000 })
  todo = { reply: 'Vale.', tasks: [] }
  await inConversation(projectId, chat, () => sendMessage({ projectId, conversationId: chat, text: 'Súbelo', filePaths: [] }))
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  todo = null
})

it('aprobar la tarea aparte de otro PR no permite subirla', async () => {
  const { projectId, ramas } = await hastaElBoton('Tienda T', '', 0, 'Arregla el botón de pagar de la tienda.')
  await vi.waitFor(() => expect(ramas().split('\n')).toHaveLength(2), { timeout: 30_000 })
  await vi.waitFor(() => expect(activeRunsFor(projectId)).toHaveLength(0), { timeout: 30_000 })
  const hilo = listConversations(projectId).find((c) => c.hilo)!.id
  const rama = ramas().split('\n').find((r) => !r.endsWith('main'))!.replace('refs/heads/', '')
  const dir = store.workRoot(projectId)
  const subidos = (): string => {
    git(dir, 'fetch', '-q', 'origin')
    return git(dir, 'diff', '--name-only', 'origin/main', `origin/${rama}`)
  }
  // La regla va en el mismo mensaje que la tarea que ve algo en otro PR.
  plan = [{ ...una[0], title: 'Arreglar el PR 604', description: 'Arregla el PR 604.' }]
  alRetomar = 'cuatro.ts'
  await inConversation(projectId, hilo, () => sendMessage({ projectId, conversationId: hilo, text: 'Arregla también el PR 604. No subas nada sin mi permiso.', filePaths: [] }))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  plan = una
  await contesta(projectId, 'deny')
  const m = conversationMessages(projectId, hilo).find((x) => x.proposal?.aparte)!
  trabajos.length = 0
  alRetomar = 'cinco.ts'
  await inConversation(projectId, hilo, () => approvePlan(projectId, m.id))
  await vi.waitFor(() => expect(boton(projectId)).toBeTruthy(), { timeout: 30_000 })
  alRetomar = ''
  expect(trabajos[0]).toContain('No subas nada todavía')
  await contesta(projectId, 'deny')
  await new Promise((r) => setTimeout(r, 4000))
  expect(subidos()).toBe('pago.ts')
})
