// @vitest-environment node
// Análisis del 25 dic 2026 («Kywai y Claude Projects»): se pidió un trabajo de 6 tareas y, justo después, otro de una
// sola. La pequeña empezaba la última porque la cola iba solo por antigüedad. Con los turnos por trabajo (turnos.ts),
// la pequeña entra en el primer turno que se libera.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const isPlanPrompt = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')
const started: string[] = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-turnos-'))
  const cfg = loadConfig()
  cfg.hilos = false
  cfg.maxParallel = 3
  cfg.agents = cfg.agents.filter((a) => ['hermes', 'codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['hermes']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  const workers = ['codex', 'claude', 'gemini']
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      if (isPlanPrompt(o.prompt)) {
        const small = o.prompt.includes('Traduce el aviso')
        const tasks = small
          ? [{ key: 'p1', title: 'Pequeña: traducir el aviso', description: 'Traduce el aviso al inglés', agent: 'codex', difficulty: 'normal', deliverable: 'file' }]
          : Array.from({ length: 6 }, (_, i) => ({ key: `g${i + 1}`, title: `Grande ${i + 1}`, description: `Parte ${i + 1} del panel`, agent: workers[i % 3], difficulty: 'normal', deliverable: 'file' }))
        return { ok: true, text: JSON.stringify({ reply: 'Reparto.', tasks, noReview: true }), usage: { input: 1, output: 1 } }
      }
      const title = /Grande \d|Pequeña: traducir el aviso/.exec(o.prompt)?.[0]
      if (title && !started.includes(title)) started.push(title)
      await new Promise((r) => setTimeout(r, title ? 300 : 5))
      return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function until(cond: () => boolean, tries = 1500): Promise<void> {
  for (let i = 0; i < tries && !cond(); i++) await new Promise((r) => setTimeout(r, 10))
}

describe('turnos por trabajo', () => {
  it('la tarea pequeña no espera a que acabe todo el trabajo grande', async () => {
    await sendMessage({ projectId, text: 'Haz el panel de control en 6 partes', filePaths: [], effort: 'high' })
    await until(() => started.length >= 3)
    await sendMessage({ projectId, text: 'Traduce el aviso de bienvenida al inglés', filePaths: [], effort: 'high' })
    await until(() => started.includes('Pequeña: traducir el aviso') && activeRunsFor(projectId).length === 0)
    const small = started.indexOf('Pequeña: traducir el aviso')
    expect(small).toBeGreaterThanOrEqual(0)
    // Antes empezaba la 7.ª (la última); ahora, en el primer turno libre, justo detrás de las 3 primeras grandes.
    expect(small).toBeLessThanOrEqual(3)
  }, 40_000)
})
