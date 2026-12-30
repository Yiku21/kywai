// @vitest-environment node
// «/explorar»: dos agentes hacen el mismo encargo, cada uno en su copia; solo los cambios del ganador llegan a la
// carpeta del proyecto y el chat dice cómo quedó cada intento.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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
import { candidateLine, parseExploreRequest, pickWinner } from './explore'

let projectId = ''
const dirs: Record<string, string> = {}

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-explore-'))
  const cfg = loadConfig()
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
      if (o.mode === 'work' && o.prompt.includes('arregla el saludo')) {
        dirs[o.agent.id] = o.cwd
        // Claude hace un cambio corto; Codex, uno largo. Los dos «cumplen» y no hay pruebas: gana el más corto.
        writeFileSync(join(o.cwd, 'saludo.txt'), o.agent.id === 'claude' ? 'hola\n' : 'hola\n'.repeat(20))
        return { ok: true, text: 'Hecho: saludo.txt', usage: { input: 1, output: 1 } }
      }
      if (/verific|CUMPLE/i.test(o.prompt)) return { ok: true, text: 'CUMPLE\nEstá bien.', usage: { input: 1, output: 1 } }
      return { ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  for (let i = 0; i < 600 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('explorar', () => {
  it('entiende la orden', () => {
    expect(parseExploreRequest('/explorar 2 arregla el login')).toEqual({ task: 'arregla el login', size: 2 })
    expect(parseExploreRequest('/explore fix it')).toEqual({ task: 'fix it', size: 3 })
    expect(parseExploreRequest('/explorar 9 x')?.size).toBe(3)
    expect(parseExploreRequest('explorar algo')).toBeNull()
  })

  it('gana quien pasa las pruebas; a igualdad, el cambio más pequeño; sin cambios no gana', () => {
    const base = { done: true, verdict: 'passed' as const }
    expect(pickWinner([{ ...base, taskId: 'a', agentName: 'A', tests: 'failed', lines: 2 }, { ...base, taskId: 'b', agentName: 'B', tests: 'passed', lines: 90 }])?.taskId).toBe('b')
    expect(pickWinner([{ ...base, taskId: 'a', agentName: 'A', tests: 'passed', lines: 40 }, { ...base, taskId: 'b', agentName: 'B', tests: 'passed', lines: 9 }])?.taskId).toBe('b')
    expect(pickWinner([{ ...base, taskId: 'a', agentName: 'A', lines: 0 }, { done: false, taskId: 'b', agentName: 'B', lines: 5 }])).toBeNull()
    expect(candidateLine({ ...base, taskId: 'a', agentName: 'Codex', tests: 'passed', lines: 3 }, true, (s, v) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v?.[k])))).toBe('🏆 Codex: pruebas en verde, cumple, 3 líneas')
  })

  it('cada uno en su copia y solo el ganador llega a la carpeta del proyecto', async () => {
    const root = store.workRoot(projectId)
    writeFileSync(join(root, 'leeme.txt'), 'proyecto\n')
    await sendMessage({ projectId, text: '/explorar 2 arregla el saludo', filePaths: [] })
    await settle()
    for (let i = 0; i < 600 && !store.snapshotProject(projectId).messages.some((m) => m.text.startsWith('Explorar: gana')); i++) await new Promise((r) => setTimeout(r, 10))
    expect(Object.keys(dirs).sort()).toEqual(['claude', 'codex'])
    expect(dirs.claude).not.toBe(root)
    expect(dirs.codex).not.toBe(root)
    expect(readFileSync(join(root, 'saludo.txt'), 'utf8')).toBe('hola\n')
    expect(existsSync(dirs.claude)).toBe(false)
    expect(existsSync(dirs.codex)).toBe(false)
    const msgs = store.snapshotProject(projectId).messages.map((m) => m.text)
    expect(msgs.some((t) => t.startsWith('Explorar: gana Claude'))).toBe(true)
  })
})
