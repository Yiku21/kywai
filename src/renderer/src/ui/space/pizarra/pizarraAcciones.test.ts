import { beforeEach, describe, expect, it } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'
import { clonarPara, copiarEstilo, copiarItems, hayCopiados, leerCopiados, leerEstilo, reordenar, reordenarVarios, tamanoPorDefecto, tamanoVecino, tieneColor, tieneTexto } from './pizarraAcciones'

const item = (id: string, z: number, extra: Partial<PizarraItem> = {}): PizarraItem => ({
  id, kind: 'stickyNote', x: 10, y: 20, w: 220, h: 220, rotation: 0, z, locked: false, data: { texto: id, color: '#fff3bf' }, creadoPor: 'u', creado: 1, actualizado: 1, ...extra
})

describe('pizarraAcciones', () => {
  beforeEach(() => copiarItems([]))

  it('copiar guarda una copia: cambiar el original después no la toca', () => {
    const a = item('a', 1)
    copiarItems([a])
    a.data.texto = 'cambiado'
    expect(hayCopiados()).toBe(true)
    expect(leerCopiados()[0].data.texto).toBe('a')
  })

  it('pegar crea un objeto nuevo en el sitio, encima de todo, desbloqueado y con su autor', () => {
    const c = clonarPara(item('a', 1, { locked: true }), { x: 100, y: 120 }, 9, 'yo')
    expect(c).toMatchObject({ x: 100, y: 120, z: 9, locked: false, creadoPor: 'yo', kind: 'stickyNote' })
    expect(c.data).toEqual({ texto: 'a', color: '#fff3bf' })
  })

  it('copiar estilo solo sirve si el objeto tiene color', () => {
    expect(copiarEstilo(item('a', 1))).toBe(true)
    expect(leerEstilo()).toBe('#fff3bf')
    expect(copiarEstilo(item('b', 2, { kind: 'image', data: { src: 'x' } }))).toBe(false)
  })

  it('qué tipos llevan texto y color', () => {
    expect(tieneTexto('stickyNote')).toBe(true)
    expect(tieneTexto('image')).toBe(false)
    expect(tieneColor('rectangle')).toBe(true)
    expect(tieneColor('file')).toBe(false)
  })

  it('ordenar: al frente, al fondo, subir y bajar un puesto', () => {
    const l = [item('a', 1), item('b', 2), item('c', 3)]
    expect(reordenar(l, 'a', 'frente')).toEqual([{ id: 'b', z: 1 }, { id: 'c', z: 2 }, { id: 'a', z: 3 }])
    expect(reordenar(l, 'c', 'fondo')).toEqual([{ id: 'c', z: 1 }, { id: 'a', z: 2 }, { id: 'b', z: 3 }])
    expect(reordenar(l, 'a', 'subir')).toEqual([{ id: 'b', z: 1 }, { id: 'a', z: 2 }])
    expect(reordenar(l, 'c', 'bajar')).toEqual([{ id: 'c', z: 2 }, { id: 'b', z: 3 }])
    // Ya está arriba / abajo: no cambia nada.
    expect(reordenar(l, 'c', 'frente')).toEqual([])
    expect(reordenar(l, 'a', 'fondo')).toEqual([])
    expect(reordenar(l, 'zzz', 'frente')).toEqual([])
  })

  it('ordenar normaliza z repetidos o con huecos', () => {
    const l = [item('a', 5), item('b', 5), item('c', 40)]
    const ch = reordenar(l, 'c', 'fondo')
    expect(ch.map((x) => x.z).sort()).toEqual([1, 2, 3])
  })

  it('el tamaño de letra salta al vecino de la lista y se queda en los extremos', () => {
    expect(tamanoVecino(14, 1)).toBe(16)
    expect(tamanoVecino(14, -1)).toBe(12)
    expect(tamanoVecino(15, 1)).toBe(16)
    expect(tamanoVecino(15, -1)).toBe(14)
    expect(tamanoVecino(96, 1)).toBe(96)
    expect(tamanoVecino(10, -1)).toBe(10)
    expect(tamanoPorDefecto('text')).toBe(20)
    expect(tamanoPorDefecto('stickyNote')).toBe(14)
  })

  it('ordenar varios a la vez conserva el orden entre ellos', () => {
    const l = [item('a', 1), item('b', 2), item('c', 3), item('d', 4)]
    const z = (ch: Array<{ id: string; z: number }>): Record<string, number> => Object.fromEntries(l.map((i) => [i.id, ch.find((c) => c.id === i.id)?.z ?? i.z]))
    // a y c al frente: quedan b, d, a, c
    expect(z(reordenarVarios(l, ['a', 'c'], 'frente'))).toEqual({ b: 1, d: 2, a: 3, c: 4 })
    // b y d al fondo: quedan b, d, a, c
    expect(z(reordenarVarios(l, ['b', 'd'], 'fondo'))).toEqual({ b: 1, d: 2, a: 3, c: 4 })
    // a y b suben un puesto a la vez: c y d quedan debajo de ellos solo si hay hueco
    expect(z(reordenarVarios(l, ['a', 'b'], 'subir'))).toEqual({ c: 1, a: 2, b: 3, d: 4 })
    expect(reordenarVarios(l, ['c', 'd'], 'frente')).toEqual([])
  })
})
