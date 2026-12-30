// El tablero de kywai Colab: marcos con título en columnas y tarjetas blancas legibles apiladas dentro, sin pisarse.
import { describe, expect, it } from 'vitest'
import { ANCHO_TARJETA, fusionarConPrevios, temaDeMarco, MAX_SECCIONES, MAX_TARJETAS, MAX_TEXTO_TARJETA, columnasDeSeccion, fichaDeTarjeta, huecoParaTarjeta, planDocumentos, planTablero } from './colabTablero'

describe('fichaDeTarjeta', () => {
  it('título grande, línea gris, detalle y datos con el nombre en negrita (como las fichas de Miro)', () => {
    expect(
      fichaDeTarjeta({ titulo: 'PR 560', meta: '2 dic · Codex · arreglo', texto: 'Corrige el fondo.', campos: [{ nombre: 'Estado', valor: 'Esperando el verde' }, { nombre: 'Pendiente', valor: 'Fusionar' }] })
    ).toBe('## PR 560\n_2 dic · Codex · arreglo_\nCorrige el fondo.\n**Estado:** Esperando el verde\n**Pendiente:** Fusionar')
  })
  it('solo texto, sin título ni datos vacíos, y recorta lo largo', () => {
    expect(fichaDeTarjeta('  Solo texto ')).toBe('Solo texto')
    expect(fichaDeTarjeta({ titulo: '', texto: '' })).toBe('')
    expect(fichaDeTarjeta({ titulo: 'A', campos: [{ nombre: '', valor: 'x' }, { nombre: 'Qué', valor: '' }] })).toBe('## A')
    const larga = fichaDeTarjeta('x'.repeat(2000))
    expect(larga.length).toBe(MAX_TEXTO_TARJETA)
    expect(larga.endsWith('…')).toBe(true)
    expect(fichaDeTarjeta({ titulo: '## Doble', campos: Array.from({ length: 9 }, (_, i) => ({ nombre: 'C' + i, valor: 'v' })) }).split('\n')).toHaveLength(1 + 6)
  })
})

describe('planTablero (UN TEMA = UN MARCO, con las medidas del tablero de Miro)', () => {
  const secs = [
    { titulo: 'Esperando', tarjetas: ['Una', { titulo: 'Dos', texto: 'detalle' }] },
    { titulo: 'En marcha', tarjetas: ['Tres'] },
    { titulo: 'Hecho', tarjetas: [] }
  ]

  it('un marco por sección, de izquierda a derecha desde (x, y), sin pisarse', () => {
    const p = planTablero(secs, { x: 100, y: 200 })
    expect(p.marcos.map((m) => m.nombre)).toEqual(['Esperando', 'En marcha', 'Hecho'])
    expect(p.marcos[0]).toMatchObject({ x: 100, y: 200 })
    for (let i = 1; i < p.marcos.length; i++) expect(p.marcos[i].x).toBe(p.marcos[i - 1].x + p.marcos[i - 1].w + 100)
    expect(p.marcos.every((m) => m.y === 200)).toBe(true)
    expect(p.marcos[2].h).toBeGreaterThanOrEqual(200) // vacío, pero se ve
  })

  it('las tarjetas son fichas (documentos blancos de 520 de ancho, letra de 16), caben dentro de su marco y no se pisan', () => {
    const p = planTablero(secs, { x: 0, y: 0 })
    expect(p.objetos).toHaveLength(3)
    for (const o of p.objetos) {
      expect(o.kind).toBe('text')
      expect(o.w).toBe(ANCHO_TARJETA)
      expect(o.data.documento).toBe(true)
      expect(o.data.tamano).toBe(16)
      const m = p.marcos.find((mm) => o.x >= mm.x && o.x + o.w <= mm.x + mm.w && o.y >= mm.y && o.y + o.h <= mm.y + mm.h)
      expect(m).toBeDefined()
    }
    const primeras = p.objetos.filter((o) => o.x === p.objetos[0].x)
    expect(primeras[1].y).toBe(primeras[0].y + primeras[0].h + 30) // una debajo de otra, con 30 de hueco
    expect(p.objetos[0].x - p.marcos[0].x).toBe(30) // 30 de margen a los lados
    expect(p.objetos[0].y - p.marcos[0].y).toBe(60) // 60 arriba
  })

  it('UN TEMA = UN MARCO: con muchas tarjetas el marco crece con más columnas, no se parte', () => {
    const muchas = Array.from({ length: 67 }, (_, i) => 'Tarjeta número ' + i)
    const p = planTablero([{ titulo: 'Hecho', tarjetas: muchas }], { x: 0, y: 0 })
    expect(p.marcos).toHaveLength(1)
    expect(p.objetos).toHaveLength(67)
    expect(columnasDeSeccion(1)).toBe(1)
    expect(columnasDeSeccion(8)).toBe(2)
    expect(columnasDeSeccion(20)).toBe(3)
    expect(columnasDeSeccion(67)).toBe(4)
    expect(p.marcos[0].w).toBe(4 * ANCHO_TARJETA + 3 * 30 + 60)
    expect(p.marcos[0].w).toBeGreaterThan(p.marcos[0].h / 3) // no es una tira estrecha y altísima
    expect(new Set(p.objetos.map((o) => o.x)).size).toBe(4)
    expect(planTablero([{ titulo: 'X', tarjetas: Array.from({ length: 300 }, (_, i) => 'a' + i) }], { x: 0, y: 0 }).objetos).toHaveLength(MAX_TARJETAS)
  })

  it('la letra se puede cambiar (13 a 22) y el texto de la ficha lleva el título en negrita', () => {
    const p = planTablero([{ titulo: 'Ideas', tarjetas: [{ titulo: 'Una', meta: 'hoy', texto: 'detalle' }] }], { x: 0, y: 0, tamano: 40 })
    expect(p.objetos[0].data.tamano).toBe(22)
    expect(p.objetos[0].data.texto).toBe('## Una\n_hoy_\ndetalle')
    expect(planTablero([{ titulo: 'I', tarjetas: ['a'] }], { x: 0, y: 0, tamano: 2 }).objetos[0].data.tamano).toBe(13)
  })

  it('pasa a otra fila cada «columnas» marcos y no se pisa con la de arriba', () => {
    const muchas = Array.from({ length: 5 }, (_, i) => ({ titulo: 'S' + i, tarjetas: ['x'.repeat(60 * (i + 1))] }))
    const p = planTablero(muchas, { x: 0, y: 0, columnas: 2 })
    expect(p.marcos[2].x).toBe(0)
    expect(p.marcos[4].x).toBe(0)
    expect(p.marcos[2].y).toBeGreaterThan(p.marcos[0].y)
    expect(p.marcos[1].y).toBe(p.marcos[0].y)
    expect(p.marcos[2].y).toBeGreaterThanOrEqual(Math.max(p.marcos[0].h, p.marcos[1].h) + 120)
    expect(p.alto).toBeGreaterThan(0)
  })

  it('limita las secciones y no inventa tarjetas vacías', () => {
    const p = planTablero(Array.from({ length: 30 }, (_, i) => ({ titulo: 'S' + i, tarjetas: ['a', '', { titulo: '', texto: '' }] })), { x: 0, y: 0 })
    expect(p.marcos).toHaveLength(MAX_SECCIONES)
    expect(p.objetos).toHaveLength(MAX_SECCIONES)
  })
})

describe('tarjetas uniformes (nunca notas diminutas del tamaño de su texto)', () => {
  it('todas las tarjetas de una sección miden lo mismo, al menos 200 de alto, y todas el mismo ancho', () => {
    const p = planTablero([{ titulo: 'A', tarjetas: ['corta', 'x'.repeat(300), 'otra corta'] }, { titulo: 'B', tarjetas: ['solo una'] }], { x: 0, y: 0 })
    const a = p.objetos.slice(0, 3)
    expect(new Set(a.map((o) => o.h)).size).toBe(1)
    expect(a[0].h).toBeGreaterThanOrEqual(200)
    expect(new Set(p.objetos.map((o) => o.w))).toEqual(new Set([ANCHO_TARJETA]))
    expect(p.objetos[3].h).toBeGreaterThanOrEqual(200)
  })
})

describe('planDocumentos (documentos por tema en rejilla)', () => {
  const docs = [1, 2, 3, 4, 5].map((n) => ({ titulo: 'Tema ' + n, contenido: '- ' + 'punto largo '.repeat(n * 4) }))
  it('todos del mismo ancho, en columnas alineadas por arriba y con la misma altura dentro de cada fila', () => {
    const p = planDocumentos(docs, { x: 100, y: 50, columnas: 3, w: 500 })
    expect(p.docs).toHaveLength(5)
    expect(new Set(p.docs.map((d) => d.w))).toEqual(new Set([500]))
    expect(p.docs.slice(0, 3).map((d) => d.x)).toEqual([100, 640, 1180])
    expect(new Set(p.docs.slice(0, 3).map((d) => d.y))).toEqual(new Set([50]))
    expect(new Set(p.docs.slice(0, 3).map((d) => d.h)).size).toBe(1)
    expect(p.docs[3].y).toBeGreaterThan(p.docs[0].y + p.docs[0].h) // otra fila debajo, sin pisar
    expect(p.docs[3].x).toBe(100)
    expect(p.docs[0].texto.startsWith('# Tema 1\n\n- punto')).toBe(true)
  })
  it('modo fichas: una por cosa, TODAS del mismo ancho y alto (aunque el texto sea distinto), 3 por fila y hasta 40', () => {
    const p = planDocumentos(docs, { x: 0, y: 0, fichas: true })
    expect(new Set(p.docs.map((d) => d.w))).toEqual(new Set([540]))
    expect(new Set(p.docs.map((d) => d.h)).size).toBe(1)
    expect(p.docs[0].h).toBeGreaterThanOrEqual(390)
    expect(p.docs.slice(0, 3).map((d) => d.x)).toEqual([0, 600, 1200])
    expect(p.docs[3].x).toBe(0)
    expect(planDocumentos(Array.from({ length: 60 }, () => docs[0]), { x: 0, y: 0, fichas: true, columnas: 99 }).docs).toHaveLength(40)
  })
  it('limita columnas (1 a 4), ancho (360 a 1100) y número de documentos (12)', () => {
    expect(planDocumentos(docs, { x: 0, y: 0, columnas: 99, w: 5 }).docs.map((d) => d.w)[0]).toBe(360)
    expect(planDocumentos(docs, { x: 0, y: 0, columnas: 99 }).docs.filter((d) => d.y === 0)).toHaveLength(4)
    expect(planDocumentos(Array.from({ length: 30 }, () => docs[0]), { x: 0, y: 0 }).docs).toHaveLength(12)
  })
})

describe('huecoParaTarjeta (añadir una ficha a un marco que ya existe)', () => {
  const plan = planTablero([{ titulo: 'Hecho', tarjetas: ['a', 'b', 'c'] }], { x: 0, y: 0 })
  const marco = plan.marcos[0]
  const dentro = plan.objetos.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))

  it('la nueva mide lo mismo que las demás y va en el primer hueco libre, sin pisar a ninguna', () => {
    const r = huecoParaTarjeta(marco, dentro, [], 100)
    expect(r.tarjeta.w).toBe(dentro[0].w)
    expect(r.tarjeta.h).toBe(dentro[0].h)
    expect(r.tarjeta.x).toBe(marco.x + 30)
    expect(r.tarjeta.y).toBe(dentro[2].y + dentro[2].h + 30) // una columna: debajo de la última
    expect(r.marco.h).toBeGreaterThanOrEqual(r.tarjeta.y + r.tarjeta.h + 30 - marco.y) // el marco crece para que quepa
  })

  it('cuando ya hay más de 4, el marco se ensancha con otra columna si a la derecha no hay nada', () => {
    const cinco = planTablero([{ titulo: 'Hecho', tarjetas: ['a', 'b', 'c', 'd'] }], { x: 0, y: 0 })
    const d = cinco.objetos.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))
    const r = huecoParaTarjeta(cinco.marcos[0], d, [], 100)
    expect(r.marco.w).toBe(2 * ANCHO_TARJETA + 30 + 60)
    expect(r.tarjeta.x).toBe(30 + ANCHO_TARJETA + 30)
    expect(r.tarjeta.y).toBe(60)
  })

  it('si a la derecha hay otro marco no lo invade: crece hacia abajo', () => {
    const cinco = planTablero([{ titulo: 'Hecho', tarjetas: ['a', 'b', 'c', 'd'] }], { x: 0, y: 0 })
    const d = cinco.objetos.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }))
    const vecino = { x: cinco.marcos[0].w + 100, y: 0, w: 600, h: 400 }
    const r = huecoParaTarjeta(cinco.marcos[0], d, [vecino], 100)
    expect(r.marco.w).toBe(cinco.marcos[0].w)
    expect(r.tarjeta.x).toBe(30)
    expect(r.tarjeta.y).toBeGreaterThan(d[3].y)
  })

  it('en un marco vacío usa las medidas de siempre', () => {
    const r = huecoParaTarjeta({ x: 100, y: 100, w: 300, h: 200 }, [], [], 80)
    expect(r.tarjeta).toMatchObject({ x: 130, y: 160, w: ANCHO_TARJETA, h: 200 })
    expect(r.marco.w).toBeGreaterThanOrEqual(ANCHO_TARJETA + 60)
  })
})

describe('fusionarConPrevios (ordenar lo que ya hay: un tema = un marco)', () => {
  const obj = (id: string, kind: string, x: number, y: number, data: Record<string, unknown>) => ({ id, kind, x, y, w: 200, h: 100, data })
  it('junta «Ideas (1/2)» e «Ideas (2/2)» en la sección «Ideas», sin repetir lo que ya está y sin perder lo demás', () => {
    expect(temaDeMarco('Ideas (2/2)')).toBe('ideas')
    expect(temaDeMarco('  HÉCHO ')).toBe('hecho')
    const marcos = [
      { id: 'a', nombre: 'Ideas (1/2)', x: 0, y: 100, w: 400, h: 400 },
      { id: 'b', nombre: 'Ideas (2/2)', x: 500, y: 50, w: 400, h: 400 },
      { id: 'c', nombre: 'Otra cosa', x: 1000, y: 0, w: 400, h: 400 }
    ]
    const objetos = [
      obj('n1', 'stickyNote', 10, 150, { texto: 'Probar reels\nPendiente' }),
      obj('n2', 'stickyNote', 510, 100, { texto: 'Cristal líquido' }),
      obj('n3', 'stickyNote', 1010, 50, { texto: 'No es de ideas' })
    ]
    const r = fusionarConPrevios([{ titulo: 'Ideas', tarjetas: [{ titulo: 'Probar reels', texto: 'con ver_video' }] }], marcos, objetos)
    expect(r.borrarMarcos.sort()).toEqual(['a', 'b'])
    expect(r.borrarObjetos.sort()).toEqual(['n1', 'n2'])
    expect(r.origen).toEqual({ x: 500, y: 50 })
    expect(r.secciones[0].tarjetas).toEqual([{ titulo: 'Probar reels', texto: 'con ver_video' }, 'Cristal líquido'])
    expect(r.añadidas).toBe(1)
  })
  it('un marco con una imagen dentro no se toca, y sin marcos previos no cambia nada', () => {
    const marcos = [{ id: 'a', nombre: 'Hecho', x: 0, y: 0, w: 400, h: 400 }]
    const r = fusionarConPrevios([{ titulo: 'Hecho', tarjetas: ['x'] }], marcos, [obj('img', 'image', 10, 10, {}), obj('n', 'stickyNote', 10, 200, { texto: 'y' })])
    expect(r.borrarMarcos).toEqual([])
    expect(r.borrarObjetos).toEqual([])
    expect(r.origen).toBeNull()
    expect(fusionarConPrevios([{ titulo: 'Nuevo', tarjetas: ['x'] }], [], []).secciones[0].tarjetas).toEqual(['x'])
  })
})
