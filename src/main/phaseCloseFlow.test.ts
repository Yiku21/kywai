// @vitest-environment node
// (15 dic 2026): Hermes dio toda la fase 1 a Codex en una sola tarea. Al acabar, no dijo que había terminado
// ni qué venía después (el cierre del coordinador solo salía con 2 tareas o más). Y cuando ella preguntó si la fase 1
// estaba lista, contestó el Agente kywai en vez de quien coordinó. Ahora el plan de una tarea también lo cierra él,
// diciendo qué fase quedó hecha y cuál sigue, y los seguimientos de un trabajo coordinado no van al Agente kywai.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, closesSingleTask, coordinatedLately, earlierTalk, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const isPlanPrompt = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')
const isFinalPrompt = (p: string): boolean => p.includes('El equipo ha terminado la petición del usuario')

const calls: Array<{ agent: string; prompt: string; mode: string }> = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-phase-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'hermes' || a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes']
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
      calls.push({ agent: o.agent.id, prompt: o.prompt, mode: o.mode })
      if (isPlanPrompt(o.prompt))
        return {
          ok: true,
          text: JSON.stringify({
            reply: 'Codex programa la fase 1 entera.',
            tasks: [{ key: 't1', title: 'Fase 1: base de datos y cálculos', description: 'Programa la fase 1 del plan de 3 fases', agent: 'codex', difficulty: 'easy', deliverable: 'file' }]
          }),
          usage: { input: 1, output: 1 }
        }
      if (isFinalPrompt(o.prompt)) return { ok: true, text: 'Terminé la fase 1. La siguiente es la fase 2: pantallas. ¿Sigo?', usage: { input: 1, output: 1 } }
      return { ok: true, text: 'Fase 1 programada.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++) await new Promise((r) => setTimeout(r, 10))
}

describe('quien coordina cierra cada fase aunque sea una sola tarea', () => {
  it('con una sola tarea, Hermes da el cierre: qué fase acabó y cuál sigue', async () => {
    await sendMessage({ projectId, text: 'Haz la fase 1 del plan de 3 fases del sistema de paneles', filePaths: [], effort: 'high' })
    await until(() => calls.some((c) => isFinalPrompt(c.prompt)) && activeRunsFor(projectId).length === 0)
    const final = calls.find((c) => isFinalPrompt(c.prompt))
    expect(final?.agent).toBe('hermes')
    expect(final!.prompt).toContain('qué fase o paso quedó terminado')
    expect(final!.prompt).toContain('cuál es el siguiente')
    const last = store.snapshotProject(projectId).messages.filter((m) => m.author.type === 'agent').at(-1)!
    expect(last.author.type === 'agent' && last.author.agentId).toBe('hermes')
    expect(last.text).toContain('La siguiente es la fase 2')
    // Una tarea terminada = un mensaje de resultado: su informe queda plegado bajo el cierre.
    expect(store.snapshotProject(projectId).messages.find((m) => m.work)?.work).toMatchObject({ status: 'done', folded: true })
  }, 30_000)
})

describe('closesSingleTask', () => {
  const done = [{ status: 'done' as const }]
  it('cierra un plan del coordinador con una tarea', () => expect(closesSingleTask({ fromPlan: true }, done)).toBe(true))
  it('no cierra consultas cortas, encargos solos, rutinas ni tareas rápidas o directas', () => {
    expect(closesSingleTask({ fromPlan: true, planLane: 'agent' }, done)).toBe(false)
    expect(closesSingleTask({ fromPlan: true, solo: true }, done)).toBe(false)
    expect(closesSingleTask({ fromPlan: true, routine: 'r' } as never, done)).toBe(false)
    expect(closesSingleTask({ fromPlan: true }, [{ status: 'done', quick: true }])).toBe(false)
    expect(closesSingleTask({ fromPlan: true }, [{ status: 'done', direct: true }])).toBe(false)
    expect(closesSingleTask({}, done)).toBe(false)
    expect(closesSingleTask({ fromPlan: true, followedUp: true }, done)).toBe(false)
    expect(closesSingleTask({ fromPlan: true }, [{ status: 'done', deliverable: 'text' }])).toBe(false)
  })
})

describe('coordinatedLately', () => {
  const agent = (agentId: string, taskIds?: string[]) => ({ runId: 'r1', author: { type: 'agent' as const, agentId }, taskIds })
  const user = (runId: string) => ({ runId, author: { type: 'user' as const } })
  it('tras un trabajo repartido por Hermes, «¿ya está la fase 1?» no va al Agente kywai', () => {
    expect(coordinatedLately([user('r1'), agent('hermes', ['t1']), agent('codex'), user('r2')] as never, 'r2', 'kywai')).toBe(true)
  })
  it('sin trabajo coordinado antes, el Agente kywai puede contestar al momento', () => {
    expect(coordinatedLately([user('r1'), agent('kywai'), user('r2')] as never, 'r2', 'kywai')).toBe(false)
    expect(coordinatedLately([user('r1'), agent('kywai', ['t1']), user('r2')] as never, 'r2', 'kywai')).toBe(false)
  })
})

describe('earlierTalk', () => {
  it('da lo hablado antes de la petición, sin mensajes del sistema', () => {
    const ms = [
      { runId: 'r0', author: { type: 'user' }, text: 'Plan en 3 fases' },
      { runId: 'r0', author: { type: 'system' }, text: 'aviso' },
      { runId: 'r0', author: { type: 'agent', agentId: 'hermes' }, text: 'Fase 1 base, fase 2 pantallas, fase 3 informes' },
      { runId: 'r1', author: { type: 'user' }, text: 'Haz la fase 1' }
    ]
    expect(earlierTalk(ms as never, 'r1')).toEqual(['Usuario: Plan en 3 fases', 'Equipo: Fase 1 base, fase 2 pantallas, fase 3 informes'])
  })
})
