import { describe, expect, it } from 'vitest'
import { dotGrid, logoRows, patternFor, type DotPattern } from './dotMatrix'

describe('cargas de puntos', () => {
  it('cada dibujo cuadrado tiene lado×lado puntos con retrasos entre 0 y 1', () => {
    const patterns: DotPattern[] = ['spiral', 'sweep', 'rain', 'ring', 'snake', 'wave', 'breathe']
    for (const p of patterns) {
      const g = dotGrid(p, 5)
      expect(g.cols).toBe(5)
      expect(g.dots).toHaveLength(25)
      for (const d of g.dots) {
        expect(d.k).toBeGreaterThanOrEqual(0)
        expect(d.k).toBeLessThan(1)
      }
    }
  })

  it('la espiral recorre todas las casillas una vez, de fuera hacia dentro', () => {
    const g = dotGrid('spiral', 5)
    const ks = g.dots.map((d) => d.k)
    expect(new Set(ks).size).toBe(25)
    expect(ks[0]).toBe(0) // esquina de arriba a la izquierda, la primera
    expect(ks[12]).toBe(Math.max(...ks)) // el centro, la última
  })

  it('el logo escribe kywai en 5 filas', () => {
    const rows = logoRows()
    expect(rows).toHaveLength(5)
    expect(new Set(rows.map((r) => r.length)).size).toBe(1)
    const g = dotGrid('logo')
    expect(g.rows).toBe(5)
    expect(g.cols).toBe(rows[0].length)
    expect(g.dots.filter((d) => d.on).length).toBeGreaterThan(30)
  })

  it('el ✓ de terminado tiene forma y no ocupa toda la rejilla', () => {
    const g = dotGrid('check')
    expect(g.dots).toHaveLength(25)
    expect(g.dots.filter((d) => d.on)).toHaveLength(5)
  })

  it('cada agente tiene siempre el mismo dibujo y Hermes piensa en espiral', () => {
    expect(patternFor('hermes')).toBe('spiral')
    expect(patternFor(undefined)).toBe('spiral')
    expect(patternFor('codex')).toBe(patternFor('codex'))
    const all = new Set(['claude', 'codex', 'gemini', 'muse', 'ollama', 'qwen', 'kimi'].map(patternFor))
    expect(all.size).toBeGreaterThan(2)
  })
})
