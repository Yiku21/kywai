import { describe, expect, it } from 'vitest'
import { portadaDe } from './pizarraPortada'

describe('portada de una pizarra en la lista', () => {
  it('es siempre la misma para la misma pizarra y distinta entre pizarras', () => {
    expect(portadaDe('abcdefabcdef')).toEqual(portadaDe('abcdefabcdef'))
    expect(portadaDe('abcdefabcdef')).not.toEqual(portadaDe('bbbbbbbbbbbb'))
  })
  it('las notas no se salen del lienzo de 240×120', () => {
    for (const id of ['abcdefabcdef', 'bbbbbbbbbbbb', 'z9z9z9z9z9z9', '000000000000']) {
      const { notas } = portadaDe(id)
      expect(notas.length).toBeGreaterThanOrEqual(4)
      expect(notas.length).toBeLessThanOrEqual(6)
      for (const n of notas) {
        expect(n.x).toBeGreaterThanOrEqual(0)
        expect(n.x + n.w).toBeLessThanOrEqual(240)
        expect(n.y).toBeGreaterThanOrEqual(0)
        expect(n.y + n.h).toBeLessThanOrEqual(120)
      }
    }
  })
})
