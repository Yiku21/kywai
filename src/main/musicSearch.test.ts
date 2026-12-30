import { describe, expect, it } from 'vitest'
import { isLive, isRetired, musicSourceOf, streamUrlOf, webPageOf } from '@shared/musicSources'
import { filterRadios, parseSomaChannels } from './musicSearch'

describe('fuentes de música sin anuncios', () => {
  it('reconoce la fuente de cada canción de la cola', () => {
    expect(musicSourceOf('dQw4w9WgXcQ')).toBe('youtube')
    expect(musicSourceOf('radio:groovesalad')).toBe('radio')
    expect(isLive('radio:groovesalad')).toBe(true)
    expect(isLive('dQw4w9WgXcQ')).toBe(false)
  })

  it('reconoce las canciones de Audius guardadas de antes para quitarlas', () => {
    expect(isRetired('audius:YmJWK')).toBe(true)
    expect(isRetired('radio:groovesalad')).toBe(false)
    expect(isRetired('dQw4w9WgXcQ')).toBe(false)
    expect(streamUrlOf('audius:YmJWK')).toBeNull()
  })

  it('da la dirección del audio solo con ids válidos', () => {
    expect(streamUrlOf('radio:groovesalad')).toBe('https://ice2.somafm.com/groovesalad-128-mp3')
    expect(streamUrlOf('radio:Evil/../x')).toBeNull()
    expect(streamUrlOf('dQw4w9WgXcQ')).toBeNull()
  })

  it('abre la canción en su web', () => {
    expect(webPageOf('radio:groovesalad')).toBe('https://somafm.com/groovesalad/')
    expect(webPageOf('dQw4w9WgXcQ')).toBe('https://music.youtube.com/watch?v=dQw4w9WgXcQ')
  })

  it('lee las radios de SomaFM, las más escuchadas primero, y las filtra', () => {
    const json = {
      channels: [
        { id: 'beatblender', title: 'Beat Blender', description: 'Deep-house y downtempo.', genre: 'electronic', listeners: '119', image: 'https://api.somafm.com/logos/120/beatblender120.png' },
        { id: 'groovesalad', title: 'Groove Salad', description: 'Ambient y downtempo.', genre: 'ambient|electronic', listeners: '1500', largeimage: 'https://api.somafm.com/logos/256/groovesalad256.png' },
        { id: 'Mal/ID', title: 'Malo' }
      ]
    }
    const list = parseSomaChannels(json)
    expect(list.map((r) => r.videoId)).toEqual(['radio:groovesalad', 'radio:beatblender'])
    expect(list[0]).toMatchObject({ title: 'Groove Salad', artist: 'SomaFM', thumbnail: 'https://api.somafm.com/logos/256/groovesalad256.png' })
    expect(filterRadios(list, 'ámbient').map((r) => r.title)).toEqual(['Groove Salad'])
    expect(filterRadios(list, 'downtempo house').map((r) => r.title)).toEqual(['Beat Blender'])
    expect(filterRadios(list, '')).toHaveLength(2)
  })
})
