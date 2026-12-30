import { describe, expect, it } from 'vitest'
import { visibleEntries, type MenuEntry } from './ContextMenu'

const a = (id: string, more = false): MenuEntry => ({ id, label: id, more })

describe('menú con «Más opciones» (ley de Hick)', () => {
  const items: MenuEntry[] = [a('pin'), a('rename'), a('window', true), a('fork', true), a('move'), a('session', true), 'sep', a('delete')]

  it('recoge las que se usan poco en una sola fila, en el sitio de la primera', () => {
    const ids = visibleEntries(items, false).map((x) => (typeof x === 'string' ? x : x.id))
    expect(ids).toEqual(['pin', 'rename', 'more', 'move', 'sep', 'delete'])
  })

  it('al pulsar «Más opciones» salen todas', () => {
    expect(visibleEntries(items, true)).toHaveLength(items.length)
  })

  it('con una sola poco usada no hace falta recoger nada', () => {
    const one: MenuEntry[] = [a('pin'), a('fork', true), 'sep', a('delete')]
    expect(visibleEntries(one, false)).toEqual(one)
  })

  it('sin separadores repetidos ni en los bordes', () => {
    const odd: MenuEntry[] = [a('x', true), 'sep', a('y', true), 'sep', a('z')]
    expect(visibleEntries(odd, false).map((x) => (typeof x === 'string' ? x : x.id))).toEqual(['more', 'sep', 'z'])
  })
})
