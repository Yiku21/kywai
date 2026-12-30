import { describe, expect, it, vi } from 'vitest'
import { createLookBoxCache } from './plushLook'

function fakeEl(width = 40): { el: HTMLElement; reads: () => number } {
  let reads = 0
  const el = {
    getBoundingClientRect: () => {
      reads++
      return { left: 10, top: 20, width, height: width }
    }
  } as unknown as HTMLElement
  return { el, reads: () => reads }
}

describe('createLookBoxCache', () => {
  it('lee las posiciones una vez y las reutiliza mientras son recientes', () => {
    const a = fakeEl()
    let t = 0
    const query = vi.fn(() => [a.el])
    const cache = createLookBoxCache(query, () => t)
    expect(cache.get()).toHaveLength(1)
    for (let i = 0; i < 100; i++) {
      t += 4 // un movimiento de ratón cada 4 ms (monitor de 240 Hz)
      if (t < 400) cache.get()
    }
    expect(a.reads()).toBe(1)
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('las vuelve a leer a los 400 ms', () => {
    const a = fakeEl()
    let t = 0
    const cache = createLookBoxCache(() => [a.el], () => t)
    cache.get()
    t = 399
    cache.get()
    expect(a.reads()).toBe(1)
    t = 400
    cache.get()
    expect(a.reads()).toBe(2)
  })

  it('tras un scroll las lee antes (100 ms), pero no en cada fotograma', () => {
    const a = fakeEl()
    let t = 0
    const cache = createLookBoxCache(() => [a.el], () => t)
    cache.get()
    cache.invalidate()
    t = 16
    cache.get()
    expect(a.reads()).toBe(1)
    t = 100
    cache.get()
    expect(a.reads()).toBe(2)
    t = 120 // ya no está sucia: vuelve a los 400 ms
    cache.get()
    expect(a.reads()).toBe(2)
  })

  it('ignora los peluches sin tamaño y guarda las medidas', () => {
    const a = fakeEl(0)
    const b = fakeEl(24)
    const cache = createLookBoxCache(() => [a.el, b.el], () => 0)
    const boxes = cache.get()
    expect(boxes).toHaveLength(1)
    expect(boxes[0]).toMatchObject({ left: 10, top: 20, width: 24, height: 24 })
  })
})
