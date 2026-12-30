import { describe, expect, it } from 'vitest'
import { categoriesOf, categoryCounts, compactCount, featured, fromMcp, fromPlugin, fromSkill, githubRepo, sortStore, uniqueItems } from './storeItems'

const skill = (name: string, stars?: number, verified = false) => ({ ...fromSkill({ source: `o/${name}`, skillId: name, name, installs: 0, verified }), stars })

describe('tienda', () => {
  it('saca el repositorio de GitHub de un enlace', () => {
    expect(githubRepo('https://github.com/Obra/Superpowers/tree/main')).toBe('obra/superpowers')
    expect(githubRepo('https://example.com')).toBeUndefined()
  })

  it('una extensión con claves obligatorias no se instala con un botón', () => {
    const base = { name: 'a/b', title: 'B', description: '', version: '1', verified: true, kind: 'stdio' as const, install: { id: 'b', transport: 'stdio' as const, command: 'npx' }, needsEdit: false }
    expect(fromMcp({ ...base, keys: [] }).oneClick).toBe(true)
    expect(fromMcp({ ...base, keys: [{ name: 'K', description: '', required: true, secret: true }] }).oneClick).toBe(false)
    expect(fromPlugin({ name: 'p', title: 'P', description: '', marketplace: 'x/y', verified: false, source: null }).oneClick).toBe(false)
  })

  it('ordena por estrellas, por nombre y destacados (oficiales primero)', () => {
    const list = [skill('b', 10), skill('a', 500), skill('c', undefined, true)]
    expect(sortStore(list, 'stars').map((i) => i.name)).toEqual(['a', 'b', 'c'])
    expect(sortStore(list, 'name').map((i) => i.name)).toEqual(['a', 'b', 'c'])
    expect(sortStore(list, 'featured').map((i) => i.name)).toEqual(['c', 'a', 'b'])
    expect(featured(list, 1).map((i) => i.name)).toEqual(['a'])
    expect(uniqueItems([...list, list[0]])).toHaveLength(3)
    expect(compactCount(12_345)).toBe('12 k')
    expect(compactCount(1_500)).toBe('1.5 k')
  })

  it('clasifica por áreas y ordena por lo más reciente', () => {
    expect(categoriesOf({ name: 'Playwright', description: 'Drive a real browser: click and take screenshots.' })).toContain('web')
    expect(categoriesOf({ name: 'seo-audit', description: 'Audit a site for search' })).toEqual(['marketing'])
    expect(categoriesOf({ name: 'Guide', description: 'building houses' })).not.toContain('design')
    expect(categoriesOf({ name: 'x', description: '', tags: ['Sales'] })).toEqual(['sales'])
    const list = [{ ...skill('viejo', 5), pushedAt: 1 }, { ...skill('nuevo', 1), pushedAt: 9 }]
    expect(sortStore(list, 'recent').map((i) => i.name)).toEqual(['nuevo', 'viejo'])
    expect(categoryCounts([{ ...skill('a'), description: 'pdf tools' }, { ...skill('b'), description: 'word and pdf' }])[0]).toEqual({ id: 'docs', n: 2 })
  })
})
