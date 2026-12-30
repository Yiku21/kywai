import { describe, expect, it } from 'vitest'
import { checkLyricsQuery, fromYtmrsLyrics, lineAt, parseLrc, simpleTitle, spacedWords, timedWords, wordProgress } from './lyrics'

describe('letras', () => {
  it('lee el formato LRC, también con varias marcas y marcas por palabra', () => {
    const lines = parseLrc('[ar:Alguien]\n[00:12.34] Hola\n[00:05.00][01:00.5]Estribillo\n[00:20.00] <00:20.10>Pala<00:20.50>bra\nsin marca')
    expect(lines).toEqual([
      { ms: 5000, text: 'Estribillo' },
      { ms: 12340, text: 'Hola' },
      {
        ms: 20000,
        text: 'Palabra',
        words: [
          { ms: 20100, endMs: 20500, text: 'Pala' },
          { ms: 20500, endMs: 21100, text: 'bra' }
        ]
      },
      { ms: 60500, text: 'Estribillo' }
    ])
  })

  it('guarda el tiempo de cada palabra del LRC mejorado', () => {
    const [line] = parseLrc('[00:01.00]<00:01.00>Hola <00:01.40>mundo <00:02.00>')
    expect(line.text).toBe('Hola mundo')
    expect(line.words).toEqual([
      { ms: 1000, endMs: 1400, text: 'Hola ' },
      { ms: 1400, endMs: 2000, text: 'mundo' }
    ])
  })

  it('encuentra la línea que suena', () => {
    const lines = parseLrc('[00:01.00]a\n[00:05.00]b\n[00:09.00]c')
    expect(lineAt(lines, 0)).toBe(-1)
    expect(lineAt(lines, 1000)).toBe(0)
    expect(lineAt(lines, 7000)).toBe(1)
    expect(lineAt(lines, 99_000)).toBe(2)
  })

  it('reparte una línea sin marcas de palabra a lo largo de su tiempo, sin pasar a la siguiente', () => {
    const lines = parseLrc('[00:10.00]Uno dos tres\n[00:12.00]Siguiente')
    const words = timedWords(lines, 0)
    expect(words.map((w) => w.text)).toEqual(['Uno ', 'dos ', 'tres'])
    expect(words[0].ms).toBe(10_000)
    expect(words[2].endMs).toBeLessThanOrEqual(12_000)
    expect(words[1].ms).toBe(words[0].endMs)
    // Antes de una pausa larga no se estira hasta la siguiente línea.
    const gap = parseLrc('[00:10.00]Hola\n[01:10.00]Luego')
    expect(timedWords(gap, 0)[0].endMs - 10_000).toBeLessThan(7000)
    expect(timedWords(lines, 5)).toEqual([])
  })

  it('dice cuánto se ha cantado de una palabra', () => {
    const w = { ms: 1000, endMs: 2000, text: 'hola' }
    expect(wordProgress(w, 500)).toBe(0)
    expect(wordProgress(w, 1500)).toBe(0.5)
    expect(wordProgress(w, 3000)).toBe(1)
  })

  it('comprueba lo que se busca', () => {
    expect(checkLyricsQuery({ title: ' Espresso ', artist: 'Sabrina Carpenter', durationS: 175.4 })).toEqual({ title: 'Espresso', artist: 'Sabrina Carpenter', album: undefined, durationS: 175 })
    expect(checkLyricsQuery({ title: 'x', artist: 'y', translateTo: 'fr-FR' })?.translateTo).toBe('fr')
    expect(checkLyricsQuery({ title: 'x', artist: 'y', translateTo: 'xx' })?.translateTo).toBeUndefined()
    expect(checkLyricsQuery({ title: '', artist: 'x' })).toBeNull()
    expect(checkLyricsQuery({ title: 'x'.repeat(400), artist: 'x' })).toBeNull()
  })

  it('quita los añadidos del título para buscar', () => {
    expect(simpleTitle('Espresso (Official Video)')).toBe('Espresso')
    expect(simpleTitle('Let It Be - Remastered 2009')).toBe('Let It Be')
    expect(simpleTitle('Canción (feat. Otra)')).toBe('Canción (feat. Otra)')
  })

  it('lee la letra que pasa ytm-rs: palabras, traducción y sin coros ni huecos', () => {
    const l = fromYtmrsLyrics({
      video_id: 'dQw4w9WgXcQ',
      source: 'Musixmatch',
      sync: 'word',
      lines: [
        { start: 3000, dur: 1000, text: 'Dos', parts: [], translation: 'Two' },
        { start: 1000, dur: 1500, text: 'Hola mundo', parts: [{ start: 1000, dur: 500, text: 'Hola ' }, { start: 1500, dur: 900, text: 'mundo' }, { start: 1500, dur: 900, text: '(eco)', bg: true }], translation: 'Hello world', roman: null },
        { start: 2600, dur: 300, text: '', instrumental: true },
        { start: 'mal', text: 'x' }
      ]
    })
    expect(l).toEqual({
      found: true,
      synced: [
        { ms: 1000, endMs: 2500, text: 'Hola mundo', words: [{ ms: 1000, endMs: 1500, text: 'Hola ' }, { ms: 1500, endMs: 2400, text: 'mundo' }], translation: 'Hello world' },
        { ms: 3000, endMs: 4000, text: 'Dos', translation: 'Two' }
      ],
      plain: null,
      source: 'ytmrs',
      provider: 'Musixmatch',
      translated: true
    })
    expect(fromYtmrsLyrics({ lines: [] })).toBeNull()
    expect(fromYtmrsLyrics(null)).toBeNull()
    expect(fromYtmrsLyrics({ sync: 'plain', lines: [{ start: 0, text: 'a' }, { start: 0, text: 'b' }] })).toMatchObject({ synced: null, plain: 'a\nb' })
  })

  it('las palabras sin espacio de ytm-rs recuperan los de la línea (no salen pegadas)', () => {
    const words = ['The', 'scars', 'of', 'your', 'love,', 'they'].map((text, i) => ({ ms: i * 100, endMs: i * 100 + 100, text }))
    const line = { ms: 0, text: 'The scars of your love, they', words }
    expect(timedWords([line], 0).map((w) => w.text).join('')).toBe('The scars of your love, they')
    // Si ya traen su espacio, no se tocan; una palabra que no está en la línea se deja como venía.
    const ok = [{ ms: 0, endMs: 1, text: 'Hola ' }, { ms: 1, endMs: 2, text: 'mundo' }]
    expect(spacedWords(ok, 'Hola mundo')).toEqual(ok)
    expect(spacedWords([{ ms: 0, endMs: 1, text: 'xyz' }], 'Hola').map((w) => w.text)).toEqual(['xyz'])
  })
})
