import { describe, expect, it } from 'vitest'
import { SEMANTIC_DIMS, fromBase64, pickSemantic, quantize, similarity, toBase64, wantsSemantic } from './semantic'

describe('búsqueda por significado', () => {
  it('recorta, normaliza y guarda en 8 bits', () => {
    const v = Array.from({ length: 1024 }, (_, i) => (i < SEMANTIC_DIMS ? 1 : 50))
    const q = quantize(v)
    expect(q.length).toBe(SEMANTIC_DIMS)
    expect(similarity(q, q)).toBeCloseTo(1, 1)
    expect(fromBase64(toBase64(q))).toEqual(q)
    expect(fromBase64('nope')).toBeNull()
  })
  it('vectores opuestos puntúan negativo', () => {
    const a = quantize(Array.from({ length: SEMANTIC_DIMS }, () => 1))
    const b = quantize(Array.from({ length: SEMANTIC_DIMS }, () => -1))
    expect(similarity(a, b)).toBeLessThan(-0.9)
  })
  it('solo enseña lo que destaca', () => {
    expect(pickSemantic([0.85, 0.79, 0.82, 0.84, 0.81], 5)).toEqual([0, 3])
    expect(pickSemantic([0.75, 0.79], 5)).toEqual([])
    expect(pickSemantic([0.9, 0.89, 0.885, 0.88], 2)).toEqual([0, 1])
  })
  it('se usa cuando la búsqueda exacta encuentra poco', () => {
    expect(wantsSemantic('cómo cobramos', 0)).toBe(true)
    expect(wantsSemantic('cómo cobramos', 12)).toBe(false)
    expect(wantsSemantic('"texto exacto"', 0)).toBe(false)
    expect(wantsSemantic('ab', 0)).toBe(false)
  })
})
