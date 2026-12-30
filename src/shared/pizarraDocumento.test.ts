import { describe, expect, it } from 'vitest'
import { altoDocumento, parseDocumento, segmentosInline } from './pizarraDocumento'

describe('parseDocumento (el Markdown sencillo de un documento de Colab)', () => {
  it('entiende títulos, viñetas, pasos, citas, líneas y párrafos', () => {
    expect(parseDocumento('# Uno\n## Dos\n### Tres\n#### Cuatro\n- a\n* b\n1. c\n2) d\n> e\n---\nTexto')).toEqual([
      { t: 'h1', texto: 'Uno' },
      { t: 'h2', texto: 'Dos' },
      { t: 'h3', texto: 'Tres' },
      { t: 'h3', texto: 'Cuatro' },
      { t: 'li', texto: 'a' },
      { t: 'li', texto: 'b' },
      { t: 'oli', texto: 'c', n: 1 },
      { t: 'oli', texto: 'd', n: 2 },
      { t: 'cita', texto: 'e' },
      { t: 'hr', texto: '' },
      { t: 'p', texto: 'Texto' }
    ])
  })
  it('salta las líneas vacías y acepta saltos de Windows', () => {
    expect(parseDocumento('a\r\n\r\n\r\nb')).toEqual([{ t: 'p', texto: 'a' }, { t: 'p', texto: 'b' }])
    expect(parseDocumento('')).toEqual([])
  })
})

describe('segmentosInline (negritas)', () => {
  it('parte en normal y negrita', () => {
    expect(segmentosInline('uno **dos** tres')).toEqual([{ t: 'uno ', negrita: false }, { t: 'dos', negrita: true }, { t: ' tres', negrita: false }])
  })
  it('un ** sin cerrar se deja tal cual', () => {
    expect(segmentosInline('uno **dos').map((p) => p.t).join('')).toBe('uno **dos')
    expect(segmentosInline('uno **dos').some((p) => p.negrita)).toBe(false)
  })
})

describe('altoDocumento', () => {
  it('crece con el texto y se queda entre un mínimo y un máximo', () => {
    const corto = altoDocumento('Hola')
    const largo = altoDocumento(Array.from({ length: 40 }, (_, i) => `- Elemento ${i} con un detalle algo más largo para que ocupe`).join('\n'))
    expect(corto).toBeGreaterThanOrEqual(120)
    expect(largo).toBeGreaterThan(corto * 3)
    expect(altoDocumento('x\n'.repeat(5000))).toBeLessThanOrEqual(6000)
    expect(altoDocumento('')).toBe(120)
  })
  it('una página más estrecha o con letra más grande necesita más alto', () => {
    const t = '# Título\n' + 'Una frase bastante larga que se parte en varias líneas cuando la página es estrecha. '.repeat(6)
    expect(altoDocumento(t, 400, 15)).toBeGreaterThan(altoDocumento(t, 900, 15))
    expect(altoDocumento(t, 840, 20)).toBeGreaterThan(altoDocumento(t, 840, 14))
  })
})
