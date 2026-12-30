import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import type { RunAgentOptions, RunAgentResult } from './types'
import { clearProviderPauses, runWithReserve, setReserveResolver, type ReserveProvider } from './providerReserve'

const A = 'https://a.example/v1'
const B = 'https://b.example/v1'
const C = 'https://c.example/v1'
const at = (base: string, extra: Partial<AgentConfig> = {}): AgentConfig => ({ id: 'q', name: 'Qwen', provider: 'cli', model: 'modelo-' + base[8], cli: { command: 'qwen', args: [], endpoint: base }, ...extra }) as unknown as AgentConfig
const reserve = (base: string, extra: Partial<AgentConfig> = {}): ReserveProvider => ({ base, agent: at(base, extra), secrets: { OPENAI_API_KEY: 'clave-' + base[8] } })
const ok: RunAgentResult = { ok: true, text: 'hecho', usage: { input: 1, output: 1 } }
const bad = (errorKind: RunAgentResult['errorKind'], errorMessage = 'x'): RunAgentResult => ({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind, errorMessage })

/** Lanza un encargo; `answers` dice qué contesta cada proveedor. */
async function go(answers: Record<string, RunAgentResult>, extra: Partial<RunAgentOptions> = {}) {
  const seen: { base: string; o: RunAgentOptions; secrets?: Record<string, string> }[] = []
  const notes: string[] = []
  const opts = { agent: at(A), prompt: 'haz esto', cwd: '/', mode: 'work', signal: new AbortController().signal, onTrace: (u: { text?: string }) => notes.push(u.text ?? ''), ...extra } as RunAgentOptions
  const res = await runWithReserve(opts, async (o, secrets) => {
    const base = o.agent.cli!.endpoint!
    seen.push({ base, o, secrets })
    return answers[base]!
  })
  return { res, seen, notes, order: seen.map((x) => x.base) }
}

afterEach(() => {
  clearProviderPauses('q')
  setReserveResolver(() => [])
  vi.useRealTimers()
})

describe('seguir con el siguiente proveedor', () => {
  it('sin fallos, solo trabaja el que está en uso', async () => {
    setReserveResolver(() => [reserve(B)])
    expect((await go({ [A]: ok })).order).toEqual([A])
  })

  it.each([bad('quota'), bad('auth'), bad('offline'), bad('failed', 'status 503 overloaded')])('si falla el proveedor sigue el siguiente, con su clave y su modelo, y avisa', async (fail) => {
    setReserveResolver(() => [reserve(B), reserve(C)])
    const r = await go({ [A]: fail, [B]: ok })
    expect(r.res.ok).toBe(true)
    expect(r.order).toEqual([A, B])
    expect(r.seen[0]!.secrets).toBeUndefined()
    expect(r.seen[1]!.secrets).toEqual({ OPENAI_API_KEY: 'clave-b' })
    expect(r.seen[1]!.o.model).toBe('modelo-b')
    expect(r.seen[1]!.o.prompt).toContain('haz esto\n\n')
    expect(r.notes[0]).toContain('b.example')
  })

  it('un fallo de la tarea o una cancelación no gasta la reserva', async () => {
    setReserveResolver(() => [reserve(B)])
    for (const kind of ['failed', 'cancelled', 'missing'] as const) expect((await go({ [A]: bad(kind, 'error de sintaxis') })).order).toEqual([A])
    const ctrl = new AbortController()
    ctrl.abort()
    expect((await go({ [A]: bad('offline') }, { signal: ctrl.signal })).order).toEqual([A])
  })

  it('si fallan todos devuelve el primer fallo, para que la tarea pase a otro agente', async () => {
    setReserveResolver(() => [reserve(B)])
    expect((await go({ [A]: bad('quota', 'sin saldo'), [B]: bad('offline') })).res).toMatchObject({ errorKind: 'quota', errorMessage: 'sin saldo' })
  })

  it('el que falló descansa un rato y luego vuelve a ser el primero', async () => {
    vi.useFakeTimers()
    setReserveResolver(() => [reserve(B)])
    await go({ [A]: bad('quota'), [B]: ok })
    const next = await go({ [B]: ok })
    expect(next.order).toEqual([B])
    // No lo empezó nadie: el encargo va tal cual.
    expect(next.seen[0]!.o.prompt).toBe('haz esto')
    vi.advanceTimersByTime(31 * 60_000)
    expect((await go({ [A]: ok })).order).toEqual([A])
  })

  it('una prueba de conexión nunca la contesta la reserva', async () => {
    setReserveResolver(() => [reserve(B)])
    const r = await go({ [A]: bad('auth') }, { onlyProvider: true })
    expect(r.order).toEqual([A])
    expect(r.res.ok).toBe(false)
  })

  it('lo difícil va al modelo de lo difícil del otro proveedor', async () => {
    setReserveResolver(() => [reserve(B, { strongModel: 'fuerte-b' })])
    const r = await go({ [A]: bad('quota'), [B]: ok }, { agent: at(A, { strongModel: 'fuerte-a' }), model: 'fuerte-a' })
    expect(r.seen[1]!.o.model).toBe('fuerte-b')
  })

  it('un subagente usa la reserva de su agente', async () => {
    const asked: string[] = []
    setReserveResolver((id) => (asked.push(id), [reserve(B)]))
    await go({ [A]: bad('quota'), [B]: ok }, { agent: at(A, { id: 'q-2', parentId: 'q' }) })
    expect(asked).toEqual(['q'])
  })
})
