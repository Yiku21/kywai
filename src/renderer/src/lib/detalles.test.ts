import { afterEach, describe, expect, it, vi } from 'vitest'
import { attachRubberBand, morph, pulseOk, revealImage, rubber } from './detalles'

describe('detalles finos de la interfaz', () => {
  afterEach(() => vi.useRealTimers())

  it('estirar pasado el borde: cada vez menos y nunca más de lo que da de sí', () => {
    expect(rubber(0, 500)).toBe(0)
    expect(rubber(-20, 500)).toBe(0)
    const a = rubber(50, 500)
    const b = rubber(100, 500)
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(b - a).toBeLessThan(a) // los segundos 50 px estiran menos que los primeros
    expect(rubber(100000, 500)).toBeLessThan(500)
  })

  it('el pulso de «hecho» se pone y se quita solo', () => {
    vi.useFakeTimers()
    const btn = document.createElement('button')
    pulseOk(btn)
    expect(btn.hasAttribute('data-pulse-ok')).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(btn.hasAttribute('data-pulse-ok')).toBe(false)
    pulseOk(null) // sin botón no pasa nada
  })

  it('sin transiciones de vista, ampliar solo cambia el estado', () => {
    const update = vi.fn()
    morph(document.createElement('div'), 'x', update)
    expect(update).toHaveBeenCalledOnce()
  })

  it('con transiciones de vista, el nombre pasa de lo pequeño a lo grande', () => {
    const doc = document as unknown as { startViewTransition?: (fn: () => void) => { finished: Promise<void> } }
    const small = document.createElement('div')
    let during = ''
    doc.startViewTransition = (fn) => {
      during = small.style.getPropertyValue('view-transition-name')
      fn()
      return { finished: Promise.resolve() }
    }
    const update = vi.fn()
    morph(small, 'kw-prueba', update)
    expect(during).toBe('kw-prueba')
    expect(small.style.getPropertyValue('view-transition-name')).toBe('')
    expect(update).toHaveBeenCalledOnce()
    delete doc.startViewTransition
  })

  it('la lista se estira al tirar más allá de arriba y vuelve sola', () => {
    vi.useFakeTimers()
    const scroller = document.createElement('div')
    const list = document.createElement('div')
    scroller.appendChild(list)
    Object.defineProperty(scroller, 'clientHeight', { value: 400 })
    Object.defineProperty(scroller, 'scrollHeight', { value: 1200 })
    const off = attachRubberBand(scroller, list)
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }))
    expect(list.style.transform).toMatch(/^translateY\(\d/)
    vi.advanceTimersByTime(200)
    expect(list.style.transform).toBe('')
    // A mitad de la lista no se estira: desplaza normal.
    scroller.scrollTop = 300
    scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }))
    expect(list.style.transform).toBe('')
    off()
  })

  it('una imagen ya cargada no se anima; una nueva se descubre al cargar', () => {
    const cached = document.createElement('img')
    Object.defineProperty(cached, 'complete', { value: true })
    revealImage(cached)
    expect(cached.dataset.revealed).toBe('ya')
    const fresh = document.createElement('img')
    Object.defineProperty(fresh, 'complete', { value: false })
    revealImage(fresh)
    expect(fresh.dataset.revealed).toBeUndefined()
    fresh.dispatchEvent(new Event('load'))
    expect(fresh.dataset.revealed).toBe('')
  })
})
