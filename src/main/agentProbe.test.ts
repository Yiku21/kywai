import { describe, expect, it } from 'vitest'
import { probeReport, probeSlowNote } from './agentProbe'
import { timedCodexParser } from './agents/codex'
import type { JsonlParser } from './agents/types'

// 4 dic 2026: Codex tardó 18 s en decir «OK» en la prueba de agentes; la tabla dice ahora en qué se fue el tiempo.
describe('prueba de agentes: en qué se va el tiempo', () => {
  it('rápido o sin datos: nada', () => {
    expect(probeSlowNote(undefined)).toBeNull()
    expect(probeSlowNote({ totalMs: 2000, startupMs: 500 })).toBeNull()
  })
  it('lento: arranque, reintentos y primera respuesta', () => {
    const n = probeSlowNote({ totalMs: 18_000, startupMs: 1200, retries: 5, firstTextMs: 17_400 })
    expect(n).toBe('arranca en 1.2 s · 5 reintentos de conexión · contesta a los 17 s')
    const t = probeReport([{ name: 'Codex', ok: true, ms: 18_000, model: 'gpt-6-luna', slow: n! }])
    expect(t).toContain('Responde (arranca en 1.2 s')
  })
  it('el analizador de Codex cuenta los reintentos de conexión', () => {
    const inner: JsonlParser = { line: () => {}, finish: () => ({ ok: true, text: 'OK', usage: { input: 0, output: 0 } }) }
    const p = timedCodexParser(inner)
    p.line({ type: 'thread.started', thread_id: '01a23ec3-0b9a-75d2-b859-e3b1ef12c72b' })
    p.line({ type: 'error', message: 'Reconnecting... 2/5 (unexpected status 401)' })
    p.line({ type: 'item.completed', item: { id: 'item_0', type: 'error', message: 'Falling back from WebSockets to HTTPS transport.' } })
    p.line({ type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text: 'OK' } })
    const r = p.finish({ code: 0, signal: null, stderr: '', timedOut: false } as never)
    expect(r.timing?.retries).toBe(2)
    expect(r.timing?.startupMs).toBeDefined()
    expect(r.timing?.firstTextMs).toBeDefined()
  })
})
