import { describe, expect, it } from 'vitest'
import type { MemoryEntry } from '@shared/types'
import { enEntregas, losQueNombra, memoriaDelChat, piezaDe, sinRastro, sumarRastro } from './rastroDeChat'

describe('qué es de cada chat', () => {
  it('recoge lo que nombra una conversación', () => {
    const r = sumarRastro(
      { messages: [{ id: 'm1', runId: 'r1', attachments: [{ id: 'a1', relPath: 'attachments/a1.png' }], artifactIds: ['f1'], variants: [{ artifactIds: ['f0'] }], steps: [{ relPath: 'avances/x.png' }] }], tasks: [{ id: 't1', runId: 'r2' }] },
      sinRastro()
    )
    expect({ a: [...r.artifacts].sort(), t: [...r.tasks], r: [...r.runs].sort(), at: [...r.attachments], av: [...r.avances] }).toEqual({ a: ['f0', 'f1'], t: ['t1'], r: ['r1', 'r2'], at: ['a1'], av: ['avances/x.png'] })
  })

  it('una web es una pieza; un archivo suelto, él mismo', () => {
    expect(piezaDe('artifacts/web/js/a.js')).toBe('artifacts/web')
    expect(piezaDe('.ai-cowork\\entregables\\web\\a.js')).toBe('.ai-cowork/entregables/web')
    expect(piezaDe('artifacts/NOTAS.md')).toBe('artifacts/NOTAS.md')
    expect(piezaDe('attachments/a/b.png')).toBe('attachments/a/b.png')
    expect(enEntregas('artifacts/x')).toBe(true)
    expect(enEntregas('src/x')).toBe(false)
  })

  const cafe = [{ relPath: 'artifacts/mi-rico-cafe-landing.html' }, { relPath: 'artifacts/portada.png' }, { relPath: 'artifacts/web/index.html' }]
  it('pedir una web nueva no saca la de otro chat; nombrarla, sí', () => {
    expect(losQueNombra(cafe, 'Hazme una landing con portada para la web de una floristería')).toEqual([])
    expect(losQueNombra(cafe, 'Prepara un café para el proyecto')).toEqual([])
    expect(losQueNombra(cafe, 'Cambia el color de Mi Rico Café')).toEqual([cafe[0]])
    expect(losQueNombra(cafe, 'Usa portada.png')).toEqual([cafe[1]])
    expect(losQueNombra(cafe, 'Sigue con la web que hicimos en el otro chat')).toEqual(cafe)
  })

  it('los resúmenes de otros chats no van; las decisiones, sí', () => {
    const e = (id: string, text: string, taskId?: string, taskTitle?: string) => ({ id, text, taskId, taskTitle, kind: 'fact', by: 'claude', createdAt: 1 }) as unknown as MemoryEntry
    const all = [e('m1', 'Hecho en «Web de Mi Rico Café»: portada', 't1', 'Web de Mi Rico Café'), e('m2', 'Los precios van en dólares', 't1'), e('m3', 'Hecho en «Floristería»: textos', 't2', 'Floristería')]
    const ids = (about: string) => memoriaDelChat(all, { tasks: new Set(['t2']) }, about).map((x) => x.id)
    expect(ids('Haz la web de la tienda')).toEqual(['m2', 'm3'])
    expect(ids('Sigue con Mi Rico Café')).toEqual(['m1', 'm2', 'm3'])
  })
})
