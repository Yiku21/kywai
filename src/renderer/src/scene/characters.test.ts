import { describe, expect, it } from 'vitest'
import { parseSkin, SKINS } from './agentSkin'
import { agentStateFor, blinkAmount, nextBlinkGap, type AgentState } from './characters'

const base: AgentState = { visual: 'idle', eyeSleep: 0, callAmt: 0, checkAmt: 0, fatigue: 0 }

describe('aspecto de los agentes', () => {
  it('recuerda el aspecto elegido', () => {
    // Lo guardado antes de la 1.26.4 (aspectos que ya no existen) se lee como peluche.
    for (const v of ['refugio', 'clasico', 'personajes', 'formas', 'pixel', 'otro', null]) expect(parseSkin(v)).toBe('peluche')
    for (const v of SKINS) expect(parseSkin(v)).toBe(v)
  })
})

describe('lo que hace el agente en el 3D', () => {
  it('sale de su cerebro', () => {
    expect(agentStateFor(base)).toBe('idle')
    expect(agentStateFor({ ...base, fatigue: 0.8 })).toBe('drowsy')
    expect(agentStateFor({ ...base, visual: 'thinking' })).toBe('pensando')
    expect(agentStateFor({ ...base, visual: 'working' })).toBe('working')
    expect(agentStateFor({ ...base, visual: 'waiting' })).toBe('humming')
    expect(agentStateFor({ ...base, visual: 'error' })).toBe('failed')
    expect(agentStateFor({ ...base, visual: 'offline' })).toBe('sleeping')
    expect(agentStateFor({ ...base, checkAmt: 0.9, visual: 'working' })).toBe('celebrate')
  })

  it('llamarte por «Te necesita» manda sobre todo lo demás', () => {
    expect(agentStateFor({ ...base, callAmt: 0.8, visual: 'error', checkAmt: 1 })).toBe('notifying')
  })
})

describe('parpadeo', () => {
  it('cierra y abre el párpado en un instante', () => {
    expect(blinkAmount(-0.1)).toBe(0)
    expect(blinkAmount(0.09)).toBeCloseTo(1)
    expect(blinkAmount(0.5)).toBe(0)
  })

  it('parpadea cada pocos segundos y a veces dos veces seguidas', () => {
    expect(nextBlinkGap(0.1)).toBe(0.25)
    expect(nextBlinkGap(0.5)).toBeGreaterThanOrEqual(2.5)
    expect(nextBlinkGap(0.99)).toBeLessThanOrEqual(6)
  })
})
