import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'

const state = vi.hoisted(() => ({ why: null as string | null, ensured: 0, gateway: 0 }))

vi.mock('../omniroute', () => ({
  ensureOmniRouteForHermes: async () => {
    state.ensured++
    return state.why
  },
  hermesNeedsSpaceOmniRoute: () => false,
  withOmniRoute: <T>(work: () => Promise<T>) => work()
}))
vi.mock('../hermesHomeMcp', () => ({ hermesHomeToolsets: () => [] }))
vi.mock('./hermesGateway', () => ({
  warmHermesGateway: async () => {
    state.gateway++
    return true
  },
  noteHermesUse: () => undefined
}))

const { warmHermes } = await import('./hermes')

const agent = (over: Partial<AgentConfig>): AgentConfig => ({ id: 'hermes', name: 'Hermes', provider: 'hermes', modelProvider: 'omniroute', model: 'auto/smart', ...over }) as AgentConfig

describe('warmHermes: encender OmniRoute antes de cronometrar a Hermes', () => {
  beforeEach(() => {
    state.why = null
    state.ensured = 0
    state.gateway = 0
  })

  it('Hermes con OmniRoute: lo enciende y queda listo', async () => {
    expect(await warmHermes(agent({}))).toBeNull()
    expect(state.ensured).toBe(1)
    expect(state.gateway, 'y su gateway, a la vez').toBe(1)
  })

  it('si OmniRoute no enciende, da el motivo (para no decir «no responde»)', async () => {
    state.why = 'OmniRoute no está encendido'
    expect(await warmHermes(agent({}))).toBe('OmniRoute no está encendido')
  })

  it('con otros agentes no toca nada; Hermes sin OmniRoute solo despierta su gateway', async () => {
    expect(await warmHermes(agent({ provider: 'claude' }))).toBeNull()
    expect(state.gateway).toBe(0)
    expect(await warmHermes(agent({ modelProvider: 'anthropic' }))).toBeNull()
    expect(state.ensured).toBe(0)
    expect(state.gateway).toBe(1)
  })
})
