// @vitest-environment node
// 29 dic 2026: quien coordina anunció «NVIDIA el escritorio y Gemini la documentación» y la tarjeta del hilo ponía
// ayudantes de Codex y de Claude, sin decir por qué. Un relevo se ve en el hilo, y si el cambio se hace antes de empezar,
// el anuncio lo dice.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { liveHilos } from '@shared/hilos'
import { loadConfig } from './config'
import { conversationView, listConversations } from './conversations'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-relevo-'))
  const cfg = loadConfig()
  cfg.orquestadorLee = false
  cfg.hilos = true
  cfg.planApproval = false
  cfg.planReview = false
  cfg.soloEncargo = false
  cfg.agents = cfg.agents.filter((a) => ['codex', 'claude', 'gemini'].includes(a.id)).map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      const usage = { input: 1, output: 1 }
      const ok = (text: string) => ({ ok: true as const, text, usage })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar'))
        return ok(JSON.stringify({ reply: 'Abro un hilo. Gemini revisa la documentación.', tasks: [], hilos: [{ title: 'Revisar la documentación', brief: 'Revisa la documentación', tasks: [{ key: 'd1', title: 'Leer la documentación', description: 'Leer la documentación', agent: 'gemini', difficulty: 'normal', deliverable: 'text' }] }] }))
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      if (o.agent.id.startsWith('gemini')) return { ok: false as const, text: '', usage, errorKind: 'quota' as const, errorMessage: 'Sin cuota' }
      return ok('Documentación revisada.')
    }
  })
})

const ask = async (name: string) => {
  const projectId = store.createProject(name).id
  await sendMessage({ projectId, text: 'Revisa a fondo la documentación del proyecto', filePaths: [] })
  const team = () => liveHilos(listConversations(projectId)).find((c) => c.hilo)?.hilo?.team?.[0]
  await vi.waitFor(() => { if (!team() || team()!.agentId.startsWith('gemini') || activeRunsFor(projectId).length) throw new Error('aún no') }, { timeout: 15000, interval: 20 })
  const main = listConversations(projectId).find((c) => !c.hilo)!
  return { team: team()!, said: conversationView(projectId, main.id).messages.filter((m) => m.author.type === 'agent').map((m) => m.text).join('\n') }
}

describe('relevo a la vista', () => {
  it('si el agente falla ya empezado, el hilo dice a quién sustituye y por qué', async () => {
    const { team } = await ask('Relevo')
    expect(team.instead).toBe('gemini')
    expect(team.why).toMatch(/^Era de Gemini.* y pasó a .+: .+/)
  }, 30_000)

  it('si se cambia antes de empezar un hilo, el anuncio lleva el reparto de verdad', async () => {
    const { team, said } = await ask('Anuncio')
    expect(team.agentId).not.toBe('gemini')
    expect(said).not.toContain('Gemini revisa la documentación')
    expect(said).toContain('Así queda el reparto')
    expect(said).toContain('«Leer la documentación»')
  }, 30_000)
})
