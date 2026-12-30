import { describe, expect, it } from 'vitest'
import { seats, spriteHeight } from './Space2D'

const SIZES: Array<[number, number]> = [
  [566, 756],
  [380, 520],
  [1200, 680],
  [1600, 500]
]

describe('sitios del espacio 2D', () => {
  it('cada agente tiene su sitio y ninguno se pisa con otro ni con el coordinador', () => {
    for (const [w, h] of SIZES)
      for (let n = 1; n <= 20; n++) {
        const places = seats(n, w, h)
        expect(places).toHaveLength(n)
        const rows = [...new Set(places.map((p) => p.y))].sort((a, b) => b - a)
        // Debajo de la etiqueta del coordinador (en el 30 %), con el dibujo entero.
        for (const p of places) expect(p.y - ((spriteHeight(h) * p.scale) / h) * 100).toBeGreaterThan(30)
        rows.forEach((y, r) => {
          const row = places.filter((p) => p.y === y).sort((a, b) => a.x - b.x)
          const width = ((spriteHeight(h) * row[0].scale) / w) * 100
          for (let i = 1; i < row.length; i++) expect(row[i].x - row[i - 1].x).toBeGreaterThanOrEqual(width * 0.99)
          // La fila de detrás empieza donde acaba la etiqueta de la de delante.
          if (r > 0) expect(rows[r - 1] - y).toBeGreaterThan(((spriteHeight(h) * row[0].scale) / h) * 100)
        })
      }
  })

  it('con pocos agentes, una sola fila y a tamaño completo', () => {
    const places = seats(3, 1200, 680)
    expect(new Set(places.map((p) => p.y)).size).toBe(1)
    expect(places.every((p) => p.scale === 1)).toBe(true)
  })
})
