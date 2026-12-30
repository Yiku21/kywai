// @vitest-environment node
// «Añadir a la tarea en marcha»: el usuario escribe «y que sea azul» mientras Claude hace la tarea. El coordinador lo
// ve por el contexto (addTo) y Claude sigue en su misma sesión con lo nuevo, sin empezar de cero ni crear otra tarea.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
const board = vi.hoisted(() => ({ notes: [] as { agentName: string; text: string; taskTitle: string }[] }))
vi.mock('./teamBoard', async (orig) => {
  const real = await orig<typeof import('./teamBoard')>()
  return { ...real, addBoardNote: (n: Parameters<typeof real.addBoardNote>[0]) => (board.notes.push(n), real.addBoardNote(n)) }
})
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

interface Call {
  prompt: string
  resume?: string
  agent: string
}
const calls: Call[] = []
const plans: string[] = []
let projectId = ''
let taskStarted: () => void = () => {}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-addto-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  // Estas pruebas miran el plan del coordinador: el encargo pequeño con un solo agente (soloEncargo.ts) va aparte.
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ prompt: o.prompt, resume: o.resume, agent: o.agent.id })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      if (o.prompt.includes('"addTo"')) return { ok: true, text: plans.shift() ?? '{"reply":"","tasks":[]}', usage: { input: 1, output: 1 } }
      // La tarea: la primera vez trabaja hasta que la cortan (como el CLI real) y devuelve su sesión.
      if (!o.resume) {
        taskStarted()
        await new Promise<void>((done) => o.signal.addEventListener('abort', () => done()))
        return { ok: false, text: '', usage: { input: 5, output: 5 }, errorKind: 'cancelled', errorMessage: 'Cancelada', sessionId: 'sesion-1' }
      }
      return { ok: true, text: 'Hecha la nota, en azul.', usage: { input: 1, output: 1 }, sessionId: 'sesion-1' }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('añadir a la tarea en marcha', () => {
  it('lo que el usuario añade va al mismo agente, que sigue en su sesión con lo nuevo', async () => {
    plans.push(JSON.stringify({ reply: 'Claude la escribe.', tasks: [{ key: 't1', title: 'Escribir la nota', description: 'Una nota corta', agent: 'claude', difficulty: 'medium', deliverable: 'text' }] }))
    const started = new Promise<void>((r) => (taskStarted = r))
    await sendMessage({ projectId, text: 'escribe una nota corta de bienvenida', filePaths: [] })
    await started
    const t = store.snapshotProject(projectId).tasks.find((x) => x.title === 'Escribir la nota')!
    expect(t.status).toBe('running')
    plans.push(JSON.stringify({ reply: 'Se lo digo a Claude.', tasks: [], addTo: [{ task: `#${t.seq}`, text: 'que el título sea azul' }] }))
    await sendMessage({ projectId, text: 'ah, y que el título sea azul', filePaths: [] })
    await settle()
    const work = calls.filter((c) => c.agent === 'claude')
    expect(work).toHaveLength(2)
    expect(work[1].resume).toBe('sesion-1')
    expect(work[1].prompt).toContain('## El usuario añadió algo mientras trabajabas')
    expect(work[1].prompt).toContain('que el título sea azul')
    const st = store.snapshotProject(projectId)
    // Ni otra tarea ni la tarea cancelada: una sola, hecha.
    expect(st.tasks.filter((x) => x.title === 'Escribir la nota').map((x) => x.status)).toEqual(['done'])
    expect(st.tasks).toHaveLength(1)
    // Los compañeros se enteran por la pizarra, sin que nadie más se interrumpa.
    expect(board.notes.find((n) => n.agentName === 'El usuario')).toMatchObject({ taskTitle: 'Escribir la nota', text: 'Añadió o cambió en esta tarea: que el título sea azul' })
  })
})
