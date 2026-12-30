// @vitest-environment node
// Con un solo programa conectado, las partes de un mismo encargo van a la vez con copias suyas (27 dic 2026: «sacar
// subagentes para tareas y que trabajen a la vez»). Antes solo iban dos y las demás esperaban.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, beforeEach, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '', pct: 90 }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({
  freshQuotaSnapshot: async () => ({}),
  latestQuotas: () => ['claude', 'anthropic'].map((id) => ({ id, remainingPct: env.pct })),
  refreshQuotas: async () => [],
  recordUsage: () => {},
  setClaudeRateLimit: () => {}
}))

import { getConfig, loadConfig, setParallel } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const part = (i: number, dependsOn: string[] = []) => ({ key: `t${i}`, title: `Revisar zona ${i}`, description: `Revisa la zona ${i}`, agent: 'claude', difficulty: 'medium', deliverable: 'text', dependsOn })
const PLAN = JSON.stringify({ reply: 'Lo miro por partes.', tasks: [part(1), part(2), part(3), part(4), part(5, ['t1', 't2', 't3', 't4'])] })
let now = 0
let max = 0
let order: string[] = []
/** Cuántas deben coincidir: con el equipo cargado, la última puede tardar en arrancar más de lo que dura una tarea. */
let atOnce = 1

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-partes-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined, maxInstances: undefined }))
  for (const a of cfg.agents) a.quotaGroupId = 'claude'
  cfg.plannerOrder = ['claude']
  cfg.planApproval = false
  cfg.maxParallel = 5
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const usage = { input: 1, output: 1 }
      if (o.prompt.includes('Antes de nada decides cómo atender')) return { ok: true, text: 'PLAN', usage }
      if (o.prompt.includes('## Qué debes responder')) return { ok: true, text: PLAN, usage }
      if (o.mode !== 'work') return { ok: true, text: 'VEREDICTO: CUMPLE', usage }
      now++
      max = Math.max(max, now)
      const start = Date.now()
      while (max < atOnce && Date.now() - start < 10_000) await new Promise((r) => setTimeout(r, 20))
      await new Promise((r) => setTimeout(r, 900))
      now--
      order.push(o.agent.name)
      return { ok: true, text: 'Un fallo en src/x.ts, línea 10.', usage }
    }
  })
})

beforeEach(() => {
  now = 0
  max = 0
  order = []
  atOnce = 1
  env.pct = 90
})

async function ask(): Promise<void> {
  const p = store.createProject('zonas')
  await sendMessage({ projectId: p.id, text: 'revisa todo el proyecto y dime qué fallos tiene', filePaths: [] })
  await vi.waitFor(() => expect(order.length).toBe(5), { timeout: 25_000, interval: 20 })
  await vi.waitFor(() => expect(activeRunsFor(p.id).length).toBe(0), { timeout: 10_000, interval: 20 })
}

it('en automático, las cuatro partes van a la vez y la que las junta espera', async () => {
  atOnce = 4
  await ask()
  expect(max).toBe(4)
  expect(new Set(order.slice(0, 4)).size).toBe(4)
  expect(order[4]).toBe('Claude')
}, 40_000)

it('el número elegido en Ajustes manda, y 0 vuelve a automático', async () => {
  setParallel('claude', 2)
  atOnce = 2
  await ask()
  expect(max).toBe(2)
  setParallel('claude', 0)
  expect(getConfig().agents[0].maxInstances).toBeUndefined()
  expect(() => setParallel(null, 0)).toThrow()
}, 40_000)

it('con poca cuota no saca copias', async () => {
  env.pct = 5
  await ask()
  expect(max).toBe(1)
}, 40_000)
