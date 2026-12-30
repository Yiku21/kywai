import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const reportViewApi = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/lib/api', () => ({ api: { reportView: reportViewApi } }))

import { setSpaceMode, spaceMode, useSpaceMode } from '@/lib/spaceMode'
import { __resetViewHealthForChecks, useViewNotice } from '@/lib/viewHealth'
import { AppGuard, ViewGuard, ViewNotice } from './ViewGuard'

let root: Root, host: HTMLDivElement
let quiet: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  // React escribe en la consola cada error que recoge un guardián: aquí son los que provoca la propia prueba.
  quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  reportViewApi.mockClear()
  __resetViewHealthForChecks()
  localStorage.clear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  quiet.mockRestore()
  setSpaceMode('3d')
  localStorage.clear()
})

function Boom({ why }: { why: string }): never {
  throw new Error(why)
}

/** La parte de App.tsx que elige vista: 3D o 2D, cada una con su guardián, y el aviso. */
function Space({ broken3d, broken2d }: { broken3d?: boolean; broken2d?: boolean }) {
  const flat = useSpaceMode() === '2d'
  return (
    <>
      <p>chat</p>
      {flat ? (
        <ViewGuard view="2d">{broken2d ? <Boom why="no se pudo leer 'mi archivo.png'" /> : <div data-scene="flujo" />}</ViewGuard>
      ) : (
        <ViewGuard view="3d">{broken3d ? <Boom why="THREE.WebGLRenderer: Error creating WebGL context." /> : <canvas />}</ViewGuard>
      )}
      <ViewNotice />
    </>
  )
}

const button = (text: string): HTMLButtonElement | undefined => [...host.querySelectorAll('button')].find((b) => b.textContent === text)

describe('red de seguridad de las vistas', () => {
  it('si el 3D falla al abrir, kywai enseña el 2D con un aviso y el resto de la ventana sigue en pie', async () => {
    setSpaceMode('3d')
    await act(async () => root.render(<Space broken3d />))
    expect(host.textContent).toContain('chat')
    expect(host.querySelector('[data-scene]')).not.toBeNull()
    expect(host.querySelector('canvas')).toBeNull()
    expect(host.querySelector('[data-view-notice="fallo-3d"]')?.textContent).toContain('El espacio 3D ha fallado y lo ves en 2D')
    // Lo elegido sigue siendo el 3D: la próxima vez se vuelve a intentar.
    expect(localStorage.getItem('aicowork.espacio.modo')).toBe('3d')
    expect(reportViewApi).toHaveBeenCalledWith('3d', false, 'no se pudo crear el lienzo 3D (WebGL)')
  })

  it('«Probar el 3D otra vez» lo vuelve a intentar; si ya abre, se queda en 3D', async () => {
    setSpaceMode('3d')
    await act(async () => root.render(<Space broken3d />))
    await act(async () => root.render(<Space />))
    await act(async () => button('Probar el 3D otra vez')!.click())
    expect(spaceMode()).toBe('3d')
    expect(host.querySelector('canvas')).not.toBeNull()
    expect(host.querySelector('[data-view-notice]')).toBeNull()
  })

  it('«Quedarme en 2D» deja elegido el 2D y quita el aviso', async () => {
    setSpaceMode('3d')
    await act(async () => root.render(<Space broken3d />))
    await act(async () => button('Quedarme en 2D')!.click())
    expect(localStorage.getItem('aicowork.espacio.modo')).toBe('2d')
    expect(useViewNotice.getState().notice).toBeNull()
    expect(host.querySelector('[data-view-notice]')).toBeNull()
    expect(host.querySelector('[data-scene]')).not.toBeNull()
  })

  it('si el 2D falla, sale su aviso con «Reintentar» y queda apuntado sin nombres de archivo', async () => {
    setSpaceMode('2d')
    await act(async () => root.render(<Space broken2d />))
    expect(host.textContent).toContain('chat')
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('El espacio 2D no se pudo dibujar')
    expect(reportViewApi).toHaveBeenCalledWith('2d', false, 'no se pudo leer «…»')
    await act(async () => root.render(<Space />))
    await act(async () => button('Reintentar')!.click())
    expect(host.querySelector('[data-scene]')).not.toBeNull()
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })
})

describe('red de seguridad de la ventana', () => {
  it('un fallo al dibujar no deja la ventana en blanco: sale un aviso con «Volver a abrir»', async () => {
    await act(async () =>
      root.render(
        <AppGuard>
          <Boom why="algo se rompió" />
        </AppGuard>
      )
    )
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('kywai tuvo un problema al dibujar esta ventana')
    expect(button('Volver a abrir')).toBeTruthy()
    expect(reportViewApi).toHaveBeenCalledWith('app', false, 'algo se rompió')
  })

  it('sin fallos no se nota', async () => {
    await act(async () =>
      root.render(
        <AppGuard>
          <p>todo bien</p>
        </AppGuard>
      )
    )
    expect(host.textContent).toBe('todo bien')
  })
})
