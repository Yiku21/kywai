import { describe, expect, it } from 'vitest'
import type { PizarraItem, PizarraMarco } from '@shared/pizarraItems'
import { SUGERENCIAS, huecoLibre, promptAsistente } from './pizarraAsistente'

const obj = (id: string, x: number, y: number, w = 200, h = 100): PizarraItem => ({
  id, kind: 'stickyNote', x, y, w, h, rotation: 0, z: 1, locked: false, data: {}, creadoPor: 'a', creado: 1, actualizado: 1
})

describe('pizarraAsistente', () => {
  it('hay sugerencias con texto y petición', () => {
    expect(SUGERENCIAS.length).toBeGreaterThanOrEqual(5)
    for (const s of SUGERENCIAS) {
      expect(s.texto().length, s.id).toBeGreaterThan(3)
      expect(s.peticion().length, s.id).toBeGreaterThan(8)
    }
    expect(new Set(SUGERENCIAS.map((s) => s.id)).size).toBe(SUGERENCIAS.length)
  })

  it('el hueco libre: centro de la vista si está vacía, y a la derecha de todo si no', () => {
    expect(huecoLibre([], [], { x: 500, y: 400 })).toEqual({ x: 300, y: 250 })
    const m: PizarraMarco = { id: 'm', nombre: 'M', x: 0, y: -50, w: 600, h: 300, orden: 1 }
    expect(huecoLibre([obj('a', 0, 0)], [m], { x: 0, y: 0 })).toEqual({ x: 720, y: -50 })
  })

  it('la petición lleva la pizarra, el contexto y le dice al agente que escriba sin pedir permiso', () => {
    const p = promptAsistente({ nombre: 'Plan', id: 'abc123def456', peticion: ' Haz un diagrama de ganancias ', items: [obj('a', 0, 0), obj('b', 300, 0)], marcos: [], seleccion: ['a'], centro: { x: 100, y: 50 }, soloLeer: false })
    expect(p).toContain('«Plan» (ID abc123def456)')
    expect(p).toContain('Haz un diagrama de ganancias')
    expect(p).toContain('2 objeto(s) y 0 marco(s)')
    expect(p).toContain('centrada en (100, 50)')
    expect(p).toContain('[a]')
    expect(p).toContain('sin pedirme permiso')
    expect(p).toContain('colab_objetos_crear')
    // El hueco: a la derecha de lo que hay (500 de ancho total + 120).
    expect(p).toContain('empieza en (620, 0)')
  })

  it('con solo lectura el agente solo puede leer y contestar', () => {
    const p = promptAsistente({ nombre: 'P', id: 'abc123def456', peticion: 'Resume', items: [], marcos: [], seleccion: [], centro: { x: 0, y: 0 }, soloLeer: true })
    expect(p).toContain('solo de lectura')
    expect(p).not.toContain('sin pedirme permiso')
  })
})
