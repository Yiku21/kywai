import { describe, expect, it } from 'vitest'
import { checkAction, extraNeeded, parseSnapshot, ytmrsCommand } from './ytmrs'

describe('mando de ytm-rs', () => {
  it('lee lo que suena del JSON de ytm-rs', () => {
    const snap = parseSnapshot(
      JSON.stringify({ title: 'Espresso', artist: 'Sabrina Carpenter', album: 'Espresso', cover_url: 'https://lh3.googleusercontent.com/x', playing: true, liked: true, repeat: 'one', shuffle: true, volume: 0.42, position: 61, duration: 175 })
    )
    expect(snap).toEqual({
      state: 'playing',
      title: 'Espresso',
      artists: 'Sabrina Carpenter',
      album: 'Espresso',
      positionMs: 61000,
      durationMs: 175000,
      volume: 42,
      art: 'https://lh3.googleusercontent.com/x',
      liked: true,
      shuffle: true,
      repeat: 'one',
      videoId: undefined,
      extras: []
    })
  })

  it('sin canción está parado; una carátula que no es https no pasa', () => {
    expect(parseSnapshot(JSON.stringify({ title: '', playing: false, volume: 1, position: 0, duration: 0 }))?.state).toBe('stopped')
    expect(parseSnapshot(JSON.stringify({ title: 'a', cover_url: 'javascript:alert(1)' }))?.art).toBeUndefined()
    expect(parseSnapshot('no es json')).toBeNull()
    expect(parseSnapshot('[1]')).toBeNull()
  })

  it('reconoce las órdenes nuevas que anuncie ytm-rs', () => {
    const snap = parseSnapshot(JSON.stringify({ title: 'a', video_id: 'dQw4w9WgXcQ', commands: ['play', 'seek', 'otra'] }))
    expect(snap?.videoId).toBe('dQw4w9WgXcQ')
    expect(snap?.extras).toEqual(['play', 'seek'])
    // Los que pasan su letra dan la posición al milisegundo.
    const exact = parseSnapshot(JSON.stringify({ title: 'a', position: 61, position_ms: 61_432, commands: ['lyrics'] }))
    expect(exact?.positionMs).toBe(61_432)
    expect(exact?.extras).toEqual(['lyrics'])
  })

  it('solo deja pasar órdenes conocidas y con valores sanos', () => {
    expect(checkAction({ kind: 'next' })).toEqual({ kind: 'next' })
    expect(checkAction({ kind: 'volume', percent: 250 })).toEqual({ kind: 'volume', percent: 100 })
    expect(checkAction({ kind: 'play', videoId: 'dQw4w9WgXcQ' })).toEqual({ kind: 'play', videoId: 'dQw4w9WgXcQ' })
    expect(checkAction({ kind: 'play', videoId: 'x"; rm -rf /' })).toBeNull()
    expect(checkAction({ kind: 'seekTo', seconds: -1 })).toBeNull()
    expect(checkAction({ kind: 'borrar' })).toBeNull()
    expect(checkAction(null)).toBeNull()
  })

  it('traduce cada acción a la orden JSON de ytm-rs', () => {
    expect(ytmrsCommand({ kind: 'playpause' })).toBe('{"cmd":"toggle"}')
    expect(ytmrsCommand({ kind: 'previous' })).toBe('{"cmd":"prev"}')
    expect(ytmrsCommand({ kind: 'volume', percent: 30 })).toBe('{"cmd":"set_volume","value":0.3}')
    expect(ytmrsCommand({ kind: 'play', videoId: 'dQw4w9WgXcQ' })).toBe('{"cmd":"play","value":"dQw4w9WgXcQ"}')
    expect(ytmrsCommand({ kind: 'status' })).toBeNull()
    expect(extraNeeded({ kind: 'seekTo', seconds: 3 })).toBe('seek')
    expect(extraNeeded({ kind: 'next' })).toBeNull()
    expect(ytmrsCommand({ kind: 'lyrics' })).toBe('{"cmd":"lyrics"}')
    expect(extraNeeded({ kind: 'lyrics' })).toBe('lyrics')
    expect(checkAction({ kind: 'lyrics' })).toEqual({ kind: 'lyrics' })
    // La letra, traducida al idioma de kywai (solo los suyos); su ventana.
    expect(checkAction({ kind: 'lyrics', lang: 'es-ES' })).toEqual({ kind: 'lyrics', lang: 'es' })
    expect(checkAction({ kind: 'lyrics', lang: 'xx' })).toEqual({ kind: 'lyrics' })
    expect(ytmrsCommand({ kind: 'lyrics', lang: 'fr' })).toBe('{"cmd":"lyrics","value":"fr"}')
    expect(checkAction({ kind: 'show' })).toEqual({ kind: 'show' })
    expect(ytmrsCommand({ kind: 'show' })).toBe('{"cmd":"show"}')
    expect(extraNeeded({ kind: 'show' })).toBeNull()
  })
})
