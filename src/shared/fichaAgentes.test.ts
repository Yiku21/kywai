import { describe, expect, it } from 'vitest'
import { fichaATexto, parseFicha } from './fichaAgentes'

const FICHA = [
  'HECHO: el formato del registro está claro',
  'DATOS: ESTADO|fecha UTC|cliente; importe en céntimos; 1 USD = 0,90 EUR',
  'PROBADO: node leer.mjs → 60 líneas',
  'OJO: el día de caja va con la hora de Madrid'
].join('\n')

describe('la ficha entre agentes', () => {
  it('se lee por claves y junta lo que sigue en otra línea', () => {
    const { ficha, rest } = parseFicha('HECHO: listo\n**DATOS:** uno\n- dos\n\nSupuse: que es España')
    expect(ficha).toEqual({ HECHO: 'listo', DATOS: 'uno\n- dos' })
    expect(rest).toBe('Supuse: que es España')
  })

  it('a la persona le llega en texto normal, sin claves en mayúsculas y sin perder datos', () => {
    const t = fichaATexto(FICHA)
    expect(t.startsWith('el formato del registro está claro')).toBe(true)
    expect(t).not.toMatch(/HECHO|DATOS|PROBADO|OJO/)
    for (const d of ['ESTADO|fecha UTC|cliente', '1 USD = 0,90 EUR', '60 líneas', 'hora de Madrid']) expect(t).toContain(d)
    expect(t).toContain('- importe en céntimos')
  })

  it('un texto normal y uno bloqueado salen tal cual', () => {
    for (const t of ['Ya está la página en index.html.', 'BLOQUEADA: no hay acceso', 'ARCHIVOS: a.md']) expect(fichaATexto(t)).toBe(t)
  })

  it('no toca las claves que van dentro de un bloque de código ni las preguntas', () => {
    const q = 'HECHO: listo\n\n```preguntas\n[{"pregunta": "¿Cuál?"}]\n```\n\n```\nDATOS: esto es código\n```'
    const { ficha, rest } = parseFicha(q)
    expect(ficha).toEqual({ HECHO: 'listo' })
    expect(rest).toContain('```preguntas\n[{"pregunta": "¿Cuál?"}]\n```')
    expect(rest).toContain('DATOS: esto es código')
  })
})
