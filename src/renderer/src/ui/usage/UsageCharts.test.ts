import { describe, expect, it } from 'vitest'
import type { UsageCall, UsageRun } from '@shared/types'
import { tokensByDay } from './UsageCharts'

const DAY = 24 * 3600_000
const call = (agentId: string, ts: number, n: number): UsageCall => ({ ts, kind: 'task', agentId, agentName: agentId, provider: 'claude', input: n, output: 0, cached: 0, durationMs: 1, ok: true })
const run = (calls: UsageCall[]): UsageRun => ({ runId: 'r', projectId: 'p', projectName: 'P', request: '', startedAt: calls[0].ts, status: 'ok', tasks: 1, tasksDone: 1, calls })

describe('tokensByDay', () => {
  it('suma por día y agente, y junta en «Otros» lo que pasa de 5 agentes', () => {
    const now = new Date(2026, 11, 7, 12).getTime()
    const calls = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => call(id, now - DAY, 100 - i))
    calls.push(call('a', now, 50))
    const { days, agents } = tokensByDay([run(calls)], now - 6 * DAY, now)
    expect(days).toHaveLength(7)
    expect(agents).toEqual(['a', 'b', 'c', 'd', '__otros'])
    expect(days[5].by.__otros).toBe(96 + 95)
    expect(days[6].by.a).toBe(50)
    expect(days[5].total).toBe(100 + 99 + 98 + 97 + 96 + 95)
  })

  it('«Todo» empieza en la primera petición y pasa a semanas enteras sin perder tokens', () => {
    const now = new Date(2026, 11, 7, 12).getTime()
    const runs = [run([call('a', now - 200 * DAY, 10)]), run([call('a', now - 199 * DAY, 5)]), run([call('a', now, 1)])]
    const { days, step } = tokensByDay(runs, 0, now)
    expect(step).toBe(7)
    expect(days).toHaveLength(29)
    expect(days[0].total).toBe(15)
    expect(days.reduce((n, d) => n + d.total, 0)).toBe(16)
  })
})
