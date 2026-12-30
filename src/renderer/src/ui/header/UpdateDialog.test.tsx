import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useCowork } from '@/store/cowork'
import { UpdateDialog } from './UpdateDialog'

const mocks = vi.hoisted(() => ({
  checkForUpdates: vi.fn(), updatePending: vi.fn(), checkUpdate: vi.fn(), installUpdate: vi.fn()
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/api')>(),
  api: { checkForUpdates: mocks.checkForUpdates, updatePending: mocks.updatePending },
  deviceUpdater: () => ({ ventana: true, checkUpdate: mocks.checkUpdate, installUpdate: mocks.installUpdate })
}))

let root: Root
const abrir = () => act(async () => root.render(<UpdateDialog onClose={() => undefined} />))
const boton = (texto: string) => [...document.querySelectorAll('button')].find(b => b.textContent === texto)
const actual = { state: 'current', current: '1.386.2' }
const nueva = { state: 'available', current: '1.386.2', latest: '1.386.8' }

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  root = createRoot(document.createElement('div'))
  useCowork.setState({ updatePending: null, deviceInfo: null, deviceUpdate: null, cloudVersion: null })
  mocks.checkForUpdates.mockResolvedValue({ cloud: { version: '1.386.8' }, canUpdate: false, commits: [] })
  mocks.updatePending.mockResolvedValue({ cloud: true, pending: false })
  mocks.checkUpdate.mockResolvedValue(nueva)
})
afterEach(async () => {
  await act(async () => root.unmount())
  expect(mocks.installUpdate).not.toHaveBeenCalled()
  vi.resetAllMocks()
})

it('consulta ambas versiones al abrir sin esperar al sondeo y no dice al día durante la espera', async () => {
  let responder!: (r: typeof nueva) => void
  mocks.checkUpdate.mockReturnValueOnce(new Promise(resolve => { responder = resolve }))
  await abrir()
  expect(document.body.textContent).toContain('Consultando GitHub')
  expect(document.body.textContent).not.toContain('última versión disponible')
  expect(boton('Actualizar ahora')).toBeUndefined()
  await act(async () => responder(nueva))
  expect(boton('Actualizar ahora')).toBeDefined()
  expect(mocks.checkForUpdates).toHaveBeenCalledTimes(1)
  expect(mocks.updatePending).toHaveBeenCalledTimes(1)
})

it('actualiza el aviso del espacio y permite volver a consultar sin cerrar', async () => {
  mocks.checkForUpdates.mockResolvedValue({ cloud: { version: '1.386.2' }, canUpdate: false, commits: [] })
  mocks.checkUpdate.mockResolvedValueOnce(actual)
  await abrir()
  expect(document.body.textContent).toContain('última versión disponible')
  mocks.updatePending.mockResolvedValue({ cloud: true, pending: true, version: '1.386.8' })
  await act(async () => boton('Comprobar de nuevo')!.click())
  expect(mocks.checkUpdate).toHaveBeenCalledTimes(2)
  expect(boton('Actualizar ahora')).toBeDefined()
  expect(document.body.textContent).toContain('1.386.8')
})

it('espera si la app ya salió pero el espacio aún no está listo', async () => {
  mocks.checkForUpdates.mockResolvedValue({ cloud: { version: '1.386.2' }, canUpdate: false, commits: [] })
  await abrir()
  expect(document.body.textContent).toContain('tu espacio todavía no la tiene lista')
  expect(boton('Actualizar ahora')).toBeUndefined()
})

it('un fallo o un tiempo agotado no equivale a estar al día', async () => {
  mocks.checkUpdate.mockResolvedValueOnce(null).mockResolvedValueOnce({ state: 'error', current: '1.386.2' })
  await abrir()
  for (let i = 0; i < 2; i++) {
    expect(document.body.textContent).toContain('No se pudo comprobar')
    expect(document.body.textContent).not.toContain('última versión disponible')
    await act(async () => boton('Comprobar de nuevo')!.click())
  }
  expect(boton('Actualizar ahora')).toBeDefined()
})

it('un error de Cloud permite reintentar sin reutilizar el aviso anterior', async () => {
  useCowork.setState({ updatePending: { cloud: true, pending: true, version: '1.386.5' } })
  mocks.updatePending.mockRejectedValueOnce(new Error('Sin conexión'))
  await abrir()
  expect(document.body.textContent).toContain('Sin conexión')
  expect(boton('Actualizar ahora')).toBeUndefined()
  await act(async () => boton('Comprobar de nuevo')!.click())
  expect(boton('Actualizar ahora')).toBeDefined()
})

it('el espacio tiene lista una versión que la app aún no: no ofrece actualizar hasta que salgan las dos', async () => {
  mocks.checkForUpdates.mockResolvedValue({ cloud: { version: '1.386.2' }, canUpdate: false, commits: [] })
  mocks.updatePending.mockResolvedValue({ cloud: true, pending: true, version: '1.386.8' })
  mocks.checkUpdate.mockResolvedValueOnce(actual)
  await abrir()
  expect(document.body.textContent).toContain('terminando de preparar para este equipo')
  expect(boton('Actualizar ahora')).toBeUndefined()
  await act(async () => boton('Comprobar de nuevo')!.click())
  expect(boton('Actualizar ahora')).toBeDefined()
})
