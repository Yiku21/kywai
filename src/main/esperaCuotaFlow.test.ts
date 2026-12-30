// @vitest-environment node
// Sin cuota y sin otro agente libre: la tarea espera a que vuelva la cuota y el mismo agente sigue en su misma sesión
// (esperaCuota.ts, idea de Hermes Agent 1.0), en vez de darla por fallida.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
// En la prueba la cuota «vuelve» enseguida.
vi.mock('./esperaCuota', async (orig) => {
  const real = await orig<typeof import('./esperaCuota')>()
  // La espera y el descanso del agente, en milisegundos: la espera no acorta el descanso, así que los dos son cortos aquí.
  return { ...real, planEsperaCuota: (o: { now: number; esperas: number }) => (o.esperas >= real.MAX_ESPERAS ? null : o.now + 150), descansoSinCuota: () => 100 }
})

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const calls: { resume?: string; agent: string }[] = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-espera-cuota-'))
  const cfg = loadConfig()
  // Aquí se mira la tarea en el mismo chat; que vaya a su hilo se prueba en unirCambios.test.ts.
  cfg.hilos = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  let worked = 0
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (o.prompt.includes('Antes de nada decides cómo atender')) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
      if (o.mode === 'plan' && o.prompt.includes('"tasks"')) {
        return { ok: true, text: JSON.stringify({ reply: 'Claude lo hace.', tasks: [{ key: 't1', title: 'Escribir la nota', description: 'Una nota', agent: 'claude', difficulty: 'medium', deliverable: 'text' }] }), usage: { input: 1, output: 1 } }
      }
      if (o.mode !== 'work') return { ok: true, text: 'OK', usage: { input: 1, output: 1 } }
      calls.push({ resume: o.resume, agent: o.agent.id })
      worked++
      if (worked === 1) return { ok: false, text: '', usage: { input: 5, output: 5 }, errorKind: 'quota', errorMessage: 'Claude alcanzó su límite de uso', sessionId: 'sesion-q' }
      return { ok: true, text: 'Nota terminada.', usage: { input: 1, output: 1 }, sessionId: 'sesion-q' }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('esperar la cuota', () => {
  it('sin otro agente, espera y el mismo sigue en su sesión', async () => {
    await sendMessage({ projectId, text: 'escribe una nota corta', filePaths: [] })
    await settle()
    expect(calls).toHaveLength(2)
    expect(calls.map((c) => c.agent)).toEqual(['claude', 'claude'])
    expect(calls[1].resume).toBe('sesion-q')
    const st = store.snapshotProject(projectId)
    expect(st.tasks.find((x) => x.title === 'Escribir la nota')?.status).toBe('done')
  })
})
