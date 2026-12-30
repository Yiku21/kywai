// @vitest-environment node
// Un 503 («This model is currently experiencing high demand») no da la tarea por fallida: el mismo agente la repite al
// rato, dos veces, y si sigue igual pasa a otro agente.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import { isTransientError } from '@shared/transientError'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const BUSY = '[API Error: This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.] status: 503 }'
const calls: string[] = []
let failures = 0
let plan = ''
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-transient-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    transientDelays: [20, 20],
    presence: async () => null,
    run: async (o) => {
      if (o.mode === 'plan') return { ok: true, text: plan, usage: { input: 1, output: 1 } }
      const who = o.agent.id
      calls.push(who)
      if (who === 'codex' && failures > 0) {
        failures--
        return { ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: BUSY }
      }
      return { ok: true, text: `Hecho por ${who}.`, usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
  store.upsertMessage({ id: 'msg-codex', projectId, author: { type: 'agent', agentId: 'codex' }, text: 'Hola.', createdAt: Date.now() })
})

async function settle(): Promise<void> {
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('errores pasajeros', () => {
  it('reconoce un 503 o «mucha demanda» y no un fallo normal', () => {
    expect(isTransientError(BUSY)).toBe(true)
    expect(isTransientError('529 Overloaded')).toBe(true)
    expect(isTransientError('read ECONNRESET')).toBe(true)
    expect(isTransientError('No se encontró Codex (comando `codex`)')).toBe(false)
    expect(isTransientError('Error de sintaxis en main.ts')).toBe(false)
  })

  it('el mismo agente repite la tarea tras dos 503 y la termina', async () => {
    calls.length = 0
    failures = 2
    await sendMessage({ projectId, text: 'añade el logo a la imagen', filePaths: [], replyTo: 'msg-codex' })
    await settle()
    expect(calls).toEqual(['codex', 'codex', 'codex'])
    const t = store.snapshotProject(projectId).tasks.at(-1)!
    expect(t.status).toBe('done')
  })

  it('si sigue saturado tras los dos reintentos, pasa a otro agente', async () => {
    calls.length = 0
    failures = 3
    plan = JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Añadir logo', description: 'Pon el logo en la imagen', agent: 'codex', difficulty: 'medium', deliverable: 'text', acceptance: 'hecho' }] })
    await sendMessage({ projectId, text: 'pon el logo en la imagen', filePaths: [] })
    await settle()
    expect(calls.slice(0, 4)).toEqual(['codex', 'codex', 'codex', 'claude'])
    const t = store.snapshotProject(projectId).tasks.at(-1)!
    expect(t.status).toBe('done')
  })
})
