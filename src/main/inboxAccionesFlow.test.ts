// @vitest-environment node
// «Te necesita» no es solo un aviso: cada uno se resuelve ahí mismo. Una tarea bloqueada se retoma con lo que le
// contestas en el aviso (el agente lo lee en su encargo), y una que falló se reintenta desde su aviso. Agentes de mentira.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { RunAgentOptions, RunAgentResult } from './agents/types'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, sendMessage } from './orchestrator'
import * as store from './projects'
import { findMessage, findTask, ownsRun } from './conversations'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { actInbox, initInbox, listInbox, openInbox } from './inbox'

vi.setConfig({ testTimeout: 60_000 })
let projectId = ''
let cfg: ReturnType<typeof loadConfig>
const work: string[] = []
let behaviour: (n: number) => RunAgentResult = () => ({ ok: true, text: 'Hecho', usage: { input: 1, output: 1 } })

const plan = (title: string): RunAgentResult => ({
  ok: true,
  text: '```json\n' + JSON.stringify({ reply: 'Ok', tasks: [{ key: 'a', title, description: 'hazlo', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }] }) + '\n```',
  usage: { input: 5, output: 5 }
})

async function fakeRun(o: RunAgentOptions): Promise<RunAgentResult> {
  if (o.mode === 'plan') {
    if (o.prompt.includes('Redacta la respuesta final para el usuario')) return { ok: true, text: 'Listo.', usage: { input: 1, output: 1 } }
    if (o.prompt.includes('No has visto la conversación')) return { ok: true, text: 'SIN HUECOS', usage: { input: 1, output: 1 } }
    if (o.prompt.includes('«VEREDICTO: CUMPLE»')) return { ok: true, text: 'VEREDICTO: CUMPLE\nTodo bien.', usage: { input: 1, output: 1 } }
    return plan(title)
  }
  work.push(o.prompt)
  return behaviour(work.length)
}
let title = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-inbox-acciones-'))
  cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({ presence: async () => null, run: fakeRun, transientDelays: [0, 0] })
  projectId = store.listProjects()[0].id
})

const tasks = () => store.snapshotProject(projectId).tasks

describe('«Te necesita»: se resuelve en el propio aviso', () => {
  it('«Contestarle aquí»: la tarea bloqueada se retoma con tu respuesta y el aviso se cierra', async () => {
    title = 'Entrar en la API'
    work.length = 0
    behaviour = (n) => (n === 1 ? { ok: true, text: 'BLOQUEADA: no sé en qué cuenta de la API entrar.', usage: { input: 1, output: 1 } } : { ok: true, text: 'Listo, ya entré en la API.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Conecta con la API', filePaths: [] })
    await vi.waitFor(() => expect(tasks().find((t) => t.title === title)?.needsYou).toBe(true), { timeout: 30_000, interval: 100 })
    const item = listInbox().find((i) => i.kind === 'blocked' && !i.resolvedAt)!
    expect(item.actions.map((a) => a.id)).toEqual(['reply-blocked', 'relay-blocked'])
    // «Contestarle aquí» se contesta escribiendo, y el aviso sabe qué mensaje del chat es el suyo.
    expect(item.actions[0].reply).toBeDefined()
    expect(item.messageId).toBeTruthy()
    const r = await actInbox(item.id, 'reply-blocked', { text: 'la cuenta es abc-123' })
    expect(r.message).toMatch(/abc-123/)
    expect(r.item.resolvedAt).toBeTypeOf('number')
    await vi.waitFor(() => expect(tasks().find((t) => t.title === title)?.status).toBe('done'), { timeout: 30_000, interval: 100 })
    // El agente lee lo que contestaste, y no se le dice que la app se cerró.
    expect(work).toHaveLength(2)
    expect(work[1]).toContain('## Respuesta del usuario')
    expect(work[1]).toContain('abc-123')
    expect(work[1]).not.toContain('Esta tarea se interrumpió a medias porque se cerró la app')
    expect(tasks().find((t) => t.title === title)?.userAnswer).toBe('la cuenta es abc-123')
    expect(openInbox().filter((i) => i.kind === 'blocked')).toEqual([])
  })

  it('un fallo se reintenta desde su aviso (antes solo tenía «Entendido»)', async () => {
    title = 'Mover los datos'
    work.length = 0
    behaviour = (n) => (n === 1 ? { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'se cayó la conexión' } : { ok: true, text: 'Datos movidos.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Mueve los datos', filePaths: [] })
    await vi.waitFor(() => expect(listInbox().some((i) => i.kind === 'failed' && !i.resolvedAt)).toBe(true), { timeout: 30_000, interval: 100 })
    const item = listInbox().find((i) => i.kind === 'failed' && !i.resolvedAt)!
    expect(item.actions.map((a) => a.id)).toEqual(['retry-stalled', 'relay-blocked', 'reply-blocked', 'dismiss'])
    expect(item.detail).toContain('se cayó la conexión')
    await actInbox(item.id, 'retry-stalled')
    await vi.waitFor(() => expect(tasks().find((t) => t.title === title)?.status).toBe('done'), { timeout: 30_000, interval: 100 })
    expect(work.length).toBeGreaterThanOrEqual(2)
    expect(openInbox().filter((i) => i.kind === 'failed')).toEqual([])
  })

  it('las preguntas del equipo se contestan en el aviso y le llegan a quien preguntó', async () => {
    title = 'Elegir el color'
    work.length = 0
    const card = '\n```preguntas\n[{"pregunta": "¿Qué color uso?", "opciones": [{"titulo": "Azul", "detalle": "el de la marca", "recomendada": true}, {"titulo": "Verde", "detalle": "el de la mascota"}]}]\n```'
    behaviour = (n) => ({ ok: true, text: n === 1 ? 'Necesito decidir algo.' + card : 'Perfecto, uso verde.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Elige el color', filePaths: [] })
    await vi.waitFor(() => expect(listInbox().some((i) => i.kind === 'question' && !i.resolvedAt)).toBe(true), { timeout: 30_000, interval: 100 })
    const item = listInbox().find((i) => i.kind === 'question' && !i.resolvedAt)!
    expect(item.questions?.[0].options.map((o) => o.label)).toEqual(['Azul', 'Verde'])
    expect(item.actions.map((a) => a.id)).toEqual(['answer-question', 'dismiss'])
    expect(item.actions[0].reply).toBeDefined()
    // Eliges «Verde» en el propio aviso: sale como si lo hubieras contestado en el chat.
    const r = await actInbox(item.id, 'answer-question', { answers: [{ choice: 1 }] })
    expect(r.message).toBeTruthy()
    expect(r.item.resolvedAt).toBeTypeOf('number')
    await vi.waitFor(() => expect(work.length).toBeGreaterThanOrEqual(2), { timeout: 30_000, interval: 100 })
    expect(work.join('\n')).toContain('Verde')
  })
})

describe('«Te necesita» con el trabajo en su hilo (el chat principal es solo el escaparate)', () => {
  beforeAll(() => {
    cfg.hilos = true
  })
  const pending = (kind: string) => listInbox().find((i) => i.kind === kind && !i.resolvedAt)

  it('una bloqueada se contesta y sigue en su hilo, aunque no sea la conversación abierta', async () => {
    title = 'Entrar en la tienda'
    work.length = 0
    behaviour = (n) => ({ ok: true, text: n === 1 ? 'BLOQUEADA: me falta el nombre de la tienda.' : 'Listo, ya entré.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Conecta con la tienda', filePaths: [] })
    await vi.waitFor(() => expect(pending('blocked')).toBeTruthy(), { timeout: 30_000, interval: 100 })
    const item = pending('blocked')!
    expect(tasks().some((t) => t.title === title)).toBe(false)
    expect(findTask(projectId, item.taskId!)?.title).toBe(title)
    expect(ownsRun(projectId, item.runId!)).toBe(true)
    expect(findMessage(projectId, item.messageId!)).toBeTruthy()
    await actInbox(item.id, 'reply-blocked', { text: 'se llama La Esquina' })
    await vi.waitFor(() => expect(findTask(projectId, item.taskId!)?.status).toBe('done'), { timeout: 30_000, interval: 100 })
    expect(work[1]).toContain('La Esquina')
    expect(tasks().some((t) => t.title === title)).toBe(false)
  })

  it('un fallo de un hilo se reintenta desde su aviso', async () => {
    title = 'Copiar las fotos'
    work.length = 0
    behaviour = (n) => (n === 1 ? { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'se cayó la conexión' } : { ok: true, text: 'Fotos copiadas.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Copia las fotos', filePaths: [] })
    await vi.waitFor(() => expect(pending('failed')).toBeTruthy(), { timeout: 30_000, interval: 100 })
    const item = pending('failed')!
    await actInbox(item.id, 'retry-stalled')
    await vi.waitFor(() => expect(findTask(projectId, item.taskId!)?.status).toBe('done'), { timeout: 30_000, interval: 100 })
    expect(tasks().some((t) => t.title === title)).toBe(false)
  })

  it('una pregunta de un hilo se contesta en el aviso y sigue en ese hilo', async () => {
    title = 'Elegir la letra'
    work.length = 0
    const card = '\n```preguntas\n[{"pregunta": "¿Qué letra uso?", "opciones": [{"titulo": "Redonda", "detalle": "suave", "recomendada": true}, {"titulo": "Recta", "detalle": "seria"}]}]\n```'
    behaviour = (n) => ({ ok: true, text: n === 1 ? 'Necesito decidir algo.' + card : 'Perfecto, uso la recta.', usage: { input: 1, output: 1 } })
    await sendMessage({ projectId, text: 'Elige la letra', filePaths: [] })
    await vi.waitFor(() => expect(pending('question')).toBeTruthy(), { timeout: 30_000, interval: 100 })
    const item = pending('question')!
    await actInbox(item.id, 'answer-question', { answers: [{ choice: 1 }] })
    await vi.waitFor(() => expect(work.length).toBeGreaterThanOrEqual(2), { timeout: 30_000, interval: 100 })
    expect(work.join('\n')).toContain('Recta')
    expect(findMessage(projectId, item.messageId!)?.questions?.answered).toBeTruthy()
    expect(store.snapshotProject(projectId).messages.some((m) => m.id === item.messageId)).toBe(false)
  })
})
