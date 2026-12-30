import { describe, expect, it } from 'vitest'
import { clipHeadTail, digestOlder } from './conversationDigest'

describe('resumen de lo de antes en conversaciones largas', () => {
  it('sin mensajes antiguos no añade nada', () => {
    expect(digestOlder([])).toEqual([])
    expect(digestOlder([{ who: 'Usuario', text: '   ', user: true }])).toEqual([])
  })

  it('guarda lo que pediste y la primera frase de cada respuesta, en orden', () => {
    const out = digestOlder([
      { who: 'Usuario', text: 'Quiero la web en azul marino, nada de morado.', user: true },
      { who: 'Claude', text: 'Hecho: cambié la paleta a azul marino en todos los estilos. Además revisé el contraste y los botones.', user: false },
      { who: 'Usuario', text: 'Y el logo a la izquierda\n```css\n.logo{}\n```', user: true }
    ])
    expect(out[0]).toBe('(Lo de antes, resumido:)')
    expect(out[1]).toBe('Usuario: Quiero la web en azul marino, nada de morado.')
    expect(out[2]).toBe('Claude: Hecho: cambié la paleta a azul marino en todos los estilos.')
    expect(out[3]).toBe('Usuario: Y el logo a la izquierda [código]')
    expect(out[4]).toBe('(Lo último, entero:)')
  })

  it('cabe en el presupuesto quedándose con lo más reciente, anclando el objetivo inicial', () => {
    const older = Array.from({ length: 200 }, (_, i) => ({ who: 'Usuario', text: `Petición número ${i} con bastante texto para ocupar sitio en el resumen.`, user: true }))
    const out = digestOlder(older, 1000)
    expect(out.slice(1, -1).join('\n').length).toBeLessThanOrEqual(1000)
    expect(out[1]).toContain('Objetivo inicial')
    expect(out[1]).toContain('Petición número 0')
    expect(out[out.length - 2]).toContain('Petición número 199')
    expect(out[0]).toMatch(/^\(Lo de antes, resumido; \d+ mensajes más antiguos no caben:\)$/)
  })

  it('clipHeadTail conserva principio y final para no perder errores finales', () => {
    const text = 'INICIO DEL LOG: compilando módulos ' + 'relleno '.repeat(80) + 'ERROR FINAL: fallo en caja.ts:42'
    const cut = clipHeadTail(text, 160)
    expect(cut.length).toBeLessThanOrEqual(160)
    expect(cut).toContain('INICIO DEL LOG')
    expect(cut).toContain('caja.ts:42')
  })
})
