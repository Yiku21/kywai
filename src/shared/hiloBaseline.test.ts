import { describe, expect, it } from 'vitest'
import type { ChatMessage } from './types'
import { baselineFrom } from './hiloBaseline'

const DAY = 86_400_000
const NOW = 100 * DAY
const user = (runId: string, at: number): ChatMessage => ({ id: `u${runId}${at}`, projectId: 'p', runId, author: { type: 'user' }, text: 'pide', createdAt: at })
const agent = (runId: string, at: number): ChatMessage => ({ id: `a${runId}${at}`, projectId: 'p', runId, author: { type: 'agent', agentId: 'claude' }, text: 'responde', createdAt: at })

describe('línea base del chat (F0)', () => {
  it('cuenta mensajes por petición y el tiempo a la primera señal', () => {
    const chat = [user('r1', NOW - 1000), agent('r1', NOW - 400), agent('r1', NOW - 300), agent('r1', NOW - 200), user('r2', NOW - 100), agent('r2', NOW - 50)]
    const b = baselineFrom([chat], [], NOW, 14)
    expect(b.requests).toBe(2)
    expect(b.messagesPerRequest.avg).toBe(2)
    expect(b.firstSignalMs.p50).toBeGreaterThan(0)
    expect(b.withoutSignal).toBe(0)
  })
  it('una petición sin respuesta cuenta como sin señal y no entra en las medias', () => {
    const b = baselineFrom([[user('r1', NOW - 10), user('r2', NOW - 20), agent('r2', NOW - 5)]], [], NOW, 14)
    expect(b.requests).toBe(1)
    expect(b.withoutSignal).toBe(1)
  })
  it('lo anterior al periodo no cuenta', () => {
    const b = baselineFrom([[user('viejo', NOW - 30 * DAY), agent('viejo', NOW - 30 * DAY + 1)]], [NOW - 30 * DAY], NOW, 14)
    expect(b.requests).toBe(0)
    expect(b.notices).toBe(0)
  })
  it('avisos por hora: media de las horas con alguno y pico', () => {
    const hour = 3_600_000
    const base = Math.floor((NOW - 5 * hour) / hour) * hour
    const b = baselineFrom([], [base + 1, base + 2, base + 3, base + hour + 1], NOW, 14)
    expect(b.notices).toBe(4)
    expect(b.noticesPerHour).toEqual({ avg: 2, peak: 3 })
  })
  it('sin datos todo va a cero', () => {
    expect(baselineFrom([], [], NOW, 14)).toMatchObject({ requests: 0, messagesPerRequest: { avg: 0, p50: 0, p90: 0 }, firstSignalMs: { p50: 0, p90: 0 }, notices: 0 })
  })
})
