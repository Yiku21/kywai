import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG, KYWAI_AGENT } from '@shared/defaults'
import type { CoworkEvent } from '@shared/types'
import { tapEvents } from './events'
import { computeQuotas, initQuota, latestQuotas, recomputeQuotas, recordUsage, setClaudeRateLimit, setOmniRouteQuota, setKywaiAccount, setOmniRouteQuotaReader, setProbedQuotas, stopQuota } from './quota'

vi.mock('./sistema', () => ({ app: {} }))
const { mergeConfig } = await import('./config')
const folder = mkdtempSync(join(tmpdir(), 'kywai-quota-'))
afterAll(() => { stopQuota(); rmSync(folder, { recursive: true, force: true }) })

const config = () => mergeConfig({ ...structuredClone(DEFAULT_CONFIG), agents: [
  ...structuredClone(DEFAULT_CONFIG.agents),
  { ...DEFAULT_CONFIG.agents[0], id: 'copilot', name: 'Copilot', provider: 'cli', quotaGroupId: undefined, plannerOnly: false, cli: { command: 'copilot', promptVia: 'stdin', args: [] } },
  { ...DEFAULT_CONFIG.agents[0], id: 'kilo', name: 'Kilo', provider: 'cli', quotaGroupId: undefined, plannerOnly: false, cli: { command: 'kilo', promptVia: 'stdin', args: [] } },
  { ...DEFAULT_CONFIG.agents[0], id: 'antigravity', name: 'Antigravity CLI', provider: 'cli', model: '', quotaGroupId: undefined, plannerOnly: false, cli: { command: 'agy', promptVia: 'arg', args: ['-p', '{prompt}'] } },
  { ...DEFAULT_CONFIG.agents[0], id: 'codewhale', name: 'Codewhale', provider: 'cli', quotaGroupId: undefined, plannerOnly: false, cli: { command: 'codewhale', promptVia: 'stdin', args: ['exec'] } }
] }, folder)

describe('cuotas del equipo activo', () => {
  it('recupera agentes ya añadidos sin grupo y conserva las cuotas compartidas y sus presupuestos', () => {
    const cfg = config()
    const copilot = cfg.agents.find((a) => a.id === 'copilot')!
    expect(copilot.quotaGroupId).toBe('agent-copilot')
    expect(cfg.quotaGroups.find((g) => g.id === copilot.quotaGroupId)).toMatchObject({ label: 'Copilot', provider: 'cli' })
    const again = mergeConfig(cfg, folder)
    expect(again.quotaGroups.filter((g) => g.id === copilot.quotaGroupId)).toHaveLength(1)
    const claude = cfg.agents.find((a) => a.provider === 'claude')!
    const shared = { ...claude, id: 'claude-apoyo', isSubagent: true }
    const quotas = computeQuotas(cfg, [...cfg.agents, shared])
    expect(quotas.find((q) => q.id === claude.quotaGroupId)?.agentIds).toEqual([claude.id, shared.id])
    expect(quotas.filter((q) => q.id === claude.quotaGroupId)).toHaveLength(1)
    expect(quotas.find((q) => q.id === 'meta')?.source).toBe('estimate')
  })

  it('publica las altas y bajas de inmediato y oculta grupos sin agentes activos', () => {
    const cfg = config()
    initQuota(folder, () => cfg, () => cfg.agents)
    const events: CoworkEvent[] = []
    const off = tapEvents((e) => events.push(e))
    try {
      const added = recomputeQuotas()
      expect(added.find((q) => q.id === 'agent-copilot')).toMatchObject({ label: 'Copilot', source: 'none', remainingPct: null, agentIds: ['copilot'] })
      expect(added.find((q) => q.id === 'agent-kilo')?.unlimited).not.toBe(true)
      cfg.agents.find((a) => a.id === 'copilot')!.enabled = false
      cfg.agents = cfg.agents.filter((a) => a.id !== 'kilo')
      const removed = recomputeQuotas()
      expect(removed.some((q) => q.id === 'agent-copilot' || q.id === 'agent-kilo')).toBe(false)
      expect(latestQuotas()).toEqual(removed)
      expect(events.filter((e) => e.kind === 'quota.update')).toHaveLength(2)
      cfg.agents.find((a) => a.id === 'copilot')!.enabled = true
      expect(recomputeQuotas().some((q) => q.id === 'agent-copilot')).toBe(true)
    } finally { off() }
  })

  it('estima el presupuesto de un agente añadido con su consumo registrado', () => {
    const cfg = config()
    cfg.quotaGroups.find((g) => g.id === 'agent-copilot')!.budget = { limit: 10, unit: 'solicitudes', period: 'diario' }
    recordUsage('agent-copilot', 100, 2)
    expect(computeQuotas(cfg, cfg.agents).find((q) => q.id === 'agent-copilot')).toMatchObject({ source: 'estimate', remaining: 8, remainingPct: 80, usedRequests: 2 })
  })

  it('dice que queda cuota de Claude cuando Claude Code solo confirma que puede seguir', () => {
    const cfg = config()
    initQuota(folder, () => cfg, () => cfg.agents)
    const claude = cfg.agents.find((a) => a.provider === 'claude')!
    setClaudeRateLimit({ provider: 'claude', status: 'allowed', windows: [], receivedAt: Date.now() })
    const quota = computeQuotas(cfg, cfg.agents).find((q) => q.id === claude.quotaGroupId)!
    expect(quota.remainingPct).toBeNull()
    expect(quota.note).toContain('Te queda cuota')
  })

  it('Hermes enseña su uso en vez de N/D y, con OmniRoute, la cuota real de sus suscripciones', () => {
    const cfg = config()
    initQuota(folder, () => cfg, () => cfg.agents)
    const hermes = cfg.agents.find((a) => a.provider === 'hermes')!
    recordUsage(hermes.quotaGroupId, 1200, 3)
    const now = Date.now()
    const plain = computeQuotas(cfg, cfg.agents, now).find((q) => q.id === hermes.quotaGroupId)!
    expect(plain).toMatchObject({ source: 'none', remainingPct: null, usedRequests: 3, usedWeekRequests: 3, usedWeekTokens: 1200 })
    expect(plain.note).toContain('Hermes no tiene cuota propia')

    setOmniRouteQuotaReader({ inUse: () => true, read: async () => null })
    expect(computeQuotas(cfg, cfg.agents, now).find((q) => q.id === hermes.quotaGroupId)!.note).toContain('OmniRoute todavía no la ha dado')
    setOmniRouteQuota({
      matched: true,
      updatedAt: now,
      connections: [{ id: 'c1', name: 'Claude Max', provider: 'claude', limitReached: false, remainingPct: 42, windows: [{ name: 'weekly (7d)', remainingPct: 42, resetsAt: now + 3600_000 }] }]
    })
    const real = computeQuotas(cfg, cfg.agents, now).find((q) => q.id === hermes.quotaGroupId)!
    expect(real).toMatchObject({ source: 'real', remainingPct: 42, period: 'weekly (7d)', unit: '%' })
    // Pasado un rato sin volver a leerla, deja de ser dato real.
    expect(computeQuotas(cfg, cfg.agents, now + 21 * 60_000).find((q) => q.id === hermes.quotaGroupId)!.source).toBe('none')
    setOmniRouteQuotaReader(null)
    setOmniRouteQuota(null)
  })

  it('Antigravity enseña su cuota real de «agy /usage» y Codewhale el saldo de DeepSeek', () => {
    const cfg = config()
    const now = Date.now()
    const find = (id: string, at = now) => computeQuotas(cfg, cfg.agents, at).find((q) => q.id === id)!
    expect(find('agent-antigravity')).toMatchObject({ source: 'none', remainingPct: null })
    expect(find('agent-antigravity').note).toContain('agy /usage')

    setProbedQuotas({
      antigravity: {
        updatedAt: now,
        buckets: [
          { group: 'Gemini Models', id: 'gemini-5h', window: '5h', remainingPct: 64, resetsAt: now + 3600_000 },
          { group: 'Gemini Models', id: 'gemini-weekly', window: 'weekly', remainingPct: 31, resetsAt: now + 3 * 86400_000 },
          { group: 'Claude and GPT models', id: '3p-weekly', window: 'weekly', remainingPct: 5, resetsAt: now + 3 * 86400_000 }
        ]
      },
      deepseek: { amount: 4.2, currency: 'USD', available: true, updatedAt: now },
      codewhaleNoKey: false
    })
    // Trabaja con Gemini: cuenta el límite más bajo de Gemini, no el de Claude y GPT.
    expect(find('agent-antigravity')).toMatchObject({ source: 'real', remainingPct: 31, unit: '%' })
    expect(find('agent-codewhale')).toMatchObject({ source: 'real', remainingPct: null, money: { amount: 4.2, currency: 'USD', available: true } })
    // Pasado un rato sin volver a leerlas, dejan de ser dato real.
    expect(find('agent-antigravity', now + 21 * 60_000).source).toBe('none')

    setProbedQuotas({ codewhaleNoKey: true })
    expect(find('agent-codewhale').note).toContain('clave de DeepSeek')
    expect(find('agent-codewhale').money).toBeUndefined()
    setProbedQuotas({ antigravity: null, deepseek: null, codewhaleNoKey: false })
  })
})

describe('cuota del Agente kywai: sus créditos kywai', () => {
  const withKywai = () => mergeConfig({ ...structuredClone(DEFAULT_CONFIG), agents: [...structuredClone(DEFAULT_CONFIG.agents), structuredClone(KYWAI_AGENT)] }, folder)
  const account = (over: Partial<Parameters<typeof setKywaiAccount>[0] & object> = {}) => ({
    status: 'ok' as const, total: 150, month: 100, bought: 50, unlimited: false, plan: 'kywai Cloud', planCredits: 200,
    spent: 0, added: 0, byKind: [], moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos', ...over
  })
  const quotaOf = () => {
    const cfg = withKywai()
    return computeQuotas(cfg, cfg.agents).find((q) => q.agentIds.includes('kywai'))!
  }

  it('enseña los créditos que le quedan y a cuántas respuestas equivalen, no «No disponible»', () => {
    setKywaiAccount(account())
    const q = quotaOf()
    expect(q).toMatchObject({ kind: 'credits', source: 'real', remaining: 150, limit: 200 })
    expect(q.credits).toMatchObject({ total: 150, month: 100, bought: 50, unlimited: false, perCredit: 20, answers: 3000 })
    setKywaiAccount(null)
  })

  it('la cuenta de administración sale sin límite', () => {
    setKywaiAccount(account({ unlimited: true, planCredits: 0 }))
    const q = quotaOf()
    expect(q.credits?.unlimited).toBe(true)
    expect(q.limit).toBeUndefined()
    setKywaiAccount(null)
  })

  it('con el dato viejo (más de 10 min) vuelve a la nota sin números', () => {
    setKywaiAccount(account(), Date.now() - 11 * 60_000)
    const q = quotaOf()
    expect(q.credits).toBeUndefined()
    expect(q.note).toMatch(/1 crédito cada 20 respuestas/)
    setKywaiAccount(null)
  })
})
