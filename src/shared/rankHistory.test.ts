import { describe, expect, it } from 'vitest'
import { CHUNK_CHARS, MAX_CHUNKS, chunkText, countStem, fold, fuseRanks, wordScores, wordsOf } from './rankHistory'

describe('ordenar el historial por relevancia', () => {
  it('un texto corto queda entero y uno largo se parte sin perder nada ni cortar palabras', () => {
    expect(chunkText('hola')).toEqual(['hola'])
    const words = Array.from({ length: 600 }, (_, i) => `palabra${i}`)
    const chunks = chunkText(words.join(' '))
    expect(chunks.length).toBeGreaterThan(5)
    expect(chunks.every((c) => c.length <= CHUNK_CHARS)).toBe(true)
    const seen = new Set(chunks.flatMap((c) => c.split(' ')))
    expect(words.every((w) => seen.has(w))).toBe(true)
    expect(seen.size).toBe(words.length)
  })
  it('termina con textos sin espacios y no pasa del máximo', () => {
    expect(chunkText('x'.repeat(CHUNK_CHARS * 3)).join('')).toBe('x'.repeat(CHUNK_CHARS * 3))
    expect(chunkText('x'.repeat(CHUNK_CHARS * 100))).toHaveLength(MAX_CHUNKS)
  })
  it('compara palabras sin tildes, plurales ni conjugación, y sin las vacías', () => {
    expect(wordsOf('¿Cómo cobramos las suscripciones?')).toEqual(wordsOf('cobrar suscripcion'))
    expect(wordsOf('el de la')).toEqual([])
    expect(wordsOf('v1.0 qwen3')).toEqual(['v1', 'qwen3'])
    expect(wordsOf('搜索聊天')).toEqual(['搜索', '索聊', '聊天'])
  })
  it('cuenta igual que separando todas las palabras', () => {
    const text = 'Cobramos y cobraremos: el cobro, los cobros; recobrar no. COBRANDO, 搜索聊天搜索'
    for (const t of new Set(wordsOf(text))) expect([t, countStem(fold(text), t)]).toEqual([t, wordsOf(text).filter((w) => w === t).length])
  })
  it('pesa más la palabra rara, y una corriente suelta no basta', () => {
    const chunks = ['el agente revisa la factura', 'el agente escribe', 'el agente mira', 'el agente lee', 'el agente duerme']
    const s = wordScores(wordsOf('factura del agente'), chunks, 5, 20)
    expect(s[0]).toBeGreaterThan(0)
    expect(s.slice(1)).toEqual([0, 0, 0, 0])
  })
  it('junta órdenes: lo que sale arriba en los dos va primero', () => {
    expect(fuseRanks([[1, 2, 3], [2, 4]])[0]).toBe(2)
    expect(fuseRanks([[], []])).toEqual([])
  })
})
