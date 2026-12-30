// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseGoogle, parseUnison, translateLines } from './lyricsTranslate'

afterEach(() => vi.unstubAllGlobals())

describe('traducir la letra', () => {
  it('lee lo que contesta Unison', () => {
    expect(parseUnison({ lines: [{ translation: 'Hola', needsTranslation: true }, { translation: 'Hi', needsTranslation: false }] }, 2)).toEqual(['Hola', undefined])
    expect(parseUnison({ lines: [] }, 2)).toBeNull()
    expect(parseUnison({ error: 'rate limited' }, 1)).toBeNull()
  })

  it('reparte lo que contesta Google línea a línea y dice de qué idioma venía', () => {
    const json = [[['Uno\n\n;\n\n', 'One\n\n;\n\n'], ['Dos', 'Two']], null, 'en']
    expect(parseGoogle(json, 2)).toEqual({ lines: ['Uno', 'Dos'], from: 'en' })
    expect(parseGoogle([[['Uno; Dos', 'x']]], 2)).toEqual({ lines: ['Uno', 'Dos'] })
    expect(parseGoogle([[['Todo junto', 'x']]], 3)).toBeNull()
    expect(parseGoogle('<html>', 1)).toBeNull()
  })

  it('pide a Unison una vez cada línea distinta y, si no contesta, a Google', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      asked.push(String(url).split('?')[0])
      if (String(url).includes('unison')) return new Response('{"success":false}', { status: 503 })
      const q = new URLSearchParams(init.body).get('q')!
      expect(q.split('\n\n;\n\n')).toEqual(['One', 'Two'])
      return new Response(JSON.stringify([[['Uno\n\n;\n\nDos', q]], null, 'en']), { status: 200 })
    })
    const out = await translateLines('cancion-1', ['One', 'Two', 'One', ''], 'es')
    expect(out).toEqual(['Uno', 'Dos', 'Uno', undefined])
    expect(asked).toEqual(['https://unison.betterlyrics.org/translate', 'https://translate.googleapis.com/translate_a/single'])
    // La segunda vez sale de la memoria.
    expect(await translateLines('cancion-1', ['One', 'Two', 'One', ''], 'es')).toEqual(out)
    expect(asked).toHaveLength(2)
  })

  it('no traduce lo que ya está en ese idioma y sin traductores devuelve null', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('unison') ? new Response('{}', { status: 503 }) : new Response(JSON.stringify([[['Hola', 'Hola']], null, 'es']), { status: 200 })
    )
    expect(await translateLines('cancion-2', ['Hola'], 'es')).toEqual([undefined])
    vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
    expect(await translateLines('cancion-3', ['Hello'], 'es')).toBeNull()
  })
})
