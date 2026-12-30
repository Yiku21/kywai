import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { EMPTY_USAGE, type RunAgentOptions, type RunAgentResult } from './types'
import { currentSecretEnv } from './secretScope'

const state = vi.hoisted(() => ({
  why: null as string | null,
  bridgeOff: false,
  results: [] as RunAgentResult[],
  calls: [] as { args: string[]; env: Record<string, string> }[]
}))

vi.mock('../omniroute', () => ({ ensureOmniRouteForHermes: async () => state.why, hermesNeedsSpaceOmniRoute: () => state.bridgeOff, withOmniRoute: <T>(work: () => Promise<T>) => work() }))
vi.mock('../hermesHomeMcp', () => ({ hermesHomeToolsets: () => [] }))
vi.mock('./spawn', async (orig) => ({
  ...(await orig<typeof import('./spawn')>()),
  runCli: async (run: { args: string[] }) => {
    state.calls.push({ args: run.args, env: { ...currentSecretEnv() } })
    return state.results.shift() ?? { ok: true, text: 'hola', usage: { ...EMPTY_USAGE } }
  }
}))

const { runHermes, warmHermes, setHermesSpaceMover } = await import('./hermes')

const pcAgent = (): AgentConfig =>
  ({ id: 'hermes', provider: 'hermes', modelProvider: 'omniroute', model: 'pc/estandar', lightModel: 'pc/ligero', strongModel: 'pc/fuerte' }) as AgentConfig
const opts = (agent: AgentConfig, model = 'pc/estandar'): RunAgentOptions => ({ agent, model, cwd: '/tmp', mode: 'plan', prompt: 'hola', signal: new AbortController().signal }) as RunAgentOptions
const SPACE = { modelProvider: 'omniroute', model: 'esp/estandar', lightModel: 'esp/ligero', strongModel: 'esp/fuerte' }

describe('Hermes en kywai cloud apuntado al OmniRoute del ordenador: pasa al del espacio', () => {
  beforeEach(() => {
    state.why = 'Hermes apuntaba al OmniRoute de tu equipo'
    state.bridgeOff = true
    state.results = []
    state.calls = []
    setHermesSpaceMover(null)
  })

  it('pasa al OmniRoute del espacio: sigue con sus modelos y su clave, sin error', async () => {
    setHermesSpaceMover(async () => ({ ok: true, moved: { agent: SPACE, key: 'clave-del-espacio' } }))
    const agent = pcAgent()
    const res = await runHermes(opts(agent), () => null)
    expect(res.ok).toBe(true)
    expect(state.calls).toHaveLength(1)
    expect(state.calls[0].args.join(' ')).toContain('esp/estandar')
    expect(state.calls[0].args.join(' ')).not.toContain('pc/')
    expect(state.calls[0].env.KYWAI_HERMES_KEY).toBe('clave-del-espacio')
    expect(agent.model, 'el agente queda con los modelos del espacio').toBe('esp/estandar')
  })

  it('el modelo de esta llamada se cambia por el del mismo nivel', async () => {
    setHermesSpaceMover(async () => ({ ok: true, moved: { agent: SPACE, key: 'k' } }))
    await runHermes(opts(pcAgent(), 'pc/ligero'), () => null)
    expect(state.calls[0].args.join(' ')).toContain('esp/ligero')
    state.calls = []
    await runHermes(opts(pcAgent(), 'pc/fuerte'), () => null)
    expect(state.calls[0].args.join(' ')).toContain('esp/fuerte')
  })

  it('si el espacio tampoco puede, dice el motivo (sin reserva no ejecuta nada)', async () => {
    setHermesSpaceMover(async () => ({ ok: false, message: 'Conecta tu Claude en Mi cuenta' }))
    const res = await runHermes(opts(pcAgent()), () => null)
    expect(res).toMatchObject({ ok: false, errorKind: 'offline', errorMessage: 'Conecta tu Claude en Mi cuenta' })
    expect(state.calls).toHaveLength(0)
  })

  it('si el espacio tampoco puede pero hay reserva de OpenRouter, sigue con ella', async () => {
    setHermesSpaceMover(async () => ({ ok: false, message: 'x' }))
    const res = await runHermes(opts(pcAgent()), (id) => (id.endsWith('openrouter-reserva:hermes') ? 'sk-or-reserva-123456' : null))
    expect(res.ok).toBe(true)
    expect(state.calls[0].args).toContain('openrouter')
  })

  it('si no está apuntado al ordenador, no se toca nada', async () => {
    state.bridgeOff = false
    let moved = 0
    setHermesSpaceMover(async () => {
      moved++
      return { ok: true, moved: { agent: SPACE, key: 'k' } }
    })
    const res = await runHermes(opts(pcAgent()), () => null)
    expect(res).toMatchObject({ ok: false, errorKind: 'offline' })
    expect(moved).toBe(0)
  })

  it('«warmHermes» (probar agentes, planificar) también lo pasa al espacio y queda listo', async () => {
    setHermesSpaceMover(async () => ({ ok: true, moved: { agent: SPACE, key: 'k' } }))
    const agent = pcAgent()
    expect(await warmHermes(agent)).toBeNull()
    expect(agent.model).toBe('esp/estandar')
  })
})
