// La cara de un agente en «Mis agentes»: su logo oficial, salvo los especialistas, que llevan su propio peluche
// (4 dic 2026: Sofi Redes, Vale Textos… salían todos con el logo de kywai, que era su motor).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { AgentLogoFace } from './AgentLogoFace'
import { DEFAULT_AGENTS } from '@shared/defaults'
import { plushImage } from './plush'
import { PlushAvatar } from './PlushAvatar'
import { AgentAvatar, AgentPill } from '@/ui/common/AgentBits'
import { lookupAgent } from '@/ui/common/agents'
import { agentLogoOf } from './agentLogo'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const kywai = { id: 'kywai', name: 'Agente kywai', provider: 'kywai', model: 'm', color: '#207efe', stationId: 'st', role: '', strengths: [], enabled: true } as unknown as AgentConfig

describe('AgentLogoFace', () => {
  it('el brillo tiene una zona visible aunque los ojos al pensar sean dos líneas horizontales', () => {
    const agent = DEFAULT_AGENTS.find((a) => a.provider === 'hermes')!
    act(() => root.render(<PlushAvatar agent={agent} size={56} pose="piensa" />))
    expect(host.querySelector('filter')?.getAttribute('filterUnits')).toBe('userSpaceOnUse')
  })

  it('Hermes tiene su propio robot en Mis agentes, la lista y la píldora aunque coordine', () => {
    const agent = DEFAULT_AGENTS.find((a) => a.provider === 'hermes')!
    const look = lookupAgent(agent.id, {}, DEFAULT_AGENTS, agent.id)
    act(() => root.render(<><AgentLogoFace agent={agent} size={52} /><AgentAvatar look={look} /><AgentPill look={look} /></>))
    const robots = host.querySelectorAll('[role="img"]')
    expect(robots).toHaveLength(3)
    for (const robot of robots) expect(robot.innerHTML).toContain(plushImage('hermes', 32))
  })

  it('un agente lleva su logo; un especialista hecho sobre él, no', () => {
    const logo = agentLogoOf(kywai)
    expect(logo).toBeTruthy()
    act(() => root.render(<AgentLogoFace agent={kywai} size={52} />))
    const srcs = () => [...host.querySelectorAll('img')].map((i) => i.getAttribute('src'))
    expect(srcs()).toContain(logo)
    const sofi = { ...kywai, id: 'sofi-redes', name: 'Sofi Redes', color: '#08ba7d', specialty: { id: 'redes', engine: 'kywai' } } as AgentConfig
    act(() => root.render(<AgentLogoFace agent={sofi} size={52} />))
    expect(srcs()).not.toContain(logo)
  })
})
