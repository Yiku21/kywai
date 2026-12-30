// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { getConfig, loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, cancelRun, runtimeSnapshot, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'
import { setSecretEnvProvider, setSecretRedactor } from './agents/secretScope'
import type { RunAgentOptions, RunAgentResult } from './agents/types'

const PIT = 'pit-1a2b3c4d-5e6f-7a8b-9c0d-112233445566'
let projectId = ''
let secretos: Record<string, string> = {}
let mockRun: (opts: RunAgentOptions) => Promise<RunAgentResult> = async () => ({ ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } })

const hasta = async (ok: () => boolean, ms = 15_000): Promise<void> => {
  const until = Date.now() + ms
  while (Date.now() < until && !ok()) await new Promise((r) => setTimeout(r, 15))
  expect(ok()).toBe(true)
}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'kywai-orch-sec-'))
  vi.stubEnv('HOME', env.root)
  vi.stubEnv('USERPROFILE', env.root) // Windows: homedir() mira aquí, no en HOME.
  const cfg = loadConfig()
  cfg.orquestadorLee = true
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude' || a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['claude']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  setSecretEnvProvider(() => ({ ...secretos }))
  __setBackendsForChecks({
    presence: async () => null,
    run: (o) => mockRun(o)
  })
  projectId = store.listProjects()[0]!.id
})

beforeEach(() => {
  secretos = {}
  getConfig().hilos = false
  getConfig().planApproval = false
  getConfig().planReview = false
  setSecretRedactor((t) => t.split(PIT).join('[secreto GHL_PIT]'))
})

afterAll(() => {
  setSecretRedactor((t) => t)
  setSecretEnvProvider(() => ({}))
  __setBackendsForChecks({})
  if (env.root) rmSync(env.root, { recursive: true, force: true })
})

describe('seguridad y Detener en el orquestador', () => {
  it('en un plan de varias tareas, una tarea que no menciona el secreto no lo recibe aunque otra del mismo plan sí', async () => {
    secretos = { GHL_PIT: PIT }
    const seen = new Map<string, Record<string, string> | undefined>()
    mockRun = async (o) => {
      if (o.mode === 'plan') {
        if (o.quick) return { ok: true, text: 'PLAN', usage: { input: 1, output: 1 } }
        return {
          ok: true,
          text: JSON.stringify({
            reply: 'Reparto el trabajo.',
            tasks: [
              { id: 't1', title: 'Publicar en GHL', description: 'Publica la nota usando GHL', agentId: 'claude', dependsOn: [] },
              { id: 't2', title: 'Cambiar color del botón', description: 'Cambia el color del botón de portada a azul', agentId: 'codex', dependsOn: [] }
            ]
          }),
          usage: { input: 1, output: 1 }
        }
      }
      if (o.prompt.includes('## Tu tarea: Publicar en GHL')) seen.set('ghl', o.secrets)
      if (o.prompt.includes('## Tu tarea: Cambiar color del botón')) seen.set('css', o.secrets)
      return { ok: true, text: 'Listo.', usage: { input: 1, output: 1 } }
    }
    const { runId } = await sendMessage({ projectId, text: 'Publica la nota en GHL y cambia el color del botón a azul', filePaths: [] })
    await hasta(() => activeRunsFor(projectId).length === 0)
    expect(runId).toBeTruthy()
    expect(seen.get('ghl')).toEqual({ GHL_PIT: PIT })
    expect(seen.get('css')).toBeUndefined()
  })

  it('el borrador en directo de quien coordina nunca enseña un secreto aunque llegue partido en trozos', async () => {
    secretos = { GHL_PIT: PIT }
    const seenDrafts: string[] = []
    const draftOf = (id: string): string => runtimeSnapshot().find((r) => r.agentId === id)?.draft ?? ''
    mockRun = async (o) => {
      if (o.mode === 'plan') {
        const p1 = PIT.slice(0, 12)
        const p2 = PIT.slice(12)
        o.onDraft?.(`Usando clave ${p1}`)
        seenDrafts.push(draftOf(o.agent.id))
        await new Promise((r) => setTimeout(r, 270))
        seenDrafts.push(draftOf(o.agent.id))
        o.onDraft?.(`${p2} ahora mismo`)
        await new Promise((r) => setTimeout(r, 270))
        seenDrafts.push(draftOf(o.agent.id))
        return { ok: true, text: `Usando clave ${PIT} ahora mismo`, usage: { input: 1, output: 1 } }
      }
      return { ok: true, text: 'Listo.', usage: { input: 1, output: 1 } }
    }
    await sendMessage({ projectId, text: 'dime rápido', filePaths: [] })
    await hasta(() => activeRunsFor(projectId).length === 0)
    const joined = seenDrafts.join('\n')
    expect(joined).toContain('Usando clave')
    expect(joined).not.toContain(PIT)
    expect(joined).not.toContain(PIT.slice(0, 12))
  })

  it('Detener (cancelRun) también cancela las llamadas en marcha de «Probar agentes»', async () => {
    let probeAborted = false
    let probeStarted = false
    mockRun = (o) =>
      new Promise((resolve) => {
        probeStarted = true
        o.signal.addEventListener(
          'abort',
          () => {
            probeAborted = true
            resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'cancelled', errorMessage: 'Cancelada' })
          },
          { once: true }
        )
      })
    const { runId } = await sendMessage({ projectId, text: '/probar', filePaths: [] })
    await hasta(() => probeStarted)
    cancelRun(runId)
    await hasta(() => probeAborted, 1500)
    expect(probeAborted).toBe(true)
  })
})
