import { describe, expect, it } from 'vitest'
import { dotGrid, logoRows, type DotPattern } from './dotMatrix'

describe('cargas de puntos', () => {
  it('cada dibujo cuadrado tiene lado×lado puntos con retrasos entre 0 y 1', () => {
    const patterns: DotPattern[] = ['spiral', 'scan', 'sweep', 'rain', 'ring', 'snake', 'wave', 'breathe']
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

  it('buscar es una fila que baja: toda la fila a la vez y cada una después de la de arriba', () => {
    const { dots } = dotGrid('scan', 5)
    // Se enciende cuando la fase da la vuelta, en 1 − k.
    const momento = [0, 1, 2, 3, 4].map((y) => new Set(dots.slice(y * 5, y * 5 + 5).map((d) => (1 - d.k) % 1)))
    expect(momento.every((s) => s.size === 1)).toBe(true)
    const orden = momento.map((s) => [...s][0])
    expect(orden).toEqual([...orden].sort((a, b) => a - b))
  })

  it('«espera tu decisión» es un «!» que late entero', () => {
    const on = dotGrid('aviso').dots.flatMap((d, i) => (d.on ? [i] : []))
    expect(on).toEqual([2, 7, 12, 22])
    expect(new Set(dotGrid('aviso').dots.map((d) => d.k)).size).toBe(1)
  })

  it('quietos, los estados de un agente se siguen distinguiendo por su figura', () => {
    const figura = (p: DotPattern): string => dotGrid(p, 5).dots.map((d) => (d.on && d.quiet > 0.5 ? '#' : '.')).join('')
    const figuras = (['wave', 'spiral', 'scan', 'aviso', 'breathe', 'ring'] as const).map(figura)
    expect(new Set(figuras).size).toBe(6)
  })
})
