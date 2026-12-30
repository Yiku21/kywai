import { describe, expect, it } from 'vitest'
import { geometriaBarras } from './pizarraBarrasGeo'

describe('geometriaBarras', () => {
  it('sin contenido fuera de la pantalla no hay barras', () => {
    expect(geometriaBarras({ x: 0, y: 0, zoom: 1 }, 800, 600, null)).toEqual({ h: null, v: null })
    expect(geometriaBarras({ x: 0, y: 0, zoom: 1 }, 800, 600, { x: 10, y: 10, w: 300, h: 200 })).toEqual({ h: null, v: null })
  })

  it('con contenido más ancho que la pantalla sale la barra horizontal, y el pulgar va al principio', () => {
    const g = geometriaBarras({ x: 0, y: 0, zoom: 1 }, 800, 600, { x: 0, y: 0, w: 1600, h: 200 })
    expect(g.v).toBeNull()
    expect(g.h).not.toBeNull()
    expect(g.h!.inicio).toBe(0)
    // Se ve la mitad: el pulgar mide la mitad de la pista (784).
    expect(Math.round(g.h!.largo)).toBe(392)
  })

  it('al mover la vista hacia la derecha el pulgar avanza hasta el final', () => {
    const c = { x: 0, y: 0, w: 1600, h: 200 }
    const medio = geometriaBarras({ x: -400, y: 0, zoom: 1 }, 800, 600, c).h!
    const final = geometriaBarras({ x: -800, y: 0, zoom: 1 }, 800, 600, c).h!
    expect(medio.inicio).toBeGreaterThan(0)
    expect(Math.round(final.inicio + final.largo)).toBe(784)
  })

  it('la escala convierte lo arrastrado en lo que se mueve la vista', () => {
    const c = { x: 0, y: 0, w: 1600, h: 200 }
    const h = geometriaBarras({ x: 0, y: 0, zoom: 1 }, 800, 600, c).h!
    // Arrastrar todo el recorrido libre (784-392 = 392 px) mueve la vista los 800 px que sobran.
    expect(Math.round(h.escala * 392)).toBe(800)
  })

  it('el pulgar nunca es más pequeño que 30 px', () => {
    const g = geometriaBarras({ x: 0, y: 0, zoom: 1 }, 800, 600, { x: 0, y: 0, w: 200000, h: 10 })
    expect(g.h!.largo).toBe(30)
  })
})
