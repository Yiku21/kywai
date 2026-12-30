// @vitest-environment node
// «ACTUAR: …» en un mensaje directo, con el motor de verdad y un agente de mentira (c0b58621, 29 nov 2026):
// el agente devuelve el encargo en vez de hacerlo; el motor se lo devuelve una vez en sesión limpia o, si insiste, para y avisa.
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

interface Call { prompt: string; resume?: string }
const calls: Call[] = []
/** 'stuck': siempre devuelve el encargo. 'obeys': lo devuelve hasta que el motor le dice que no lo repita. */
let mode: 'stuck' | 'obeys' = 'obeys'
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-actuar-'))
  const cfg = loadConfig()
  // Prueba los filtros de antes de que el orquestador leyera cada mensaje (regla del programa desde el 24 dic 2026).
  cfg.orquestadorLee = false
  cfg.agents = [{ id: 'claude', name: 'Claude', provider: 'claude', model: 'opus', enabled: true } as (typeof cfg.agents)[number]]
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ prompt: o.prompt, resume: o.resume })
      const fixed = o.prompt.includes('NO contestes «ACTUAR:»')
      const text = mode === 'obeys' && fixed ? 'Hecho: he revisado la estabilidad.' : 'ACTUAR: revisar la estabilidad de kywai y entregar el informe'
      return { ok: true, text, sessionId: 'sesion-atascada', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function say(text: string): Promise<string[]> {
  const before = store.snapshotProject(projectId).messages.length
  await sendMessage({ projectId, text, filePaths: [] })
  for (let i = 0; i < 400 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
  return store.snapshotProject(projectId).messages.slice(before).filter((m) => m.author.type === 'agent').map((m) => m.text)
}

describe('«ACTUAR:» devuelto en un mensaje directo', () => {
  it('lo devuelve una vez, en sesión limpia, y el agente lo hace', async () => {
    mode = 'obeys'
    calls.length = 0
    const said = await say('@Claude revisa la estabilidad de kywai')
    expect(calls).toHaveLength(2)
    expect(calls[1].resume).toBeUndefined()
    expect(calls[1].prompt).toContain('ya te ha dado permiso')
    expect(said.join('\n')).toContain('Hecho: he revisado la estabilidad')
    expect(said.join('\n')).not.toMatch(/^ACTUAR:/m)
  })

  it('si lo repite: no hay tercera vuelta y el aviso dice que no lo hizo', async () => {
    mode = 'stuck'
    calls.length = 0
    const said = await say('@Claude revisa la estabilidad de kywai otra vez')
    expect(calls).toHaveLength(2)
    expect(said.join('\n')).toContain('no ha llegado a hacerlo')
  })
})
