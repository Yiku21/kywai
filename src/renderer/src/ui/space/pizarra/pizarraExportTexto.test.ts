import { describe, expect, it } from 'vitest'
import type { PizarraItem, PizarraMarco } from '@shared/pizarraItems'
import { PIZARRA_AJUSTES_BASE } from '@shared/pizarraItems'
import { aJSON, aMarkdown } from './pizarraExportTexto'

const obj = (id: string, kind: PizarraItem['kind'], x: number, y: number, data: Record<string, unknown>, w = 100, h = 60): PizarraItem => ({
  id, kind, x, y, w, h, rotation: 0, z: 1, locked: false, data, creadoPor: 'ana', creado: 1, actualizado: 1
})
const marco = (nombre: string, x: number, y: number, w: number, h: number, orden: number): PizarraMarco => ({ id: nombre, nombre, x, y, w, h, orden })
const textos = { fuera: 'Fuera de los marcos', comentarios: 'Comentarios', resuelto: 'resuelto' }

describe('pizarraExportTexto', () => {
  it('Markdown: título, una sección por marco y lo demás aparte, en orden de lectura', () => {
    const md = aMarkdown({
      nombre: 'Mi plan',
      textos,
      marcos: [marco('Por hacer', 0, 0, 300, 300, 1), marco('Hecho', 400, 0, 300, 300, 2)],
      items: [
        obj('a', 'stickyNote', 10, 200, { texto: 'Segundo' }),
        obj('b', 'stickyNote', 10, 10, { texto: 'Primero' }),
        obj('c', 'stickyNote', 420, 10, { texto: 'Listo' }),
        obj('d', 'text', 900, 900, { texto: 'Suelto' })
      ]
    })
    expect(md).toBe('# Mi plan\n\n## Por hacer\n\n- Primero\n\n- Segundo\n\n## Hecho\n\n- Listo\n\n## Fuera de los marcos\n\nSuelto\n')
  })

  it('Markdown: tablas, listas y archivos', () => {
    const md = aMarkdown({
      nombre: 'X',
      textos,
      marcos: [],
      items: [
        obj('t', 'table', 0, 0, { celdas: [['A', 'B'], ['1', '2|3']] }),
        obj('l', 'list', 0, 100, { filas: ['uno', 'dos'] }),
        obj('f', 'file', 0, 200, { nombre: 'plan.pdf' })
      ]
    })
    expect(md).toContain('| A | B |\n| --- | --- |\n| 1 | 2\\|3 |')
    expect(md).toContain('- uno\n- dos')
    expect(md).toContain('- [plan.pdf]')
  })

  it('Markdown: los comentarios salen con su autor, sus respuestas y si están resueltos', () => {
    const md = aMarkdown({
      nombre: 'X',
      textos,
      marcos: [],
      items: [],
      nombreDe: (u) => (u === 'ana' ? 'Ana' : 'Luis'),
      comentarios: [{ id: 'c', objeto: '', x: 0, y: 0, autor: 'ana', texto: '¿Seguimos?', creado: 1, resuelto: true, respuestas: [{ autor: 'luis', texto: 'Sí', creado: 2 }] }]
    })
    expect(md).toContain('## Comentarios')
    expect(md).toContain('- **Ana:** ¿Seguimos? _(resuelto)_')
    expect(md).toContain('  - **Luis:** Sí')
  })

  it('JSON: lleva el formato, el nombre y todo el contenido', () => {
    const j = JSON.parse(aJSON({ nombre: 'P', items: [obj('a', 'text', 0, 0, { texto: 'hola' })], marcos: [], comentarios: [], votos: [], reacciones: [], ajustes: PIZARRA_AJUSTES_BASE }))
    expect(j.formato).toBe('kywai-colab')
    expect(j.version).toBe(1)
    expect(j.nombre).toBe('P')
    expect(j.objetos[0].data.texto).toBe('hola')
    expect(typeof j.exportado).toBe('string')
  })
})
