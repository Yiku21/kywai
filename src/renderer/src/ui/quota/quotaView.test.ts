import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { QuotaInfo } from '@shared/types'
import { agentsInUse, describeQuota, summarizeQuotas } from './quotaView'

const base: QuotaInfo = { id: 'kywai', label: 'Agente kywai', kind: 'credits', agentIds: ['kywai'], remainingPct: null, source: 'real', updatedAt: 1, remaining: 150, unit: 'créditos' }
const credits = (over: Partial<NonNullable<QuotaInfo['credits']>>): QuotaInfo => ({ ...base, credits: { total: 150, month: 100, bought: 50, unlimited: false, perCredit: 20, answers: 3000, ...over } })
const th = DEFAULT_CONFIG.thresholds

describe('panel de cuota del Agente kywai (créditos kywai)', () => {
  it('con créditos: dice cuántos quedan, no «No disponible»', () => {
    const v = describeQuota(credits({}), th, '#f5a524')
    expect(v.variant).toBe('balance')
    expect(v.fixedValue).toMatch(/150/)
    expect(v.sentence).toMatch(/3[.,\s]?000/)
  })

  it('avisa cuando quedan menos de 10', () => {
    expect(describeQuota(credits({ total: 9, answers: 180 }), th, undefined).variant).toBe('warn')
    expect(describeQuota(credits({ total: 10, answers: 200 }), th, undefined).variant).toBe('balance')
  })

  it('sin créditos: agotado', () => {
    const v = describeQuota(credits({ total: 0, answers: 0 }), th, undefined)
    expect(v.variant).toBe('empty')
    expect(v.barPct).toBe(0)
  })

  it('cuenta de administración: sin límite', () => {
    const v = describeQuota(credits({ unlimited: true }), th, undefined)
    expect(v.variant).toBe('balance')
    expect(v.fixedValue).toBe('Sin límite')
  })
})

const q = (id: string, label: string, remainingPct: number | null, over: Partial<QuotaInfo> = {}): QuotaInfo => ({
  id, label, kind: 'usage', agentIds: [id], remainingPct, source: 'real', updatedAt: 1, ...over
})

describe('botón de cuota de la cabecera (summarizeQuotas)', () => {
  // La captura de Noa (29 nov): Claude al 4 % no puede tapar lo que queda en los demás.
  const captura: QuotaInfo[] = [
    q('claude', 'Claude', 4),
    q('gpt', 'GPT', 67),
    q('gemini', 'Gemini', null, { usedRequests: 2 }),
    q('muse', 'Muse', 95, { source: 'estimate' }),
    q('hermes', 'Hermes', 85),
    q('lirio', 'Lirio Claudio', 86),
    q('agy', 'Antigravity CLI', 97),
    { ...credits({ unlimited: true }), id: 'kywai' },
    q('deepseek', 'DeepSeek', null, { usedRequests: 1 })
  ]

  // Prueba de usuario del 27 dic: «Cuota 98 %» por Antigravity con Claude al 35 % y Hermes al 26 %.
  const conUso = { usedWeekRequests: 5 }
  it('enseña la cuota más baja entre los agentes en uso, con su nombre', () => {
    const r = summarizeQuotas([q('claude', 'Claude', 35, conUso), q('hermes', 'Hermes', 26, conUso), q('agy', 'Antigravity CLI', 98, conUso)], th)
    expect(r).toMatchObject({ shownPct: 26, shownLabel: 'Hermes', shownIsMain: false })
  })

  it('un agente que no usas no sale aunque sea el más bajo', () => {
    const quotas = [q('claude', 'Claude', 35, conUso), q('gpt', 'GPT', 3, { usedRequests: 0, usedWeekRequests: 0 })]
    expect(summarizeQuotas(quotas, th).shownLabel).toBe('Claude')
    // …salvo que tenga tareas en el proyecto abierto o sea el agente principal.
    expect(summarizeQuotas(quotas, th, { inUse: ['gpt'] }).shownLabel).toBe('GPT')
    expect(summarizeQuotas(quotas, th, { main: 'gpt' }).shownLabel).toBe('GPT')
  })

  it('si ninguno baja del 50 %, enseña la del agente principal', () => {
    const quotas = [q('claude', 'Claude', 50, conUso), q('hermes', 'Hermes', 80, conUso)]
    expect(summarizeQuotas(quotas, th, { main: 'hermes' })).toMatchObject({ shownPct: 80, shownLabel: 'Hermes', shownIsMain: true })
    // El principal sin % (créditos, usos) no se puede enseñar: queda la más baja.
    expect(summarizeQuotas(quotas, th, { main: 'kywai' }).shownPct).toBe(50)
    expect(summarizeQuotas([q('claude', 'Claude', 49, conUso), quotas[1]], th, { main: 'hermes' }).shownLabel).toBe('Claude')
  })

  it('sin uso de ninguno todavía, la más baja de todas', () => {
    expect(summarizeQuotas(captura, th)).toMatchObject({ shownPct: 4, shownLabel: 'Claude' })
  })

  it('una cuota en uso agotada sale como 0 %', () => {
    expect(summarizeQuotas([q('claude', 'Claude', 0, conUso), q('gpt', 'GPT', 70, conUso)], th)).toMatchObject({ shownPct: 0, shownLabel: 'Claude' })
  })

  it('con otros agentes con margen, Claude al 4 % da un punto ámbar, no rojo', () => {
    const r = summarizeQuotas(captura, th)
    expect(r.flagged).toBe(1)
    expect(r.available).toBeGreaterThan(3)
    expect(r.dot).toBe('warn')
  })

  it('los agentes por usos, los créditos y el «sin límite» no mueven la cifra', () => {
    const r = summarizeQuotas([q('gemini', 'Gemini', null, { usedRequests: 2 }), credits({ unlimited: true }), q('claude', 'Claude', 40)], th)
    expect(r.shownPct).toBe(40)
    expect(summarizeQuotas([credits({}), q('gemini', 'Gemini', null)], th).shownPct).toBeNull()
  })

  it('un estimado que se enseña se marca como tal', () => {
    const r = summarizeQuotas([q('claude', 'Claude', 90), q('muse', 'Muse', 30, { source: 'estimate' })], th)
    expect(r.shownPct).toBe(30)
    expect(r.shownEstimate).toBe(true)
  })

  it('rojo solo si ningún agente útil tiene margen', () => {
    const apurados = summarizeQuotas([q('claude', 'Claude', 4), q('gpt', 'GPT', 0), q('gemini', 'Gemini', null, { usedRequests: 3 })], th)
    expect(apurados.available).toBe(0)
    expect(apurados.shownPct).toBe(0)
    expect(['alert', 'empty']).toContain(apurados.dot)
    expect(summarizeQuotas([q('gpt', 'GPT', 0)], th).dot).toBe('empty')
    expect(summarizeQuotas([q('claude', 'Claude', 15), q('gpt', 'GPT', 18)], th).dot).toBe('warn')
  })

  it('sin avisos no hay punto', () => {
    const r = summarizeQuotas([q('claude', 'Claude', 80), q('gpt', 'GPT', 60)], th)
    expect(r.dot).toBeNull()
    expect(r.shownPct).toBe(60)
  })
})

describe('agentes con tareas recientes en el proyecto abierto (agentsInUse)', () => {
  const DAY = 24 * 3600_000
  const now = 100 * DAY
  it('cuenta los de los últimos 7 días, sin repetir y en orden fijo', () => {
    const tasks = [
      { agentId: 'hermes', createdAt: now - DAY },
      { agentId: 'claude', createdAt: now - 20 * DAY, finishedAt: now - 2 * DAY },
      { agentId: 'hermes', createdAt: now - 2 * DAY },
      { agentId: 'gpt', createdAt: now - 9 * DAY, finishedAt: now - 8 * DAY }
    ]
    expect(agentsInUse(tasks, now)).toEqual(['claude', 'hermes'])
  })
})
