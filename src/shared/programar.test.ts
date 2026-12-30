import { describe, expect, it } from 'vitest'
import { isProgramming } from './programar'
import { effortFor } from './modelCatalog'

describe('programar sin el contexto de marketing (3 dic 2026)', () => {
  it('reconoce lo que es programar', () => {
    expect(isProgramming('Hazme una app de tareas en React')).toBe(true)
    expect(isProgramming('Arregla el error del login')).toBe(true)
    expect(isProgramming('Crea un script que renombre las fotos')).toBe(true)
    expect(isProgramming('Hazme una web para mi cafetería')).toBe(true)
  })

  it('lo de redes no es programar aunque diga «página» o «app»', () => {
    expect(isProgramming('Mejora la página de Facebook de mi tienda')).toBe(false)
    expect(isProgramming('Plan de publicaciones para la app de Instagram')).toBe(false)
    expect(isProgramming('Escribe 3 posts para Instagram')).toBe(false)
    expect(isProgramming('Plan de marketing para diciembre')).toBe(false)
  })

  it('programar fácil no baja el razonamiento en Gemini ni en el catálogo', () => {
    const cli = { provider: 'cli' as const, cli: { effortArgs: ['--effort', '{effort}'] } }
    expect(effortFor('gemini', 'easy')).toBe('medium')
    expect(effortFor('gemini', 'easy', { programming: true })).toBeUndefined()
    expect(effortFor(cli, 'easy')).toBe('medium')
    expect(effortFor(cli, 'easy', { programming: true })).toBe('high')
    // La charla corta sigue igual (el motor ya no la marca como charla si es programar).
    expect(effortFor('gemini', 'medium', { shortChat: true })).toBe('low')
  })
})
