import { describe, expect, it } from 'vitest'
import { EMOJIS, PACKS_PEGATINAS, buscarEmojis, buscarPacks } from './pizarraEmojis'

describe('pizarraEmojis', () => {
  it('sin búsqueda sale todo, agrupado', () => {
    expect(buscarEmojis('').length).toBe(EMOJIS.length)
    expect(buscarPacks('')).toEqual(PACKS_PEGATINAS)
  })

  it('se encuentra por palabra, sin acentos ni mayúsculas', () => {
    expect(buscarEmojis('CORAZÓN'.replace('Ó', 'O')).flatMap((g) => g.lista.map((x) => x.e))).toContain('❤️')
    expect(buscarEmojis('idea').flatMap((g) => g.lista.map((x) => x.e))).toEqual(['💡'])
    expect(buscarEmojis('xyzzy')).toEqual([])
  })

  it('también se encuentra pegando el propio emoji', () => {
    expect(buscarEmojis('🚀').flatMap((g) => g.lista.map((x) => x.e))).toEqual(['🚀'])
  })

  it('los packs se buscan por su nombre o por un emoji que llevan', () => {
    expect(buscarPacks('trabajo').map((p) => p.id)).toEqual(['trabajo'])
    expect(buscarPacks('cohete').map((p) => p.id)).toContain('trabajo')
    expect(buscarPacks('zzz')).toEqual([])
  })
})
