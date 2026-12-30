import { afterEach, describe, expect, it, vi } from 'vitest'
import { growFromClick, handleIconSwaps, noteClick, onImageLoad, onWheelAnywhere } from './detallesGlobales'

const svg = (name: string): SVGElement => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  el.setAttribute('class', `lucide lucide-${name}`)
  return el
}

/** Cambia el icono de `parent` y devuelve lo que vería el MutationObserver. */
function swap(parent: Element, next: SVGElement): MutationRecord[] {
  const old = parent.querySelector('svg')!
  parent.replaceChild(next, old)
  return [{ type: 'childList', target: parent, addedNodes: [next] as unknown as NodeList, removedNodes: [old] as unknown as NodeList } as unknown as MutationRecord]
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('detalles en toda la interfaz', () => {
  it('copiar → ✓ dentro de un botón: el botón late', () => {
    const btn = document.createElement('button')
    btn.appendChild(svg('copy'))
    document.body.appendChild(btn)
    handleIconSwaps(swap(btn, svg('check')))
    expect(btn.hasAttribute('data-pulse-ok')).toBe(true)
  })

  it('un ✓ de «elegido» (opción de menú) no late', () => {
    const btn = document.createElement('button')
    btn.setAttribute('role', 'menuitemradio')
    btn.appendChild(svg('circle'))
    document.body.appendChild(btn)
    handleIconSwaps(swap(btn, svg('check')))
    expect(btn.hasAttribute('data-pulse-ok')).toBe(false)
  })

  it('fuera de un botón no se toca nada', () => {
    const div = document.createElement('div')
    div.appendChild(svg('copy'))
    document.body.appendChild(div)
    handleIconSwaps(swap(div, svg('check')))
    expect(div.hasAttribute('data-pulse-ok')).toBe(false)
  })

  it('una imagen grande se descubre solo la primera vez que se ve', () => {
    const make = (): HTMLImageElement => {
      const img = document.createElement('img')
      img.src = 'https://example.test/foto.png'
      Object.defineProperty(img, 'clientWidth', { value: 300 })
      Object.defineProperty(img, 'clientHeight', { value: 200 })
      return img
    }
    const a = make()
    onImageLoad(a)
    expect(a.dataset.revealed).toBe('')
    const b = make()
    onImageLoad(b)
    expect(b.dataset.revealed).toBeUndefined()
  })

  it('los iconos y avatares pequeños no se animan', () => {
    const img = document.createElement('img')
    img.src = 'https://example.test/avatar.png'
    Object.defineProperty(img, 'clientWidth', { value: 32 })
    Object.defineProperty(img, 'clientHeight', { value: 32 })
    onImageLoad(img)
    expect(img.dataset.revealed).toBeUndefined()
  })

  it('una ventana abierta con un clic crece desde ese punto', () => {
    const d = document.createElement('div')
    d.getBoundingClientRect = () => ({ left: 100, top: 50, width: 400, height: 300, right: 500, bottom: 350, x: 100, y: 50, toJSON: () => ({}) }) as DOMRect
    growFromClick(d, 1000) // sin clic antes: aparece como siempre
    expect(d.dataset.fromClick).toBeUndefined()
    noteClick(150, 80, 1000)
    growFromClick(d, 1200)
    expect(d.dataset.fromClick).toBe('')
    expect(d.style.transformOrigin).toBe('50px 30px')
    const late = document.createElement('div')
    late.getBoundingClientRect = d.getBoundingClientRect
    growFromClick(late, 5000) // el clic fue hace mucho
    expect(late.dataset.fromClick).toBeUndefined()
  })

  it('una lista en su borde se estira con la rueda; un editor no', () => {
    vi.useFakeTimers()
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const list = document.createElement('div')
    scroller.appendChild(list)
    document.body.appendChild(scroller)
    Object.defineProperty(scroller, 'clientHeight', { value: 400 })
    Object.defineProperty(scroller, 'scrollHeight', { value: 1200 })
    const ev = new WheelEvent('wheel', { deltaY: -50, bubbles: true })
    list.addEventListener('wheel', (e) => onWheelAnywhere(e), { once: true })
    list.dispatchEvent(ev)
    expect(list.style.transform).toMatch(/^translateY\(\d/)
    vi.advanceTimersByTime(200)
    expect(list.style.transform).toBe('')

    const ta = document.createElement('textarea')
    list.appendChild(ta)
    ta.addEventListener('wheel', (e) => onWheelAnywhere(e), { once: true })
    ta.dispatchEvent(new WheelEvent('wheel', { deltaY: -50, bubbles: true }))
    expect(list.style.transform).toBe('')
  })
})
