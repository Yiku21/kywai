import { afterEach, describe, expect, it } from 'vitest'
import { useCowork } from './cowork'

const initialState = useCowork.getState()
afterEach(() => useCowork.setState(initialState, true))

it.each([false, true])('los registros de configuración no reemplazan los datos del proyecto (demo=%s)', (demo) => {
  const before = useCowork.getState()
  before.applyEvent({
    id: `setup-log-${demo}`,
    ts: Date.now(),
    demo,
    kind: 'setup.log',
    toolId: 'node',
    line: 'Comprobando Node.js'
  })
  expect(useCowork.getState().live).toBe(before.live)
  expect(useCowork.getState().demo).toBe(before.demo)
})

describe('configuración devuelta por el servidor', () => {
  it('applyConfig la mete en la app sin esperar al aviso (el agente recién añadido sale ya en «Configura»)', async () => {
    const { applyConfig, useCowork: store } = await import('./cowork')
    const before = store.getState().config
    const agent = { ...before.agents[0], id: 'local-nuevo', name: 'Modelo local', enabled: true }
    applyConfig({ ...before, agents: [...before.agents, agent] })
    expect(store.getState().config.agents.some((a) => a.id === 'local-nuevo')).toBe(true)
  })
})

describe('dónde se abre un archivo', () => {
  const item = { projectId: 'p1', relPath: 'artifacts/foto.png', name: 'foto.png' }

  it('con el espacio 3D libre, en su columna (sin ampliar)', () => {
    useCowork.setState({ splitChat: null, browserOpen: false })
    useCowork.getState().openPreview([item])
    expect(useCowork.getState().preview?.items[0].name).toBe('foto.png')
    expect(useCowork.getState().previewMaximized).toBe(false)
  })

  it('si la columna la ocupa otro chat o el navegador, en grande y delante', () => {
    useCowork.setState({ splitChat: { projectId: 'p1', conversationId: 'c2' }, browserOpen: false })
    useCowork.getState().openPreview([item])
    expect(useCowork.getState().previewMaximized).toBe(true)
    useCowork.getState().closePreview()
    useCowork.setState({ splitChat: null, browserOpen: true })
    useCowork.getState().openPreview([item])
    expect(useCowork.getState().previewMaximized).toBe(true)
  })
})
