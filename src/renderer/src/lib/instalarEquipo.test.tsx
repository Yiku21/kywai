import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ClientUpdateState } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { UpdateDialog } from '@/ui/header/UpdateDialog'
import { UpdateToast } from '@/ui/quota/UpdateToast'
import { estadoDesdeVentana } from './appVentana'
import { INSTALANDO_PARADA_MS, PARADA_MS, dejarDeMirarInstalacion, empezando, siguienteInstalacion } from './instalarEquipo'

const mocks = vi.hoisted(() => ({ checkForUpdates: vi.fn(), updatePending: vi.fn(), applyUpdate: vi.fn(), checkUpdate: vi.fn(), installUpdate: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { checkForUpdates: mocks.checkForUpdates, updatePending: mocks.updatePending, applyUpdate: mocks.applyUpdate },
  deviceUpdater: () => ({ ventana: true, checkUpdate: mocks.checkUpdate, installUpdate: mocks.installUpdate })
}))

const TOTAL = 116_000_000
const ventana = (estado: string, recibido = 0, error: string | null = null): ClientUpdateState =>
  estadoDesdeVentana({ actual: '2.460.2', configurado: true, descarga: { version: '2.460.4', estado, recibido, total: TOTAL, error } })
const nueva = ventana('disponible')

let root: Root
const pintar = (dialogo: boolean) =>
  act(async () =>
    root.render(
      <>
        {dialogo && <UpdateDialog onClose={() => undefined} />}
        <UpdateToast />
      </>
    )
  )
const boton = (texto: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === texto)
const pasar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const barra = () => document.querySelector('[role="progressbar"]')

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  localStorage.clear()
  vi.useFakeTimers()
  const caja = document.createElement('div')
  document.body.appendChild(caja)
  root = createRoot(caja)
  useCowork.setState({
    updatePending: { cloud: true, pending: false },
    deviceInfo: { state: 'available', current: '1.460.2', latest: '1.460.4', manual: false },
    deviceUpdate: '1.460.4',
    cloudVersion: '1.460.4',
    equipoInstalando: null
  })
  mocks.checkForUpdates.mockResolvedValue({ cloud: { version: '1.460.4' }, canUpdate: false, commits: [] })
  mocks.updatePending.mockResolvedValue({ cloud: true, pending: false })
  mocks.checkUpdate.mockResolvedValue(nueva)
  mocks.installUpdate.mockResolvedValue(undefined)
})
afterEach(async () => {
  dejarDeMirarInstalacion()
  await act(async () => root.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.resetAllMocks()
})

it('una descarga lenta que avanza no se da por parada; una quieta sí, y se recupera si vuelve a avanzar', () => {
  let e = siguienteInstalacion(empezando('1.460.4', 0), ventana('descargando', 1000), 1000)
  e = siguienteInstalacion(e, ventana('descargando', 1001), PARADA_MS)
  expect(e.fallo).toBeNull()
  e = siguienteInstalacion(e, ventana('descargando', 1001), 2 * PARADA_MS)
  expect(e.fallo).toBe('parada')
  expect(siguienteInstalacion(e, null, 3 * PARADA_MS).fallo).toBe('parada')
  expect(siguienteInstalacion(e, ventana('descargando', 5000), 3 * PARADA_MS).fallo).toBeNull()
})

it('con todo bajado dice que instala, espera lo que tarda la copia y, si no acaba, lo dice', () => {
  const e = siguienteInstalacion(empezando('1.460.4', 0), ventana('descargando', TOTAL), 1000)
  expect(e.descarga.state).toBe('installing')
  expect(siguienteInstalacion(e, ventana('lista', TOTAL), INSTALANDO_PARADA_MS).fallo).toBeNull()
  expect(siguienteInstalacion(e, ventana('descargando', TOTAL), 1000 + INSTALANDO_PARADA_MS).fallo).toBe('parada')
})

it('«Actualizar ahora» enseña la barra, sin el aviso de la esquina a la vez, y sigue en él al cerrar el diálogo', async () => {
  await pintar(true)
  expect([...document.querySelectorAll('button')].filter((b) => b.textContent === 'Actualizar ahora')).toHaveLength(1)
  expect(boton('Luego')).toBeUndefined()
  await act(async () => boton('Actualizar ahora')!.click())
  expect(barra()).not.toBeNull()
  expect(document.body.textContent).toContain('Empezando la descarga')
  expect(boton('Actualizar ahora')).toBeUndefined()
  mocks.checkUpdate.mockResolvedValue(ventana('descargando', TOTAL / 2))
  await pasar(2100)
  expect(barra()!.getAttribute('aria-valuenow')).toBe('50')
  // Una app anterior no dice que está guardando la versión de ahora: nunca aconsejar cerrarla en ese rato.
  await pasar(3 * 60_000)
  expect(document.body.textContent).toContain('Puede estar unos minutos sin moverse. No cierres kywai')
  expect(document.body.textContent).not.toContain('La descarga se ha parado')
  await pintar(false)
  expect(document.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
  mocks.checkUpdate.mockResolvedValue(ventana('descargando', TOTAL))
  await pasar(2100)
  expect(document.body.textContent).toContain('Puede tardar unos minutos: no cierres kywai')
  expect(mocks.installUpdate).toHaveBeenCalledTimes(1)
  await pasar(INSTALANDO_PARADA_MS + 2100)
  expect(document.body.textContent).toContain('La instalación no avanza')
  expect(barra()).toBeNull()
})

it('si la descarga falla lo dice y el botón del aviso vuelve a pedirla a la app, no al espacio', async () => {
  await pintar(false)
  await act(async () => boton('Actualizar ahora')!.click())
  mocks.checkUpdate.mockResolvedValue(ventana('error', 12_500_000, 'operation timed out'))
  await pasar(2100)
  expect(document.body.textContent).toContain('No se pudo descargar la versión 1.460.4')
  await act(async () => boton('Actualizar ahora')!.click())
  expect(mocks.installUpdate).toHaveBeenCalledTimes(2)
  expect(mocks.applyUpdate).not.toHaveBeenCalled()
  expect(barra()).not.toBeNull()
})
