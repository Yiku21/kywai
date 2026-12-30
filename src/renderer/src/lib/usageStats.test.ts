import { describe, expect, it } from 'vitest'
import type { UsageCall, UsageRun } from '@shared/types'
import { compactTokens, deltaText, effortCosts, quotaDeltas, shortDuration, summarize, usageCsv, usageRows } from './usageStats'

const call = (p: Partial<UsageCall>): UsageCall => ({
  ts: 0,
  kind: 'task',
  agentId: 'claude',
  agentName: 'Claude',
  provider: 'claude',
  input: 0,
  output: 0,
  cached: 0,
  durationMs: 0,
  ok: true,
  ...p
})

const H = 3600_000
const RESET = 10 * H

const runA: UsageRun = {
  runId: 'a',
  projectId: 'p',
  projectName: 'Proyecto',
  request: 'Haz una web, con "comillas"',
  startedAt: 0,
  finishedAt: 10 * 60_000,
  status: 'ok',
  tasks: 2,
  tasksDone: 2,
  calls: [
    call({ kind: 'plan', agentId: 'hermes', agentName: 'Hermes', provider: 'hermes', durationMs: 60_000, noTokens: true }),
    call({ input: 10_000, cached: 6000, output: 2000, durationMs: 8 * 60_000 }),
    call({ agentId: 'codex', agentName: 'Codex', provider: 'codex', input: 5000, output: 1000, durationMs: 7 * 60_000 })
  ],
  quotaBefore: {
    anthropic: { label: 'Claude', at: 0, windows: [{ name: 'seven_day', label: 'Ventana semanal', usedPct: 19, resetsAt: RESET }] },
    openai: { label: 'GPT', at: 0, windows: [{ name: 'primary', label: 'Ventana semanal', usedPct: 2, resetsAt: RESET }] }
  },
  quotaAfter: {
    anthropic: { label: 'Claude', at: 0, windows: [{ name: 'seven_day', label: 'Ventana semanal', usedPct: 21, resetsAt: RESET }] },
    // La ventana de GPT se renovó por medio: no se puede restar.
    openai: { label: 'GPT', at: 0, windows: [{ name: 'primary', label: 'Ventana semanal', usedPct: 1, resetsAt: RESET + 7 * 24 * H }] }
  }
}

const runB: UsageRun = {
  runId: 'b',
  projectId: 'p',
  projectName: 'Proyecto',
  request: 'Otra',
  startedAt: 0,
  finishedAt: 2 * 60_000,
  status: 'failed',
  tasks: 1,
  tasksDone: 0,
  calls: [call({ kind: 'plan', input: 3000, output: 500, durationMs: 30_000 }), call({ input: 4000, output: 0, ok: false, durationMs: 90_000 })]
}

describe('registro de consumo', () => {
  it('resta la cuota solo si es la misma ventana', () => {
    expect(quotaDeltas(runA.quotaBefore, runA.quotaAfter)).toEqual([
      { groupId: 'anthropic', group: 'Claude', window: 'seven_day', label: 'Ventana semanal', delta: 2 }
    ])
    expect(quotaDeltas(undefined, runA.quotaAfter)).toEqual([])
  })

  it('suma tokens, tiempo, coordinación, fallos y reparto por agente', () => {
    const t = summarize([runA, runB])
    expect(t.runs).toBe(2)
    expect(t.ok).toBe(1)
    expect(t.failed).toBe(1)
    expect(t.wallMs).toBe(12 * 60_000)
    // Los agentes trabajaron a la vez: más tiempo de agentes que real.
    expect(t.agentMs).toBe(60_000 + 8 * 60_000 + 7 * 60_000 + 30_000 + 90_000)
    expect(t.tokens).toBe(12_000 + 6000 + 3500 + 4000)
    expect(t.freshTokens).toBe(6000 + 6000 + 3500 + 4000)
    expect(t.planTokens).toBe(3500)
    expect(t.wastedTokens).toBe(4000)
    expect(t.noTokenCalls).toBe(1)
    expect(t.byAgent.map((a) => [a.name, a.calls, a.tokens])).toEqual([
      ['Claude', 3, 19_500],
      ['Codex', 1, 6000],
      ['Hermes', 1, 0]
    ])
    expect(t.quota).toEqual([{ key: 'anthropic:seven_day', group: 'Claude', label: 'Ventana semanal', delta: 2, runs: 1 }])
  })

  it('reparte los tokens y suma lo ahorrado y los bucles (¿Dónde se van mis tokens?)', () => {
    const runC: UsageRun = {
      ...runB,
      runId: 'c',
      status: 'ok',
      calls: [
        call({ kind: 'plan', input: 1000, output: 0 }),
        call({ input: 5000, output: 0, trimmedTokens: 6000, loops: 1 }),
        call({ kind: 'verify', input: 2000, output: 0, trimmedTokens: 500 }),
        call({ input: 700, output: 0, ok: false })
      ]
    }
    const t = summarize([runC])
    expect(t.workTokens).toBe(5000)
    expect(t.verifyTokens).toBe(2000)
    expect(t.wastedTokens).toBe(700)
    expect(t.tokens - t.workTokens - t.verifyTokens - t.wastedTokens).toBe(1000)
    expect(t.trimmedTokens).toBe(6500)
    expect(t.trimmedCalls).toBe(2)
    expect(t.loops).toBe(1)
  })

  it('nombra las ventanas de cuota en corto y sin partir «+5 %»', () => {
    const d = (label: string) => deltaText({ groupId: 'g', group: 'Claude', window: 'w', label, delta: 5 })
    expect(d('Ventana de 5 h')).toBe('Claude 5 h +5 %')
    expect(d('Ventana semanal')).toBe('Claude semana +5 %')
    expect(d('Semanal (Fable)')).toBe('Claude semana Fable +5 %')
  })

  it('formatea tokens y tiempos', () => {
    expect(compactTokens(950)).toBe('950')
    expect(compactTokens(1500)).toBe('1,5 k')
    expect(compactTokens(184_000)).toBe('184 k')
    expect(compactTokens(2_150_000)).toBe('2,2 M')
    expect(shortDuration(45_000)).toBe('45 s')
    expect(shortDuration(12 * 60_000)).toBe('12 min')
    expect(shortDuration(65 * 60_000)).toBe('1 h 05 min')
  })

  it('exporta un CSV con una fila por llamada y texto entrecomillado cuando hace falta', () => {
    const csv = usageCsv([runA]).trim().split('\n')
    expect(csv).toHaveLength(4)
    expect(csv[0]).toMatch(/^fecha,proyecto,peticion,/)
    expect(csv[1]).toContain('"Haz una web, con ""comillas"""')
    expect(csv[1]).toContain('Claude Ventana semanal +2%')
    expect(csv[1]).toContain('planificar,Hermes,hermes,,,,,60,si')
    expect(csv[2]).toContain('tarea,Claude,claude,,10000,2000,6000,480,si')
    expect(csv[0]).toMatch(/,coste_api_usd,coste_origen$/)
    expect(csv[1]).toMatch(/,si,,sin_precio$/)
  })
})

describe('tiempos por paso', () => {
  it('cuenta el reloj de cada paso sin sumar dos veces lo que va a la vez', async () => {
    const { stepTimes, cachedShare } = await import('./usageStats')
    const c = (kind: 'plan' | 'task' | 'verify', end: number, ms: number, cached = 0) => ({ ts: end, kind, agentId: 'a', agentName: 'A', provider: 'claude' as const, input: 100, output: 0, cached, durationMs: ms, ok: true })
    expect(stepTimes([c('plan', 6000, 6000), c('task', 20_000, 14_000), c('task', 28_000, 10_000), c('verify', 40_000, 12_000)])).toEqual([
      { step: 'plan', ms: 6000 },
      { step: 'task', ms: 22_000 },
      { step: 'verify', ms: 12_000 }
    ])
    expect(cachedShare([c('task', 1, 1, 90)])).toBe(0.9)
  })
})

describe('usageRows', () => {
  const run = (calls: UsageCall[]): UsageRun => ({ runId: 'r', startedAt: 0, calls }) as unknown as UsageRun
  it('suma las copias con su agente y reparte el total', () => {
    const rows = usageRows([run([
      call({ ts: 10, agentId: 'claude', agentName: 'Claude', model: 'opus', input: 60, output: 20, cached: 30 }),
      call({ ts: 10, agentId: 'codex', agentName: 'Codex', model: 'gpt', input: 15, output: 5, cached: 0 }),
      call({ ts: 1, agentId: 'codex', agentName: 'Codex', model: 'gpt', input: 999, output: 0, cached: 0 })
    ])], 5, 'agent')
    expect(rows.map((r) => [r.key, r.tokens, r.share, r.calls])).toEqual([['claude', 80, 0.8, 1], ['codex', 20, 0.2, 1]])
    expect(rows[0].cached).toBe(0.5)
    expect(rows[0]).toMatchObject({ input: 60, output: 20, failed: 0 })
  })
  it('por modelo, y sin inventar tokens en quien no los informa', () => {
    const rows = usageRows([run([call({ ts: 10, model: undefined, input: 0, output: 0, cached: 0, noTokens: true })])], 0, 'model')
    expect(rows[0]).toMatchObject({ key: '', calls: 1, perCall: null, cached: null, share: 0 })
  })
})

describe('cuánto gasta cada modo del selector de esfuerzo', () => {
  const runs = (effort: UsageRun['effort'], outputs: number[], extra: Partial<UsageRun> = {}): UsageRun[] =>
    outputs.map((output, i) => ({ ...runA, runId: `${effort}-${i}`, lane: 'full', calls: [call({ output })], ...(effort ? { effort } : {}), ...extra }))
  const auto = runs(undefined, [100, 100, 100, 100, 9000])

  it('compara la mediana de cada modo con la de Automático', () => {
    expect(effortCosts([...auto, ...runs('low', [50, 50, 50, 50, 50]), ...runs('team', [300, 310, 320, 330, 340])])).toEqual({ low: 0.5, team: 3.2 })
  })

  it('sin bastantes peticiones no inventa un número', () => {
    expect(effortCosts([...auto, ...runs('high', [300, 300, 300, 300])])).toEqual({})
    expect(effortCosts([...auto.slice(1), ...runs('high', [300, 300, 300, 300, 300])])).toEqual({})
  })

  it('no cuentan las que fallaron ni las que no pasaron por el selector', () => {
    expect(effortCosts([...auto, ...runs('high', [1, 1, 1, 1, 1], { status: 'failed' })])).toEqual({})
    expect(effortCosts([...auto.map((r) => ({ ...r, lane: undefined })), ...runs('high', [1, 1, 1, 1, 1])])).toEqual({})
  })

  it('lo leído de caché pesa la décima parte', () => {
    const cached = runs('low', [0, 0, 0, 0, 0], { calls: [call({ input: 5000, cached: 5000 })] })
    expect(effortCosts([...auto, ...cached])).toEqual({ low: 1 })
  })
})
