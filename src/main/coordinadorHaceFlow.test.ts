// @vitest-environment node
// Sesión real (19 dic 2026), con Hermes de coordinador (solo coordina):
// - «¿Me das las preguntas del documento?» iba a otro agente cada vez (Copilot, Aider, Antigravity, Gemini). Ahora lo
//   mira Hermes él mismo.
// - «Lo hago yo mismo porque es un cambio pequeño» acababa en Codex («necesita el navegador», porque el texto nombraba
//   GoHighLevel) y como plan que había que aprobar. Ahora lo hace Hermes, sin esperar.
import { conversationView, listConversations } from './conversations'
import type { ChatMessage, Task } from '@shared/types'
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

const calls: Array<{ agent: string; prompt: string }> = []
let projectId = ''
let planText = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-hace-'))
  const cfg = loadConfig()
  cfg.agents = cfg.agents
    .filter((a) => a.id === 'hermes' || a.id === 'claude' || a.id === 'codex')
    .map((a) => ({ ...a, enabled: true, lightModel: undefined, plannerOnly: a.id === 'hermes' }))
  cfg.plannerOrder = ['hermes', 'claude', 'codex']
  cfg.stations = cfg.stations.filter((s) => !s.forSubagents)
  cfg.planApproval = true
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      calls.push({ agent: o.agent.id, prompt: o.prompt })
      if (o.mode === 'plan' && /MIRAR/.test(o.prompt) && !planText) return { ok: true, text: 'MIRAR las preguntas de plan-adaptacion.md', usage: { input: 1, output: 1 } }
      if (o.mode === 'plan') return { ok: true, text: planText || 'Listo.', usage: { input: 1, output: 1 } }
      return { ok: true, text: 'Hecho: las preguntas son D4, D6, D7, D8 y D9.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function settle(): Promise<void> {
  await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0), { timeout: 20_000, interval: 20 })
  for (let i = 0; i < 800 && activeRunsFor(projectId).length > 0; i++) await new Promise((r) => setTimeout(r, 10))
}

describe('sesión real: quien coordina hace él lo que es suyo', () => {
  it('leer las preguntas de un documento lo hace Hermes, no otro agente', async () => {
    calls.length = 0
    planText = ''
    await sendMessage({ projectId, text: '¿Me puedes decir las preguntas exactas que quedan en el documento de decisiones?', filePaths: [] })
    await settle()
    const work = calls.filter((c) => c.agent !== 'hermes')
    expect(work.map((c) => c.agent)).toEqual([])
    const tasks = store.snapshotProject(projectId).tasks
    expect(tasks.at(-1)?.agentId).toBe('hermes')
  }, 40_000)

  it('«lo hago yo mismo» con GoHighLevel en el texto se queda con Hermes y no espera visto bueno', async () => {
    calls.length = 0
    planText = JSON.stringify({
      reply: 'Entendido: lo anoto yo mismo en el documento de decisiones.',
      tasks: [
        {
          key: 't1',
          title: 'Registrar decisiones D7, D8 y D9',
          description: 'Lee artifacts/plan-tienda/plan-adaptacion.md y anota D7/D8: el histórico de GHL se queda en GHL. D9: investigar con Correos.',
          agent: 'hermes',
          own: true,
          difficulty: 'easy',
          deliverable: 'file'
        }
      ]
    })
    await sendMessage({ projectId, text: 'Actualiza el documento de decisiones: el histórico de Go High Level se queda en GoHighLevel tal cual y lo de Correos lo investigamos.', filePaths: [] })
    await settle()
    const snap = everywhere(projectId)
    const t = snap.tasks.find((x) => x.title === 'Registrar decisiones D7, D8 y D9')
    expect(t?.agentId).toBe('hermes')
    expect(snap.messages.some((m) => /necesita el navegador de kywai/.test(m.text))).toBe(false)
    expect(snap.messages.some((m) => m.proposal && m.proposal.status === 'pending')).toBe(false)
    expect(calls.some((c) => c.agent === 'codex')).toBe(false)
  }, 40_000)
})

/** Desde el 27 dic 2026 lo que hace quien coordina va a su hilo: tareas y mensajes de todas las conversaciones del proyecto. */
function everywhere(pid: string): { tasks: Task[]; messages: ChatMessage[] } {
  const views = listConversations(pid).map((c) => conversationView(pid, c.id))
  return { tasks: views.flatMap((v) => v.tasks), messages: views.flatMap((v) => v.messages) }
}
