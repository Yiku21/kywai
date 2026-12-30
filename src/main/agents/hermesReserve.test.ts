import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { EMPTY_USAGE, type RunAgentOptions, type RunAgentResult } from './types'
import { currentSecretEnv } from './secretScope'

const state = vi.hoisted(() => ({ why: null as string | null, results: [] as RunAgentResult[], calls: [] as { args: string[]; env: Record<string, string> }[] }))

vi.mock('../omniroute', () => ({ ensureOmniRouteForHermes: async () => state.why, hermesNeedsSpaceOmniRoute: () => false, withOmniRoute: <T>(work: () => Promise<T>) => work() }))
vi.mock('../hermesHomeMcp', () => ({ hermesHomeToolsets: () => [] }))
vi.mock('./spawn', async (orig) => ({
  ...(await orig<typeof import('./spawn')>()),
  runCli: async (run: { args: string[] }) => {
    state.calls.push({ args: run.args, env: { ...currentSecretEnv() } })
    return state.results.shift() ?? { ok: true, text: 'hola', usage: { ...EMPTY_USAGE } }
  }
}))

const { runHermes } = await import('./hermes')

const agent = { id: 'hermes', provider: 'hermes', modelProvider: 'omniroute', model: 'cc/claude-sonnet' } as AgentConfig
const opts = (): RunAgentOptions => ({ agent, model: 'cc/claude-sonnet', cwd: '/tmp', mode: 'plan', prompt: 'hola', signal: new AbortController().signal }) as RunAgentOptions
const withReserve = (id: string): string | null => (id.endsWith('openrouter-reserva:hermes') ? 'sk-or-reserva-123456' : null)

describe('Hermes con OmniRoute y la reserva de OpenRouter', () => {
  beforeEach(() => {
    state.why = null
    state.results = []
    state.calls = []
  })

  it('si OmniRoute no está, sigue con OpenRouter gratis y su clave de reserva', async () => {
    state.why = 'OmniRoute no está encendido'
    const res = await runHermes(opts(), withReserve)
    expect(res.ok).toBe(true)
    expect(state.calls).toHaveLength(1)
    expect(state.calls[0].args.join(' ')).toContain('openrouter/free')
    expect(state.calls[0].args).toContain('openrouter')
    expect(state.calls[0].env.OPENROUTER_API_KEY).toBe('sk-or-reserva-123456')
  })

  it('si OmniRoute contesta con un fallo de conexión o de cupo, repite con la reserva', async () => {
    state.results = [{ ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: 'quota', errorMessage: 'límite' }]
    const res = await runHermes(opts(), withReserve)
    expect(res.ok).toBe(true)
    expect(state.calls).toHaveLength(2)
    expect(state.calls[1].args.join(' ')).toContain('openrouter/free')
  })

  it('sin clave de reserva, dice el motivo como antes', async () => {
    state.why = 'OmniRoute no está encendido'
    const res = await runHermes(opts(), () => null)
    expect(res).toMatchObject({ ok: false, errorKind: 'offline', errorMessage: 'OmniRoute no está encendido' })
    expect(state.calls).toHaveLength(0)
  })

  it('con tu suscripción de ChatGPT o Claude en Hermes, si se queda sin cupo también sigue con la reserva', async () => {
    state.why = 'no debería mirarse OmniRoute'
    state.results = [{ ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: 'quota', errorMessage: 'límite' }]
    const res = await runHermes({ ...opts(), model: 'gpt-5.5', agent: { ...agent, modelProvider: 'openai-codex', model: 'gpt-5.5' } }, withReserve)
    expect(res.ok).toBe(true)
    expect(state.calls).toHaveLength(2)
    expect(state.calls[0].args.join(' ')).toContain('gpt-5.5')
    expect(state.calls[1].env.OPENROUTER_API_KEY).toBe('sk-or-reserva-123456')
  })

  it('otros fallos no cambian de proveedor', async () => {
    state.results = [{ ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: 'failed', errorMessage: 'x' }]
    const res = await runHermes(opts(), withReserve)
    expect(res.ok).toBe(false)
    expect(state.calls).toHaveLength(1)
  })
})
