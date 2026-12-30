import { describe, expect, it } from 'vitest'
import { cajaMinimapa } from './PizarraMinimapa'
import type { PizarraItem } from '@shared/pizarraItems'

const nota = (x: number, y: number): PizarraItem => ({ id: `n${x}`, kind: 'stickyNote', x, y, w: 100, h: 100, rotation: 0, z: 0, locked: false, data: {}, creadoPor: 'a', creado: 0, actualizado: 0 })

describe('minimapa', () => {
  it('cabe todo: los objetos y lo que se ve ahora', () => {
    const c = cajaMinimapa([nota(0, 0), nota(2000, 1000)], { x: 0, y: 0, zoom: 1 }, 800, 600)
    expect(c.x).toBeLessThanOrEqual(0)
    expect(c.y).toBeLessThanOrEqual(0)
    expect(c.x + 200 / c.k).toBeGreaterThanOrEqual(2100)
    expect(c.y + 130 / c.k).toBeGreaterThanOrEqual(1100)
  })
  it('sin objetos sigue mostrando la vista', () => {
    const c = cajaMinimapa([], { x: -500, y: -500, zoom: 2 }, 800, 600)
    expect(c.k).toBeGreaterThan(0)
    expect(c.x).toBeLessThanOrEqual(250)
  })
})
