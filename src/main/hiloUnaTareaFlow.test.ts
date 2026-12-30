// @vitest-environment node
// (27 dic 2026): en un hilo con una sola tarea, Claude dio su informe con su tarjeta de pregunta y, tres minutos
// después, Hermes lo repitió entero en el mismo hilo, con la pregunta escrita otra vez y la lista «Resumen del trabajo».
// Quien hizo el trabajo da el resultado una vez; quien coordina solo comprueba si falta algo y avisa en el chat principal.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { __setBackendsForChecks, activeRunsFor, sendMessage, singleInHilo } from './orchestrator'
import { conversationView, listConversations } from './conversations'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

const isPlanPrompt = (p: string): boolean => p.includes('## Qué debes responder') && p.includes('"tasks": [{"key"')
const isFinalPrompt = (p: string): boolean => p.includes('El equipo ha terminado la petición del usuario')

const calls: Array<{ agent: string; prompt: string; mode: string }> = []
let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-hilo1-'))
  const cfg = loadConfig()
  cfg.hilos = true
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
      if (isFinalPrompt(o.prompt)) return { ok: true, text: 'REPETIDO: el informe otra vez.', usage: { input: 1, output: 1 } }
      return { ok: true, text: 'Informe completo de Codex.', usage: { input: 1, output: 1 } }
    }
  })
  projectId = store.listProjects()[0].id
})

async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !cond(); i++) await new Promise((r) => setTimeout(r, 10))
}

describe('en un hilo, una sola tarea no se cuenta dos veces', () => {
  it('quien coordina comprueba, pero no repite el informe en el hilo', async () => {
    await sendMessage({ projectId, text: 'Haz la fase 1 del plan de 3 fases del sistema de paneles', filePaths: [], effort: 'high' })
    await until(() => calls.some((c) => isFinalPrompt(c.prompt)) && activeRunsFor(projectId).length === 0)
    await new Promise((r) => setTimeout(r, 300))
    expect(calls.some((c) => isFinalPrompt(c.prompt))).toBe(true)
    const hilo = listConversations(projectId).find((c) => c.hilo)!
    expect(hilo).toBeTruthy()
    const all = conversationView(projectId, hilo.id).messages.map((m) => m.text).join('\n')
    expect(all).toContain('Informe completo de Codex.')
    expect(all).not.toContain('REPETIDO')
    expect(all).not.toContain('Resumen del trabajo')
  }, 30_000)

  it('solo cuenta una tarea hecha y entregada dentro de un hilo', () => {
    const meta = new Map<string, { undelivered?: string[] }>()
    expect(singleInHilo({ projectId, id: 'no-existe', meta } as never, [{ id: 't', status: 'done' }])).toBe(false)
    expect(singleInHilo({ projectId, id: 'x', meta } as never, [{ id: 'a', status: 'done' }, { id: 'b', status: 'done' }])).toBe(false)
    expect(singleInHilo({ projectId, id: 'x', meta } as never, [{ id: 'a', status: 'failed' }])).toBe(false)
  })
})
