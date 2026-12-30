import { describe, expect, it } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'
import { alinear, cajaDe, cajaDeTodos, distribuir, enCuadro, redimensionarCaja } from './pizarraSeleccion'

const obj = (id: string, x: number, y: number, w: number, h: number, extra: Partial<PizarraItem> = {}): PizarraItem => ({
  id, kind: 'rectangle', x, y, w, h, rotation: 0, z: 1, locked: false, data: {}, creadoPor: 'u', creado: 1, actualizado: 1, ...extra
})

describe('pizarraSeleccion', () => {
  it('la caja normaliza líneas con alto o ancho negativo', () => {
    expect(cajaDe(obj('l', 100, 100, -40, 30))).toEqual({ x: 60, y: 100, w: 40, h: 30 })
    expect(cajaDeTodos([obj('a', 0, 0, 10, 10), obj('b', 50, 40, 20, 20)])).toEqual({ x: 0, y: 0, w: 70, h: 60 })
    expect(cajaDeTodos([])).toBeNull()
  })

  it('el cuadro de selección coge lo que toca, también al arrastrar hacia atrás', () => {
    const l = [obj('a', 0, 0, 100, 100), obj('b', 300, 300, 50, 50), obj('c', 90, 90, 100, 100)]
    expect(enCuadro(l, { x: 95, y: 95 }, { x: 10, y: 10 })).toEqual(['a', 'c'])
    expect(enCuadro(l, { x: 500, y: 500 }, { x: 600, y: 600 })).toEqual([])
  })

  it('alinear a la izquierda, al centro y abajo', () => {
    const l = [obj('a', 10, 0, 100, 50), obj('b', 50, 100, 40, 50)]
    expect(alinear(l, 'izquierda')).toEqual([{ id: 'b', x: 10, y: 100 }])
    expect(alinear(l, 'centro')).toEqual([{ id: 'b', x: 40, y: 100 }])
    expect(alinear(l, 'abajo')).toEqual([{ id: 'a', x: 10, y: 100 }])
  })

  it('los bloqueados no se mueven y con uno solo no hay nada que alinear', () => {
    const l = [obj('a', 10, 0, 100, 50, { locked: true }), obj('b', 50, 100, 40, 50)]
    expect(alinear(l, 'derecha').map((c) => c.id)).toEqual(['b'])
    expect(alinear([l[0]], 'izquierda')).toEqual([])
  })

  it('distribuir deja el mismo hueco entre objetos', () => {
    const l = [obj('a', 0, 0, 20, 20), obj('b', 30, 0, 20, 20), obj('c', 200, 0, 20, 20)]
    // Huecos: (220 - 60) / 2 = 80 → a en 0, b en 100, c en 200.
    expect(distribuir(l, 'horizontal')).toEqual([{ id: 'b', x: 100, y: 0 }])
    expect(distribuir(l.slice(0, 2), 'horizontal')).toEqual([])
  })
})

describe('redimensionarCaja', () => {
  const c = { x: 100, y: 100, w: 200, h: 100, rotation: 0 }

  it('la esquina de abajo a la derecha crece y no mueve el origen', () => {
    expect(redimensionarCaja(c, 'se', { x: 350, y: 220 })).toEqual({ x: 100, y: 100, w: 250, h: 120 })
  })

  it('la esquina de arriba a la izquierda deja quieta la de abajo a la derecha', () => {
    expect(redimensionarCaja(c, 'nw', { x: 70, y: 80 })).toEqual({ x: 70, y: 80, w: 230, h: 120 })
  })

  it('los lados solo cambian una medida', () => {
    expect(redimensionarCaja(c, 'e', { x: 400, y: 999 })).toEqual({ x: 100, y: 100, w: 300, h: 100 })
    expect(redimensionarCaja(c, 'n', { x: -50, y: 60 })).toEqual({ x: 100, y: 60, w: 200, h: 140 })
  })

  it('no baja del mínimo', () => {
    const r = redimensionarCaja(c, 'se', { x: 100, y: 100 })
    expect(r.w).toBe(24)
    expect(r.h).toBe(24)
  })

  it('con proporción, la esquina conserva la forma', () => {
    const r = redimensionarCaja(c, 'se', { x: 500, y: 150 }, { proporcion: true })
    expect(r.w / r.h).toBeCloseTo(2, 5)
    expect(r.x).toBe(100)
    expect(r.y).toBe(100)
  })

  it('girado 90°, el lado opuesto sigue en su sitio', () => {
    // Caja 200×100 centrada en (200,150) y girada 90°: su lado «izquierdo» queda abajo.
    const g = { x: 100, y: 100, w: 200, h: 100, rotation: 90 }
    // Arrastrar el asa «e» (que ahora mira hacia abajo) 50 px hacia abajo alarga el ancho local en 50.
    const r = redimensionarCaja(g, 'e', { x: 200, y: 150 + 100 + 50 })
    expect(r.w).toBe(250)
    expect(r.h).toBe(100)
    // El centro se corre 25 hacia abajo (la dirección local +x gira a +y).
    expect(r.x + r.w / 2).toBeCloseTo(200, 1)
    expect(r.y + r.h / 2).toBeCloseTo(175, 1)
  })
})
