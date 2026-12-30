import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAgentsPref, setAgentsOn } from '@/lib/agentsPref'
import { emptySlice, useCowork } from '@/store/cowork'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { Task } from '@shared/types'
import { SpaceHeader } from './SpaceHeader'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  useCowork.setState({ mode: 'demo', liveOpen: false, friendsOpen: false, pizarrasOpen: false })
  alguienTrabaja()
})

/** Un agente trabajando en la demo: «En vivo» solo se ofrece mientras alguien trabaja. */
function alguienTrabaja(): void {
  const a = DEFAULT_CONFIG.agents[0]
  const task = { id: 't1', projectId: 'p1', agentId: a.id, status: 'running', startedAt: 1, title: 't1', lastActivityAt: Date.now(), lastActivity: 'Trabajando' } as Task
  const demo = emptySlice(DEFAULT_CONFIG)
  useCowork.setState({
    config: DEFAULT_CONFIG,
    demo: { ...demo, tasks: { t1: task }, runtimes: { [a.id]: { agentId: a.id, activity: 'working', taskId: 't1', location: 'station', lastActivityAt: Date.now() } } }
  })
}

afterEach(() => {
  setAgentsOn(true)
  resetAgentsPref()
  act(() => root.unmount())
  container.remove()
  useCowork.setState({ liveOpen: false })
  vi.unstubAllGlobals()
})

const liveButton = (): HTMLButtonElement | null => container.querySelector<HTMLButtonElement>('button[aria-pressed][title*="En vivo"], button[aria-pressed][title="Volver al espacio"]')

describe('«En vivo» en la barra del espacio', () => {
  it('si nadie trabaja ni siquiera sale', async () => {
    useCowork.setState({ demo: emptySlice(DEFAULT_CONFIG) })
    await act(async () => root.render(<SpaceHeader />))
    expect(liveButton()).toBeNull()
  })

  it('es una opción más junto a 3D / 2D: al pulsarla ocupa el panel y al volver a pulsarla vuelve el espacio', async () => {
    await act(async () => root.render(<SpaceHeader />))
    const btn = liveButton()!
    expect(btn).not.toBeNull()
    expect(btn.getAttribute('aria-pressed')).toBe('false')
    await act(async () => btn.click())
    expect(useCowork.getState().liveOpen).toBe(true)
    expect(liveButton()!.getAttribute('aria-pressed')).toBe('true')
    // Con «En vivo» abierto, ni 3D ni 2D salen marcados.
    expect(container.querySelectorAll('[role="radio"][aria-checked="true"]').length).toBe(0)
    await act(async () => liveButton()!.click())
    expect(useCowork.getState().liveOpen).toBe(false)
  })

  it('pulsar 3D o 2D vuelve al espacio', async () => {
    useCowork.setState({ liveOpen: true })
    await act(async () => root.render(<SpaceHeader />))
    const two = [...container.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === '2D')!
    await act(async () => two.click())
    expect(useCowork.getState().liveOpen).toBe(false)
    expect(two.getAttribute('aria-checked')).toBe('true')
  })

  it('abrirla cierra Amigos y kywai Colab', async () => {
    useCowork.setState({ friendsOpen: true })
    await act(async () => root.render(<SpaceHeader />))
    await act(async () => liveButton()!.click())
    const st = useCowork.getState()
    expect(st.liveOpen).toBe(true)
    expect(st.friendsOpen).toBe(false)
  })

  it('con «Agentes» apagado «En vivo» sigue ahí (sin 3D/2D) y se abre y se cierra igual', async () => {
    setAgentsOn(false)
    await act(async () => root.render(<SpaceHeader />))
    expect(container.querySelector('[role="radiogroup"][aria-label*="3D"]')).toBeNull()
    const btn = liveButton()!
    expect(btn).not.toBeNull()
    await act(async () => btn.click())
    expect(useCowork.getState().liveOpen).toBe(true)
    expect(container.querySelector('h2')!.textContent).toBe('Equipo en vivo')
    await act(async () => liveButton()!.click())
    expect(useCowork.getState().liveOpen).toBe(false)
  })
})
