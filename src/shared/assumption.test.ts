import { describe, expect, it } from 'vitest'
import { assumptionOf, withoutAssumption } from './assumption'

describe('assumptionOf', () => {
  it('saca la línea «Supuse:» del final', () => {
    const t = 'Hecho: cambié el botón.\n\nSupuse: que el azul es el de la marca.'
    expect(assumptionOf(t)).toBe('que el azul es el de la marca.')
    expect(withoutAssumption(t)).toBe('Hecho: cambié el botón.')
  })
  it('vale en negrita, en viñeta y en inglés', () => {
    expect(assumptionOf('**Supuse:** que va en móvil')).toBe('que va en móvil')
    expect(assumptionOf('- Supuse: lo de arriba')).toBe('lo de arriba')
    expect(assumptionOf('I assumed: dark mode')).toBe('dark mode')
  })
  it('junta varias líneas y no cuenta «nada»', () => {
    expect(assumptionOf('Supuse: A\nSupuse: B')).toBe('A B')
    expect(assumptionOf('Supuse: nada')).toBeNull()
    expect(assumptionOf('Supongo que sí')).toBeNull()
    expect(assumptionOf(undefined)).toBeNull()
  })
})
