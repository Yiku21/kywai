// @vitest-environment node
// Una orden de kywai («/juego») la hace un agente (Claude) pero la lanza kywai: en el espacio, quien coordina
// (kywai / Hermes) sale trabajando junto a él mientras dura, y vuelve a estar libre al acabar.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))
vi.mock('./plugins', () => ({
  downloadFolder: async () =>
    new Map([
      ['skills/ig-viral/SKILL.md', Buffer.from('---\nname: ig-viral\n---\nFind outliers.')],
      ['skills/ig-reel/SKILL.md', Buffer.from('---\nname: ig-reel\n---\nWrite a reel.')],
      ['templates/voice.md', Buffer.from('# Voice')]
    ])
}))

import { loadConfig } from './config'
import { getRuntime } from './events'
import { __setBackendsForChecks, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let projectId = ''
const gate = { release: () => {}, used: false, agent: '' }
const started = { resolve: () => {} }

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-orden-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'claude' || a.id === 'codex').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  // El juego lo hace Codex; quien coordina es Claude.
  cfg.plannerOrder = ['claude']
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
      if (!gate.used) {
        gate.agent = o.agent.id
        gate.used = true
        started.resolve()
        await new Promise<void>((r) => (gate.release = r))
        return { ok: true, text: 'Listo el juego.', usage: { input: 1, output: 1 } }
      }
      return { ok: false, text: '', errorKind: 'failed', errorMessage: 'sin guion en la prueba', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

describe('orden de kywai: quien coordina sale trabajando', () => {
  it('kywai / Hermes y el agente salen trabajando mientras dura la orden, y Hermes vuelve a estar libre al acabar', async () => {
    const begun = new Promise<void>((r) => (started.resolve = r))
    await sendMessage({ projectId, text: '/juego de naves espaciales', filePaths: [] })
    await begun
    // El agente que la hace está en ello (en esta prueba no manda avances, así que aún «pensando») y quien coordina trabaja.
    expect(gate.agent).toBe('codex')
    expect(['thinking', 'working']).toContain(getRuntime('codex').activity)
    expect(getRuntime('claude').activity).toBe('working')
    expect(getRuntime('claude').lastActivity).toContain('Coordinando')
    // Los mensajes del agente en la orden salen firmados por kywai.
    const msgs = store.snapshotProject(projectId).messages
    expect(msgs.some((m) => m.author.type === 'agent' && m.viaKywai === true)).toBe(true)
    gate.release()
    await vi.waitFor(() => expect(getRuntime('claude').activity, JSON.stringify(getRuntime('claude'))).toBe('idle'), { timeout: 10_000 })
    expect(getRuntime('codex').activity).not.toBe('working')
  }, 30_000)
})
