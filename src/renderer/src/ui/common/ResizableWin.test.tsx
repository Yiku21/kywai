import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MaxButton, clampSize, growFactor, readSaved, titleDoubleClick, useResizableWin } from './ResizableWin'

describe('ventanas que se agrandan: cálculos', () => {
  it('nunca baja del tamaño de siempre ni pasa del hueco disponible', () => {
    const min = { w: 860, h: 640 }
    const avail = { w: 1560, h: 960 }
    expect(clampSize(1000, 700, min, avail)).toEqual({ w: 1000, h: 700 })
    expect(clampSize(500, 300, min, avail)).toEqual({ w: 860, h: 640 })
    expect(clampSize(4000, 3000, min, avail)).toEqual({ w: 1560, h: 960 })
  })

  it('en una pantalla más pequeña que el tamaño de siempre, manda el hueco', () => {
    expect(clampSize(900, 700, { w: 860, h: 640 }, { w: 700, h: 500 })).toEqual({ w: 700, h: 500 })
  })

  it('centrada crece por los dos lados (×2); pegada arriba, solo por abajo (×1)', () => {
    // Ventana de 860 centrada en un hueco de 1560 que empieza en 20.
    expect(growFactor(370, 860, 20, 1560)).toBe(2)
    // Buscar/Historial: arriba del todo en un hueco de 900 de alto.
    expect(growFactor(120, 300, 120, 860)).toBe(1)
  })

  it('lee el tamaño guardado y descarta lo roto', () => {
    localStorage.setItem('kywai.ventana.prueba', JSON.stringify({ w: 1000.4, h: 700 }))
    expect(readSaved('prueba')).toEqual({ w: 1000, h: 700 })
    localStorage.setItem('kywai.ventana.prueba', JSON.stringify({ w: 0, h: 0, max: true }))
    expect(readSaved('prueba')).toEqual({ w: 0, h: 0, max: true })
    localStorage.setItem('kywai.ventana.prueba', JSON.stringify({ w: 0, h: 10 }))
    expect(readSaved('prueba')).toBeNull()
    localStorage.setItem('kywai.ventana.prueba', '{roto')
    expect(readSaved('prueba')).toBeNull()
    localStorage.removeItem('kywai.ventana.prueba')
    expect(readSaved('prueba')).toBeNull()
  })
})

function Ventana() {
  const rz = useResizableWin('prueba')
  return (
    <div className="fondo">
      <div ref={rz.ref} className="ventana" style={rz.style}>
        <header onDoubleClick={titleDoubleClick(rz)}>
          <h2>Título</h2>
          <MaxButton rz={rz} />
          <button type="button">Cerrar</button>
        </header>
      </div>
      {rz.grips}
    </div>
  )
}

describe('ventanas que se agrandan: en la interfaz', () => {
  let root: Root
  let host: HTMLDivElement
  const width = window.innerWidth

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    localStorage.removeItem('kywai.ventana.prueba')
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 })
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
    localStorage.removeItem('kywai.ventana.prueba')
  })

  const maxBtn = (): HTMLButtonElement | null => host.querySelector('button[aria-pressed]')

  it('tiene asas en los cuatro bordes y las cuatro esquinas', async () => {
    await act(async () => root.render(<Ventana />))
    expect(host.querySelectorAll('[data-resize-grips] > div')).toHaveLength(8)
  })

  it('Maximizar se recuerda y Restaurar vuelve al tamaño de siempre', async () => {
    await act(async () => root.render(<Ventana />))
    expect(maxBtn()?.getAttribute('aria-label')).toBe('Maximizar')
    await act(async () => maxBtn()!.click())
    expect(maxBtn()?.getAttribute('aria-label')).toBe('Restaurar tamaño')
    expect(readSaved('prueba')).toEqual({ w: 0, h: 0, max: true })
    expect((host.querySelector('.ventana') as HTMLElement).style.width).not.toBe('')
    await act(async () => maxBtn()!.click())
    expect(readSaved('prueba')).toBeNull()
    expect((host.querySelector('.ventana') as HTMLElement).style.width).toBe('')
  })

  it('doble clic en el título maximiza, pero no en sus botones', async () => {
    await act(async () => root.render(<Ventana />))
    const cerrar = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Cerrar')!
    await act(async () => cerrar.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(readSaved('prueba')).toBeNull()
    await act(async () => host.querySelector('h2')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(readSaved('prueba')?.max).toBe(true)
  })

  it('doble clic en una esquina olvida el tamaño elegido', async () => {
    localStorage.setItem('kywai.ventana.prueba', JSON.stringify({ w: 1200, h: 800 }))
    await act(async () => root.render(<Ventana />))
    const esquina = host.querySelectorAll('[data-resize-grips] > div')[7]
    await act(async () => esquina.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(readSaved('prueba')).toBeNull()
  })

  it('en el móvil no hay asas ni botón: las ventanas ya ocupan toda la pantalla', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    localStorage.setItem('kywai.ventana.prueba', JSON.stringify({ w: 1200, h: 800 }))
    await act(async () => root.render(<Ventana />))
    expect(host.querySelector('[data-resize-grips]')).toBeNull()
    expect(maxBtn()).toBeNull()
    expect((host.querySelector('.ventana') as HTMLElement).style.width).toBe('')
  })
})
