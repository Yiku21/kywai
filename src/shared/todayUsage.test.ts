import { describe, expect, it } from 'vitest'
import type { UsageCall, UsageRun } from './types'
import { shortTokens, todayUsage } from './todayUsage'

const call = (ts: number, extra: Partial<UsageCall> = {}): UsageCall => ({
  ts,
  kind: 'task',
  agentId: 'a',
  agentName: 'A',
  provider: 'anthropic' as UsageCall['provider'],
  input: 1000,
  output: 500,
  cached: 0,
  durationMs: 1,
  ok: true,
  costUsd: 0.5,
  ...extra
})

const run = (calls: UsageCall[], finishedAt?: number): UsageRun => ({
  runId: 'r' + Math.random(),
  projectId: 'p',
  projectName: 'P',
  request: 'x',
  startedAt: calls[0]?.ts ?? 0,
  finishedAt,
  status: 'ok',
  tasks: 1,
  tasksDone: 1,
  calls
})

describe('todayUsage', () => {
  const now = new Date(2026, 11, 7, 15, 0).getTime()
  const yesterday = new Date(2026, 11, 6, 23, 0).getTime()
  const morning = new Date(2026, 11, 7, 9, 0).getTime()

  it('suma solo las llamadas de hoy, aunque la petición empezara ayer', () => {
    const u = todayUsage([run([call(yesterday), call(morning)], morning), run([call(yesterday)], yesterday)], now)
    expect(u.calls).toBe(1)
    expect(u.tokens).toBe(1500)
    expect(u.usd).toBeCloseTo(0.5)
    expect(u.approx).toBe(false)
  })

  it('usa la estimación si el agente no cuenta tokens y lo marca como aproximado', () => {
    const u = todayUsage([run([call(morning, { noTokens: true, estInput: 40, estOutput: 60, costUsd: undefined, model: 'modelo-raro' })])], now)
    expect(u.tokens).toBe(100)
    expect(u.approx).toBe(true)
  })

  it('aparta los tokens de caché, sin contar los de quien no informa', () => {
    const u = todayUsage([run([call(morning, { input: 1000, cached: 900, output: 10 }), call(morning, { noTokens: true, cached: 50, estInput: 5 })])], now)
    expect(u.cached).toBe(900)
  })

  it('escribe los tokens cortos', () => {
    expect(shortTokens(950)).toBe('950')
    expect(shortTokens(1234)).toBe('1,2 k')
    expect(shortTokens(2_500_000)).toBe('2,5 M')
  })
})
