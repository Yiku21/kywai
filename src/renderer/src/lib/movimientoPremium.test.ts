import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crossfade, flyTitle, handleMutations, magnifyItems, magnifyScale, MAG_MAX, panelFor, snapshotShared } from './movimientoPremium'

type Anim = { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }
let anims: Anim[] = []

function fakeAnimate(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
  anims.push({ el: this, keyframes, options })
  return { finished: new Promise(() => undefined), cancel: () => undefined } as unknown as Animation
}

function at(el: Element, left: number, top: number, width = 100, height = 30): void {
  el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
}

beforeEach(() => {
  anims = []
  Object.defineProperty(Element.prototype, 'animate', { value: fakeAnimate, configurable: true, writable: true })
})

afterEach(() => {
  document.body.innerHTML = ''
  delete document.documentElement.dataset.calm
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('fundido cruzado', () => {
  it('encuentra el panel por aria-controls o al lado de la fila de pestañas', () => {
    document.body.innerHTML = `
      <div><div role="tablist"><button role="tab" id="a">A</button><button role="tab" id="b" aria-controls="pb">B</button></div>
      <section role="tabpanel" id="pa"></section><section id="pb"></section></div>`
    expect(panelFor(document.getElementById('a')!)?.id).toBe('pa')
    expect(panelFor(document.getElementById('b')!)?.id).toBe('pb')
  })

  it('lo viejo se desvanece encima mientras lo nuevo aparece', () => {
    const panel = document.createElement('section')
    document.body.appendChild(panel)
    const old = document.createElement('p')
    old.id = 'x'
    old.textContent = 'viejo'
    const nuevo = document.createElement('p')
    panel.appendChild(nuevo)
    const ghost = crossfade(panel, [old], [nuevo])
    expect(ghost?.parentElement).toBe(panel)
    expect(ghost?.getAttribute('aria-hidden')).toBe('true')
    expect(ghost?.querySelector('#x')).toBeNull() // la copia no repite ids
    expect(ghost?.textContent).toBe('viejo')
    const fades = anims.map((a) => [a.el, a.keyframes[0].opacity, a.keyframes[1].opacity])
    expect(fades).toContainEqual([nuevo, 0, 1])
    expect(fades).toContainEqual([ghost, 1, 0])
  })

  it('con «Reducir movimiento» no hace nada', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const panel = document.createElement('section')
    document.body.appendChild(panel)
    expect(crossfade(panel, [document.createElement('p')], [panel.appendChild(document.createElement('p'))])).toBeNull()
    expect(anims).toHaveLength(0)
  })

  it('al encender otra pestaña, funde el contenido de su panel', () => {
    document.body.innerHTML = `<div><div role="tablist"><button role="tab" aria-selected="true">A</button><button role="tab" aria-selected="false">B</button></div><section role="tabpanel"><p>A</p></section></div>`
    const [ta, tb] = document.querySelectorAll('button')
    const panel = document.querySelector('section')!
    const old = panel.firstElementChild!
    old.remove()
    const nuevo = document.createElement('p')
    panel.appendChild(nuevo)
    ta.setAttribute('aria-selected', 'false')
    tb.setAttribute('aria-selected', 'true')
    handleMutations([
      { type: 'attributes', target: ta, attributeName: 'aria-selected', oldValue: 'true' },
      { type: 'attributes', target: tb, attributeName: 'aria-selected', oldValue: 'false' },
      { type: 'childList', target: panel, removedNodes: [old], addedNodes: [nuevo] }
    ] as unknown as MutationRecord[])
    expect(panel.querySelector('[data-xfade-ghost]')?.textContent).toBe('A')
  })
})

describe('elemento compartido', () => {
  it('el título viaja de la tarjeta pulsada a la cabecera del detalle', () => {
    document.body.innerHTML = `<main><ul><li><button><span>Ruta Costera</span><small>12 km de costa</small></button></li></ul></main>`
    const span = document.querySelector('span')!
    at(span, 20, 200, 120, 16)
    snapshotShared(span)
    // La lista se sustituye por el detalle.
    const main = document.querySelector('main')!
    const ul = main.querySelector('ul')!
    ul.remove()
    const h = document.createElement('h2')
    h.textContent = 'Ruta  costera'
    main.appendChild(h)
    at(h, 40, 20, 200, 28)
    handleMutations([{ type: 'childList', target: main, removedNodes: [ul], addedNodes: [h] }] as unknown as MutationRecord[])
    const fly = anims.find((a) => a.el === h)
    expect(fly?.keyframes[0].transform).toMatch(/^translate\(-20px, 180px\) scale\(/)
    expect(fly?.keyframes[1].transform).toBe('none')
  })

  it('si la lista sigue a la vista, no vuela nada', () => {
    document.body.innerHTML = `<aside><button><span>Proyecto</span></button></aside><header></header>`
    const span = document.querySelector('span')!
    at(span, 0, 0, 80, 16)
    snapshotShared(span)
    const h = document.createElement('h1')
    h.textContent = 'Proyecto'
    document.querySelector('header')!.appendChild(h)
    at(h, 300, 0, 120, 24)
    handleMutations([{ type: 'childList', target: h.parentElement, removedNodes: [], addedNodes: [h] }] as unknown as MutationRecord[])
    expect(anims).toHaveLength(0)
  })

  it('no se mueve si ya está en su sitio', () => {
    const h = document.createElement('h2')
    document.body.appendChild(h)
    at(h, 10, 10, 100, 20)
    h.style.fontSize = '16px'
    const r = h.getBoundingClientRect()
    expect(flyTitle(h, { text: 'x', rect: r, font: 16, el: document.createElement('span') })).toBeNull()
  })
})

describe('ampliación tipo dock', () => {
  it('el icono bajo el ratón crece más y los vecinos menos', () => {
    const debajo = magnifyScale(0, 32)
    const vecino = magnifyScale(36, 32)
    const lejos = magnifyScale(200, 32)
    expect(debajo).toBeCloseTo(1 + MAG_MAX)
    expect(vecino).toBeLessThan(debajo)
    expect(vecino).toBeGreaterThan(1.05)
    expect(lejos).toBeLessThan(1.001)
  })

  it('solo cuenta los botones de icono (cuadrados) y hacen falta al menos 4', () => {
    const bar = document.createElement('div')
    bar.setAttribute('role', 'toolbar')
    for (let i = 0; i < 5; i++) {
      const b = document.createElement('button')
      at(b, i * 36, 0, 32, 32)
      bar.appendChild(b)
    }
    const texto = document.createElement('button')
    at(texto, 200, 0, 120, 32)
    bar.appendChild(texto)
    document.body.appendChild(bar)
    expect(magnifyItems(bar)).toHaveLength(5)
    for (const b of [...bar.children].slice(0, 2)) b.remove()
    expect(magnifyItems(bar)).toHaveLength(0)
  })
})
