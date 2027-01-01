import { describe, expect, it } from 'vitest'
import { PATCH_NOTES } from '@shared/patchNotes'
import { temaDe } from './temaNota'

const nota = (id: string, es: string): { id: string; titulo: { es: string } } => ({ id: `2026-12-31-${id}`, titulo: { es } })

describe('temaDe', () => {
  it('mira el id y el título en español', () => {
    expect(temaDe(nota('dictado-al-momento', 'El texto sale más rápido'))).toBe('voz')
    expect(temaDe(nota('x', 'Las rutinas ya guardan todo'))).toBe('rutinas')
    expect(temaDe(nota('modelo-en-tarjetas', 'Elige cuál usa'))).toBe('modelos')
  })

  it('si no encaja con nada, es «otro»', () => {
    expect(temaDe(nota('x', 'Algo distinto'))).toBe('otro')
  })

  it('la mayoría de las notas de verdad tienen un tema que las distingue', () => {
    const sin = PATCH_NOTES.filter((n) => temaDe(n) === 'otro')
    expect(sin.length / PATCH_NOTES.length).toBeLessThan(0.3)
  })
})
