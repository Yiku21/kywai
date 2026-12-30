import { describe, expect, it } from 'vitest'
import { PIZARRA_TIPOS } from '@shared/pizarraItems'
import type { PizarraItem } from '@shared/pizarraItems'
import { CATEGORIAS, PLANTILLAS, PLANTILLAS_RAPIDAS, borrarMiPlantilla, buscarPlantillas, centrarPlano, guardarMiPlantilla, leerMisPlantillas, planoDeMia, plantillaPorId } from './pizarraPlantillas'
import { cajaDeTodos } from './pizarraSeleccion'

describe('pizarraPlantillas', () => {
  it('todas las plantillas dan objetos o marcos válidos', () => {
    for (const p of PLANTILLAS) {
      const plano = p.construir('ana')
      expect(plano.items.length + plano.marcos.length, p.id).toBeGreaterThan(0)
      for (const i of plano.items) {
        expect(PIZARRA_TIPOS, `${p.id}: ${i.kind}`).toContain(i.kind)
        for (const n of [i.x, i.y, i.w, i.h]) expect(Number.isFinite(n), p.id).toBe(true)
        expect(i.creadoPor).toBe('ana')
      }
      for (const m of plano.marcos) expect(m.w > 0 && m.h > 0 && m.nombre.length > 0, p.id).toBe(true)
    }
  })

  it('los ids son únicos, tienen categoría conocida y las rápidas existen', () => {
    expect(new Set(PLANTILLAS.map((p) => p.id)).size).toBe(PLANTILLAS.length)
    const cats = CATEGORIAS.map((c) => c.id)
    for (const p of PLANTILLAS) expect(cats).toContain(p.categoria)
    for (const id of PLANTILLAS_RAPIDAS) expect(plantillaPorId(id), id).toBeDefined()
  })

  it('la matriz son cuatro marcos y la tabla, una tabla con cabecera', () => {
    expect(plantillaPorId('matriz')!.construir('a').marcos.map((m) => m.nombre)).toEqual(['Hacer ya', 'Planificar', 'Delegar', 'Eliminar'])
    const t = plantillaPorId('tabla')!.construir('a').items[0]
    expect(t.kind).toBe('table')
    expect((t.data.celdas as string[][])[0]).toEqual(['Columna 1', 'Columna 2', 'Columna 3', 'Columna 4'])
    expect(plantillaPorId('diapositivas')!.construir('a').marcos.length).toBe(3)
  })

  it('buscar ignora mayúsculas y acentos y filtra por categoría', () => {
    expect(buscarPlantillas('RETROSPECTIVA').map((p) => p.id)).toContain('retro')
    expect(buscarPlantillas('linea de tiempo').map((p) => p.id)).toContain('linea')
    expect(buscarPlantillas('').length).toBe(PLANTILLAS.length)
    expect(buscarPlantillas('', 'diagramas').every((p) => p.categoria === 'diagramas')).toBe(true)
    expect(buscarPlantillas('zzzz-nada')).toEqual([])
  })

  it('centrar deja el plano con su centro donde se pide', () => {
    const plano = centrarPlano(plantillaPorId('dafo')!.construir('a'), { x: 1000, y: 500 })
    const caja = cajaDeTodos([...plano.items, ...plano.marcos])!
    expect(Math.abs(caja.x + caja.w / 2 - 1000)).toBeLessThan(2)
    expect(Math.abs(caja.y + caja.h / 2 - 500)).toBeLessThan(2)
  })
})

describe('mis plantillas', () => {
  const it0 = (id: string, kind: PizarraItem['kind'], z: number, data: Record<string, unknown> = {}): PizarraItem => ({
    id, kind, x: 100 + z, y: 50, w: 200, h: 100, rotation: 0, z, locked: false, data, creadoPor: 'ana', creado: 1, actualizado: 1
  })

  it('guardar deja una plantilla sin imágenes ni archivos, en orden de apilamiento, y se lee de nuevo', () => {
    window.localStorage.clear()
    const g = guardarMiPlantilla('  Mi plan  ', [it0('b', 'stickyNote', 2, { texto: 'B' }), it0('a', 'stickyNote', 1, { texto: 'A' }), it0('i', 'image', 3, { src: 'x' }), it0('f', 'file', 4, { src: 'y' })], [{ id: 'm', nombre: 'Marco', x: 0, y: 0, w: 300, h: 200, orden: 1 }])
    expect(g?.nombre).toBe('Mi plan')
    const l = leerMisPlantillas()
    expect(l.length).toBe(1)
    expect(l[0].items.map((i) => i.data.texto)).toEqual(['A', 'B'])
    expect(l[0].marcos).toEqual([{ nombre: 'Marco', x: 0, y: 0, w: 300, h: 200 }])
    expect(JSON.stringify(l[0])).not.toContain('"id":"a"')
  })

  it('sin nada que guardar no guarda; el nombre vacío pone «Mi plantilla»', () => {
    window.localStorage.clear()
    expect(guardarMiPlantilla('x', [it0('i', 'image', 1)], [])).toBeNull()
    expect(leerMisPlantillas()).toEqual([])
    expect(guardarMiPlantilla('', [it0('a', 'text', 1)], [])?.nombre).toBe('Mi plantilla')
  })

  it('las más nuevas van primero, hay tope de 20 y se pueden borrar', () => {
    window.localStorage.clear()
    for (let i = 0; i < 22; i++) guardarMiPlantilla('P' + i, [it0('a', 'text', 1)], [])
    const l = leerMisPlantillas()
    expect(l.length).toBe(20)
    expect(l[0].nombre).toBe('P21')
    borrarMiPlantilla(l[0].id)
    expect(leerMisPlantillas().length).toBe(19)
  })

  it('al ponerla, los objetos llevan el autor de quien la pone', () => {
    window.localStorage.clear()
    const g = guardarMiPlantilla('P', [it0('a', 'text', 1)], [])!
    expect(planoDeMia(g, 'luis').items[0].creadoPor).toBe('luis')
  })

  it('un contenido roto en el almacenamiento no rompe nada', () => {
    window.localStorage.setItem('kywai.pizarra.misPlantillas', '{no es json')
    expect(leerMisPlantillas()).toEqual([])
    window.localStorage.setItem('kywai.pizarra.misPlantillas', '[1,{"id":"a"}]')
    expect(leerMisPlantillas()).toEqual([])
  })
})
