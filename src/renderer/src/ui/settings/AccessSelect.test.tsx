// Subir a «Acceso completo» es un paso aparte que explica qué implica (27 dic 2026); bajar es inmediato.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { AgentAccess, ProjectSummary } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { AccessPicker } from '../left/AccessPicker'
import { AccessSelect } from './AccessSelect'

const mocks = vi.hoisted(() => ({ setAgentAccess: vi.fn(), setProjectAccess: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), api: mocks }))

let root: Root
let host: HTMLDivElement
const boton = (texto: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(texto))!
const dialogo = () => document.querySelector('[role="alertdialog"]')
const elegir = (value: AgentAccess) =>
  act(async () => {
    const select = host.querySelector('select')!
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: class { observe() {} disconnect() {} } })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  mocks.setAgentAccess.mockResolvedValue(undefined)
  mocks.setProjectAccess.mockImplementation(async (id: string, agentAccess: AgentAccess) => ({ id, name: 'P', agentAccess }))
  useCowork.setState({ mode: 'live', config: { ...DEFAULT_CONFIG, agentAccess: 'ask' } })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

it('acceso completo: explica qué implica y no cambia nada hasta confirmarlo', async () => {
  await act(async () => root.render(<AccessSelect />))
  await elegir('full')
  expect(mocks.setAgentAccess).not.toHaveBeenCalled()
  expect(dialogo()!.textContent).toContain('usar el ratón y el teclado')
  expect(dialogo()!.textContent).toContain('borrar archivos')
  await act(async () => boton('Dar acceso completo').click())
  expect(mocks.setAgentAccess).toHaveBeenCalledWith('full')
  expect(dialogo()).toBeNull()
})

it('cancelar deja los permisos como estaban', async () => {
  await act(async () => root.render(<AccessSelect />))
  await elegir('full')
  await act(async () => boton('Cancelar').click())
  expect(dialogo()).toBeNull()
  expect(mocks.setAgentAccess).not.toHaveBeenCalled()
  expect(host.querySelector('select')!.value).toBe('ask')
})

it('limitar los permisos no pide confirmar', async () => {
  useCowork.setState({ config: { ...DEFAULT_CONFIG, agentAccess: 'full' } })
  await act(async () => root.render(<AccessSelect />))
  await elegir('project')
  expect(dialogo()).toBeNull()
  expect(mocks.setAgentAccess).toHaveBeenCalledWith('project')
})

it('en un proyecto también se confirma, salvo que ya trabaje con acceso completo', async () => {
  const project = { id: 'p1', name: 'P' } as ProjectSummary
  await act(async () => root.render(<AccessPicker project={project} onError={() => {}} />))
  await act(async () => host.querySelector('button')!.click())
  await act(async () => boton('Acceso completo').click())
  expect(mocks.setProjectAccess).not.toHaveBeenCalled()
  await act(async () => boton('Dar acceso completo').click())
  expect(mocks.setProjectAccess).toHaveBeenCalledWith('p1', 'full')
})
