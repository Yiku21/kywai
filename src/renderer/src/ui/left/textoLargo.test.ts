import { describe, expect, it } from 'vitest'
import { esTextoLargo, nombreTextoPegado, TEXTO_LARGO_CARACTERES, TEXTO_LARGO_LINEAS } from './textoLargo'

describe('texto largo pegado → archivo .md', () => {
  it('un texto normal se pega como siempre', () => {
    expect(esTextoLargo('hola, ¿qué tal?')).toBe(false)
    expect(esTextoLargo('')).toBe(false)
    expect(esTextoLargo(' \n'.repeat(TEXTO_LARGO_LINEAS))).toBe(false)
  })
  it('muchos caracteres o muchas líneas pasan a archivo', () => {
    expect(esTextoLargo('a'.repeat(TEXTO_LARGO_CARACTERES))).toBe(true)
    expect(esTextoLargo('línea\n'.repeat(TEXTO_LARGO_LINEAS))).toBe(true)
    expect(esTextoLargo('línea\n'.repeat(TEXTO_LARGO_LINEAS - 2))).toBe(false)
  })
  it('el archivo se llama texto-pegado con la hora', () => {
    expect(nombreTextoPegado(new Date(2026, 11, 13, 3, 4, 5))).toBe('texto-pegado-030405.md')
  })
})
