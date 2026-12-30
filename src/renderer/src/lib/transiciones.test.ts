import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cardLike, foldClose, growOpen, handleMutations, onScrollAnywhere, playReflow, selectedLook, snapshotReflow, sweep } from './transiciones'

type Anim = { keyframes: Keyframe[]; options: KeyframeAnimationOptions }
let anims: Anim[] = []

/** jsdom no anima ni mide: aquí cada animate() se apunta y cada pieza dice dónde está. */
function fakeAnimate(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
  anims.push({ keyframes, options })
  return {
    finished: new Promise(() => undefined),
    cancel: () => undefined
  } as unknown as Animation
}

function at(el: Element, left: number, top: number, width = 100, height = 30): void {
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({})
    }) as DOMRect
}

beforeEach(() => {
  anims = []
  Object.defineProperty(Element.prototype, 'animate', {
    value: fakeAnimate,
    configurable: true,
    writable: true
  })
  Object.defineProperty(Element.prototype, 'getAnimations', {
    value: () => [],
    configurable: true,
    writable: true
  })
})

afterEach(() => {
  document.body.innerHTML = ''
  delete document.documentElement.dataset.calm
  vi.restoreAllMocks()
})

describe('subrayado que se desliza', () => {
  it('solo viaja lo que distingue a la pestaña elegida', () => {
    const on = {
      backgroundColor: 'rgb(10, 20, 30)',
      backgroundImage: 'none',
      boxShadow: 'none',
      borderRadius: '8px'
    } as CSSStyleDeclaration
    const off = {
      backgroundColor: 'rgba(0, 0, 0, 0)',
      backgroundImage: 'none',
      boxShadow: 'none'
    } as CSSStyleDeclaration
    expect(selectedLook(on, off)).toMatchObject({
      backgroundColor: 'rgb(10, 20, 30)',
      borderRadius: '8px'
    })
    // Si la elegida solo cambia el color de la letra, no hay nada que mover.
    expect(selectedLook(off, off)).toBeNull()
  })

  it('la marca sale de la pestaña vieja y llega a la nueva', () => {
    const list = document.createElement('div')
    list.setAttribute('role', 'tablist')
    const a = document.createElement('button')
    const b = document.createElement('button')
    list.append(a, b)
    document.body.appendChild(list)
    b.style.backgroundColor = 'rgb(10, 20, 30)'
    at(list, 0, 0, 300, 30)
    at(a, 0, 0)
    at(b, 120, 0)
    const ghost = sweep(list, a, b)
    expect(ghost?.parentElement).toBe(list)
    expect(b.hasAttribute('data-sweeping')).toBe(true)
    expect(anims[0].keyframes[0]).toMatchObject({
      left: '0px',
      width: '100px'
    })
    expect(anims[0].keyframes[1]).toMatchObject({ left: '120px' })
  })

  it('en modo tranquilo no se mueve', () => {
    document.documentElement.dataset.calm = ''
    const list = document.createElement('div')
    const a = document.createElement('button')
    const b = document.createElement('button')
    list.append(a, b)
    document.body.appendChild(list)
    expect(sweep(list, a, b)).toBeNull()
  })
})

describe('reordenar al filtrar', () => {
  it('cada tarjeta se desliza desde donde estaba y la nueva aparece', () => {
    const grid = document.createElement('ul')
    grid.dataset.reflow = ''
    const x = document.createElement('li')
    const y = document.createElement('li')
    grid.append(x, y)
    document.body.appendChild(grid)
    at(x, 0, 0)
    at(y, 110, 0)
    snapshotReflow(1000)
    // Se filtra: x desaparece, y pasa a la primera casilla y llega z.
    x.remove()
    const z = document.createElement('li')
    grid.appendChild(z)
    at(y, 0, 0)
    at(z, 110, 0)
    expect(playReflow(grid, [x], 1100)).toBe(1)
    expect(anims.some((a) => a.keyframes[0].translate === '110px 0px')).toBe(true)
    expect(z.dataset.shown).toBe('')
    // La que sobra deja una copia que se desvanece.
    expect(document.body.querySelectorAll('li[inert]')).toHaveLength(1)
  })

  it('una foto vieja (no la tomó este cambio) no se usa', () => {
    const grid = document.createElement('ul')
    grid.dataset.reflow = ''
    grid.appendChild(document.createElement('li'))
    document.body.appendChild(grid)
    snapshotReflow(0)
    expect(playReflow(grid, [], 5000)).toBe(0)
  })
})

describe('insignia que salta', () => {
  it('late cuando cambia su número', () => {
    const b = document.createElement('span')
    b.dataset.badge = ''
    const text = document.createTextNode('3')
    b.appendChild(text)
    document.body.appendChild(b)
    text.nodeValue = '4'
    handleMutations([
      {
        type: 'characterData',
        target: text,
        oldValue: '3'
      } as unknown as MutationRecord
    ])
    expect(anims[0].keyframes[0]).toMatchObject({ scale: '1.3' })
  })

  it('entra con rebote cuando aparece sola', () => {
    const btn = document.createElement('button')
    const b = document.createElement('span')
    b.dataset.badge = ''
    btn.appendChild(b)
    document.body.appendChild(btn)
    handleMutations([
      {
        type: 'childList',
        target: btn,
        addedNodes: [b],
        removedNodes: []
      } as unknown as MutationRecord
    ])
    expect(anims[0].keyframes[0]).toMatchObject({ scale: '0.3', opacity: 0 })
  })
})

describe('borde con luz', () => {
  const style = (o: Partial<CSSStyleDeclaration>): CSSStyleDeclaration =>
    ({
      borderTopLeftRadius: '12px',
      borderTopWidth: '1px',
      borderTopColor: 'rgb(200, 200, 200)',
      ...o
    }) as CSSStyleDeclaration
  const rect = (width: number, height: number): DOMRect => ({ width, height }) as DOMRect
  it('solo en tarjetas: con borde, esquinas redondas y de buen tamaño', () => {
    const el = document.createElement('button')
    expect(cardLike(el, rect(240, 90), style({}))).toBe(true)
    expect(cardLike(el, rect(40, 30), style({}))).toBe(false) // un botón pequeño
    expect(cardLike(el, rect(900, 600), style({}))).toBe(false) // un panel entero
    expect(cardLike(el, rect(240, 90), style({ borderTopWidth: '0px' }))).toBe(false)
  })
})

describe('cabecera que se encoge', () => {
  it('se compacta al bajar y vuelve arriba del todo', () => {
    const dlg = document.createElement('div')
    const head = document.createElement('header')
    head.dataset.shrink = ''
    dlg.appendChild(head)
    document.body.appendChild(dlg)
    dlg.scrollTop = 40
    Object.defineProperty(dlg, 'scrollTop', {
      value: 40,
      configurable: true,
      writable: true
    })
    onScrollAnywhere({ target: dlg } as unknown as Event)
    expect(dlg.dataset.scrolled).toBe('')
    dlg.scrollTop = 10
    onScrollAnywhere({ target: dlg } as unknown as Event)
    expect(dlg.dataset.scrolled).toBe('') // aún no está arriba del todo: no parpadea
    dlg.scrollTop = 0
    onScrollAnywhere({ target: dlg } as unknown as Event)
    expect(dlg.dataset.scrolled).toBeUndefined()
  })
})

describe('acordeón que se desliza', () => {
  it('lo desplegado crece desde 0', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    at(el, 0, 0, 200, 120)
    expect(growOpen(el)).toBe(true)
    expect(anims[0].keyframes).toEqual([
      { height: '0px', opacity: 0 },
      { height: '120px', opacity: 1 }
    ])
  })

  it('lo plegado deja una copia en su sitio que mengua', () => {
    const box = document.createElement('div')
    const after = document.createElement('p')
    box.appendChild(after)
    document.body.appendChild(box)
    const gone = document.createElement('div')
    gone.id = 'detalle'
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      height: 80,
      width: 200
    } as DOMRect)
    const ghost = foldClose(gone, box, after)
    expect(ghost?.nextSibling).toBe(after)
    expect(ghost?.id).toBe('')
    expect(ghost?.hasAttribute('inert')).toBe(true)
  })

  it('al pulsar un botón con aria-expanded, lo que aparece a su lado crece', () => {
    const wrap = document.createElement('div')
    const btn = document.createElement('button')
    wrap.appendChild(btn)
    document.body.appendChild(wrap)
    btn.setAttribute('aria-expanded', 'true')
    const body = document.createElement('div')
    wrap.appendChild(body)
    at(body, 0, 30, 200, 90)
    handleMutations([
      {
        type: 'attributes',
        target: btn,
        attributeName: 'aria-expanded',
        oldValue: 'false'
      },
      {
        type: 'childList',
        target: wrap,
        addedNodes: [body],
        removedNodes: [],
        nextSibling: null
      }
    ] as unknown as MutationRecord[])
    expect(anims.some((a) => a.keyframes[1]?.height === '90px')).toBe(true)
  })

  it('los menús (aria-haspopup) no cuentan como acordeón', () => {
    const wrap = document.createElement('div')
    const btn = document.createElement('button')
    btn.setAttribute('aria-haspopup', 'menu')
    btn.setAttribute('aria-expanded', 'true')
    const menu = document.createElement('div')
    wrap.append(btn, menu)
    document.body.appendChild(wrap)
    at(menu, 0, 30, 200, 90)
    handleMutations([
      {
        type: 'attributes',
        target: btn,
        attributeName: 'aria-expanded',
        oldValue: 'false'
      },
      {
        type: 'childList',
        target: wrap,
        addedNodes: [menu],
        removedNodes: [],
        nextSibling: null
      }
    ] as unknown as MutationRecord[])
    expect(anims).toHaveLength(0)
  })
})
