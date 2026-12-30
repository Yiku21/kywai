import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PreviewResizer } from './PreviewResizer'

// jsdom no maqueta: el panel mide 400 y el sitio de chat + panel (la rejilla menos margen y hueco) 1000.
function monta(onResize: (w: number | null, done: boolean) => void, width: number | null = null) {
  const box = document.createElement('div')
  box.style.cssText = 'padding:0 14px;column-gap:14px'
  Object.defineProperty(box, 'clientWidth', { value: 1042 })
  document.body.append(box)
  const root = createRoot(box)
  act(() => root.render(<PreviewResizer width={width} onResize={onResize} />))
  // En la app el panel es el hermano de después del divisor.
  const panel = document.createElement('aside')
  panel.getBoundingClientRect = () => ({ width: 400 }) as DOMRect
  box.append(panel)
  return { box, root, handle: box.firstElementChild as HTMLElement }
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('divisor de la vista previa', () => {
  let m: ReturnType<typeof monta> | null = null
  afterEach(() => {
    act(() => m?.root.unmount())
    m?.box.remove()
    m = null
  })
  beforeEach(() => {
    // jsdom no trae capturas de puntero.
    HTMLElement.prototype.setPointerCapture ??= () => {}
    HTMLElement.prototype.releasePointerCapture ??= () => {}
    HTMLElement.prototype.hasPointerCapture ??= () => false
  })

  it('con el teclado: izquierda agranda, derecha reduce, Inicio vuelve al automático', () => {
    const onResize = vi.fn()
    m = monta(onResize)
    const key = (k: string) => act(() => void m!.handle.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
    key('ArrowLeft')
    expect(onResize).toHaveBeenLastCalledWith(424, true)
    key('ArrowRight')
    expect(onResize).toHaveBeenLastCalledWith(376, true)
    key('Home')
    expect(onResize).toHaveBeenLastCalledWith(null, true)
  })

  it('al arrastrar hacia la izquierda el panel crece, sin pasar de los límites, y al soltar se guarda', () => {
    const onResize = vi.fn()
    m = monta(onResize)
    const ev = (type: string, x: number) =>
      act(() => void m!.handle.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, button: 0, bubbles: true, cancelable: true }), { pointerId: 1 })))
    ev('pointerdown', 500)
    ev('pointermove', 400)
    expect(onResize).toHaveBeenLastCalledWith(500, false)
    ev('pointermove', -2000)
    expect(onResize).toHaveBeenLastCalledWith(700, false)
    ev('pointermove', 5000)
    expect(onResize).toHaveBeenLastCalledWith(320, false)
    ev('pointerup', 300)
    expect(onResize).toHaveBeenLastCalledWith(600, true)
  })
})
