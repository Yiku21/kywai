import { beforeEach, describe, expect, it } from 'vitest'
import { agentsOn, resetAgentsPref, setAgentsOn } from './agentsPref'

describe('interruptor «Agentes»', () => {
  beforeEach(() => {
    localStorage.clear()
    resetAgentsPref()
  })

  it('viene encendido de fábrica', () => {
    expect(agentsOn()).toBe(true)
  })

  it('al apagarlo se recuerda en este dispositivo y al encenderlo vuelve a la fábrica', () => {
    setAgentsOn(false)
    expect(agentsOn()).toBe(false)
    resetAgentsPref()
    expect(agentsOn()).toBe(false)
    setAgentsOn(true)
    resetAgentsPref()
    expect(agentsOn()).toBe(true)
    expect(localStorage.getItem('aicowork.agentes')).toBeNull()
  })
})
