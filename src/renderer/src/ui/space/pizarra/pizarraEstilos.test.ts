import { describe, expect, it } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'
import { FORMAS } from './pizarraFormas'
import { PALETAS, convertir, siluetaDe, tipoConvertible, esDelTipo, tiposEnSeleccion, cambiosDeEstilo, cambiosOcultar, cambiosSinEstilo, coloresAplicados, peticionTraducir, todosOcultos } from './pizarraEstilos'

const it0 = (id: string, kind: string, x: number, y: number, data: Record<string, unknown> = {}, locked = false): PizarraItem =>
  ({ id, kind, x, y, w: 100, h: 100, rotation: 0, z: 0, locked, data, creadoPor: 'u', creado: 0 }) as PizarraItem

describe('Estilos de la barra de selección', () => {
  const items = [
    it0('b', 'stickyNote', 200, 0, { texto: 'b' }),
    it0('a', 'text', 0, 0, { texto: '## A', documento: true }),
    it0('c', 'rectangle', 0, 200, { color: '#207efe' }),
    it0('d', 'image', 0, 400, { src: 'x' }),
    it0('e', 'stickyNote', 0, 600, {}, true)
  ]
  it('reparte los 5 colores en orden de lectura y no toca imágenes ni lo bloqueado', () => {
    const p = PALETAS[0]
    const c = cambiosDeEstilo(items, p)
    expect(c.map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(c[0].data.fondo).toBe(p[0])
    expect(c[1].data.color).toBe(p[1])
    expect(c[2].data.color).toBe(p[2])
    expect(c[0].data.texto).toBe('## A')
  })
  it('quitar estilos devuelve los colores de siempre', () => {
    const conEstilo = items.map((i) => {
      const c = cambiosDeEstilo(items, PALETAS[3]).find((x) => x.id === i.id)
      return c ? { ...i, data: c.data } : i
    })
    expect(coloresAplicados(conEstilo).length).toBe(3)
    const q = cambiosSinEstilo(conEstilo)
    expect(q.find((x) => x.id === 'a')?.data).toEqual({ texto: '## A', documento: true })
    expect(q.find((x) => x.id === 'b')?.data.color).toBe('#fff3bf')
    expect(q.find((x) => x.id === 'c')?.data.color).toBe('#207efe')
  })
  it('todas las paletas tienen 5 colores válidos', () => {
    for (const p of PALETAS) {
      expect(p).toHaveLength(5)
      for (const c of p) expect(c).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})

describe('Ocultar y traducir', () => {
  it('oculta y vuelve a enseñar', () => {
    const lista = [it0('a', 'stickyNote', 0, 0, { texto: 'x' })]
    const ocultos = cambiosOcultar(lista, true).map((c) => ({ ...lista[0], data: c.data }))
    expect(todosOcultos(ocultos)).toBe(true)
    expect(cambiosOcultar(ocultos, false)[0].data).toEqual({ texto: 'x' })
  })
  it('la petición de traducir dice el idioma y que no mueva nada', () => {
    expect(peticionTraducir('inglés', 3)).toContain('al inglés')
    expect(peticionTraducir('inglés', 3)).toContain('los 3 objetos')
    expect(peticionTraducir('francés', 1)).toContain('colab_objeto_cambiar')
  })
})

describe('Convertir en y Filtro', () => {
  it('una nota pasa a rectángulo con su texto y su color de relleno', () => {
    const c = convertir(it0('n', 'stickyNote', 0, 0, { texto: 'hola', color: '#fde68a', negrita: true }), 'rectangle')
    expect(c?.kind).toBe('rectangle')
    expect(c?.data).toMatchObject({ texto: 'hola', negrita: true, relleno: '#fde68a', color: '#207efe' })
  })
  it('no convierte fichas, ni lo bloqueado, ni al mismo tipo', () => {
    expect(convertir(it0('d', 'text', 0, 0, { documento: true }), 'stickyNote')).toBeNull()
    expect(convertir(it0('l', 'stickyNote', 0, 0, {}, true), 'text')).toBeNull()
    expect(convertir(it0('s', 'stickyNote', 0, 0, {}), 'stickyNote')).toBeNull()
  })
  it('cuenta los tipos de la selección y separa fichas de textos', () => {
    const l = [it0('a', 'stickyNote', 0, 0), it0('b', 'stickyNote', 0, 0), it0('c', 'text', 0, 0, { documento: true }), it0('d', 'text', 0, 0)]
    expect(tiposEnSeleccion(l)).toEqual([{ kind: 'stickyNote', n: 2 }, { kind: 'documento', n: 1 }, { kind: 'text', n: 1 }])
    expect(l.filter((i) => esDelTipo(i, 'text')).map((i) => i.id)).toEqual(['d'])
  })
  it('convierte en las formas de Miro que faltaban (estrella, bocadillo…) y vuelve a rectángulo', () => {
    const e = convertir(it0('n', 'stickyNote', 0, 0, { texto: 'hola', color: '#fde68a' }), 'estrella')
    expect(e).toMatchObject({ kind: 'rectangle', data: { texto: 'hola', silueta: 'estrella', relleno: '#fde68a' } })
    const est = { ...it0('r', 'rectangle', 0, 0), data: e!.data }
    expect(siluetaDe(est)?.id).toBe('estrella')
    expect(tipoConvertible(est)).toBe('estrella')
    expect(convertir(est, 'estrella')).toBeNull()
    const r = convertir(est, 'rectangle')
    expect(r?.kind).toBe('rectangle')
    expect(r?.data.silueta).toBeUndefined()
    expect(r?.data.relleno).toBe('#fde68a')
  })
  it('convierte una nota en ficha con título', () => {
    const f = convertir(it0('n', 'stickyNote', 0, 0, { texto: 'Plan\nhacer cosas' }), 'documento')
    expect(f).toMatchObject({ kind: 'text', data: { documento: true, texto: '## Plan\n\nhacer cosas' } })
    expect(f!.w).toBeGreaterThanOrEqual(320)
  })
  it('cada forma de la biblioteca tiene un trazo dentro de la caja de 100 × 100 y un id único', () => {
    const ids = new Set<string>()
    for (const f of FORMAS) {
      expect(ids.has(f.id)).toBe(false)
      ids.add(f.id)
      expect(f.d.startsWith('M')).toBe(true)
      const nums = f.d.replace(/A[^A-Z]*/g, '').match(/-?\d+(\.\d+)?/g)!.map(Number)
      expect(Math.min(...nums)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...nums)).toBeLessThanOrEqual(102)
    }
    expect(FORMAS.length).toBeGreaterThan(45)
  })
})
