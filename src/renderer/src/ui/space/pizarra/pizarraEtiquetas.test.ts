import { describe, expect, it } from 'vitest'
import { alternarEtiqueta, colorEtiqueta, etiquetasDe } from './pizarraEtiquetas'

describe('Etiquetas como en Miro', () => {
  it('lee las etiquetas sin repetir ni vacías', () => {
    expect(etiquetasDe({ etiquetas: ['Urgente', ' urgente ', '', 3, 'Diseño'] })).toEqual(['Urgente', 'Diseño'])
    expect(etiquetasDe({})).toEqual([])
  })
  it('añade y quita sin mirar mayúsculas', () => {
    expect(alternarEtiqueta(['A'], 'b')).toEqual(['A', 'b'])
    expect(alternarEtiqueta(['A', 'b'], 'B')).toEqual(['A'])
  })
  it('la misma palabra tiene siempre el mismo color', () => {
    expect(colorEtiqueta('Diseño')).toBe(colorEtiqueta('diseño'))
  })
})
