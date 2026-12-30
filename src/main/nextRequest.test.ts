import { describe, expect, it } from 'vitest'
import { cleanNext, NEXT_MAX, nextPrompt } from './nextRequest'

describe('lo siguiente que pedirías', () => {
  it('se queda con una línea limpia y descarta lo que no sirve', () => {
    expect(cleanNext('«Ahora haz la versión en inglés»')).toBe('Ahora haz la versión en inglés')
    expect(cleanNext('Usuario: pruébalo en el móvil\notra cosa')).toBe('pruébalo en el móvil')
    expect(cleanNext('NADA')).toBe('')
    expect(cleanNext('gracias')).toBe('')
    expect(cleanNext('')).toBe('')
    expect(cleanNext('x'.repeat(NEXT_MAX + 50))).toBe('')
    expect(cleanNext(`${'palabra '.repeat(16)}fin`).length).toBeLessThanOrEqual(NEXT_MAX + 1)
  })

  it('el encargo lleva la conversación y cómo es el usuario', () => {
    const p = nextPrompt({ name: 'Codex', language: 'español', soul: '### Estilo\n- corto', conversation: ['Usuario: haz una web', 'Codex: hecha'] })
    expect(p).toContain('PRÓXIMO mensaje')
    expect(p).toContain('- corto')
    expect(p.endsWith('Codex: hecha')).toBe(true)
  })
})
