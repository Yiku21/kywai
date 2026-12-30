import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { coordinatorName, lookupAgent } from './agents'

const hermes = { id: 'hermes', name: 'Hermes', color: '#ffaa00', provider: 'hermes', enabled: true } as unknown as AgentConfig
const claude = { id: 'claude', name: 'Claude', color: '#cc7755', provider: 'claude', enabled: true } as unknown as AgentConfig
const slice = { hermes, claude }

describe('lookupAgent y el coordinador', () => {
  it('el coordinador se llama «kywai / <agente>» y lleva la cotorra', () => {
    const look = lookupAgent('hermes', slice, [], 'hermes')
    expect(look.name).toBe('kywai / Hermes')
    expect(look.coordinator).toBe(true)
    // Su nombre guardado y su inicial no cambian.
    expect(look.robot.name).toBe('Hermes')
    expect(look.initial).toBe('H')
  })

  it('si coordina otro agente, el cambio va con su nombre', () => {
    expect(lookupAgent('claude', slice, [], 'claude').name).toBe(coordinatorName('Claude'))
    const hermesLook = lookupAgent('hermes', slice, [], 'claude')
    expect(hermesLook.name).toBe('Hermes')
    expect(hermesLook.coordinator).toBeUndefined()
  })

  it('un becario nunca se presenta como el coordinador', () => {
    const becario = { ...hermes, id: 'hermes-becario-1', isSubagent: true } as AgentConfig
    expect(lookupAgent('hermes-becario-1', { 'hermes-becario-1': becario }, [], 'hermes-becario-1').coordinator).toBeUndefined()
  })
})
