import { describe, expect, it } from 'vitest'
import { DROPS_CAPACITY, MAX_ATTACHMENT_BYTES, formatBytes, layoutDrops } from './dropLayout'

const MB = 1024 * 1024

describe('adjuntos como gotas', () => {
  it('una gota más pesada es más grande y todas quedan dentro de la burbuja', () => {
    const { drops, fill } = layoutDrops(
      [
        { key: 'a', bytes: 6 * MB },
        { key: 'b', bytes: 48 * MB },
        { key: 'c', bytes: 31 * MB }
      ],
      20
    )
    expect(fill).toBeCloseTo((85 * MB) / DROPS_CAPACITY)
    const [a, b, c] = drops
    expect(b.r).toBeGreaterThan(c.r)
    expect(c.r).toBeGreaterThan(a.r)
    for (const d of drops) expect(Math.hypot(d.x, d.y) + d.r).toBeLessThanOrEqual(20.2)
    expect(fill).toBeLessThan(0.9)
    expect(drops.map((d) => d.color)).toEqual(['#207EFE', '#FE7C13', '#08BA7D'])
  })

  it('siempre coloca igual lo mismo', () => {
    const items = [
      { key: 'a', bytes: 2 * MB },
      { key: 'b', bytes: null }
    ]
    expect(layoutDrops(items, 18)).toEqual(layoutDrops(items, 18))
  })

  it('lo que pasa del límite del motor sale marcado y la burbuja se llena', () => {
    const { drops, fill } = layoutDrops([{ key: 'x', bytes: MAX_ATTACHMENT_BYTES + MB }], 20)
    expect(drops[0].tooBig).toBe(true)
    expect(fill).toBeGreaterThanOrEqual(1)
    expect(drops[0].r).toBeLessThanOrEqual(20)
  })

  it('escribe el peso para la ayuda', () => {
    expect(formatBytes(850 * 1024)).toBe('850 KB')
    expect(formatBytes(12 * MB)).toBe('12 MB')
    expect(formatBytes(3 * 1024 * MB)).toBe('3.0 GB')
  })
})
