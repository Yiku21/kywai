import { describe, expect, it } from 'vitest'
import { HAZ_MAX_MS, HAZ_MIN_MS, recorridoHaz } from './haz'

describe('recorrido del haz', () => {
  it('va a la misma velocidad por los lados largos y por los cortos', () => {
    const { keyframes: k } = recorridoHaz(600, 100)
    const xy = k.map((f) => /translate\((\d+)px, (\d+)px\)/.exec(f.transform)!.slice(1).map(Number))
    const v = k.slice(1).map((f, i) => (Math.abs(xy[i + 1][0] - xy[i][0]) + Math.abs(xy[i + 1][1] - xy[i][1])) / (f.offset - k[i].offset))
    for (const x of v) expect(x).toBeCloseTo(1400, 5)
    expect(k[0].offset).toBe(0)
    expect(k[4].offset).toBe(1)
    expect(k[4].transform).toBe(k[0].transform)
  })

  it('es lento: ni las cajas pequeñas dan vueltas deprisa ni las grandes tardan una eternidad', () => {
    expect(recorridoHaz(120, 40).ms).toBe(HAZ_MIN_MS)
    expect(recorridoHaz(2000, 900).ms).toBe(HAZ_MAX_MS)
    expect(recorridoHaz(0, 0).keyframes.every((f) => Number.isFinite(f.offset))).toBe(true)
  })
})
