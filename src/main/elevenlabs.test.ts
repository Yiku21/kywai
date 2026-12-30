import { afterEach, describe, expect, it, vi } from 'vitest'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { elevenLine, elevenSpeak, elevenVoices, setElevenKeyResolver } from './elevenlabs'
import { parseVoiceId } from '@shared/voces'

afterEach(() => {
  vi.unstubAllGlobals()
  setElevenKeyResolver(() => null)
})

describe('ElevenLabs', () => {
  it('pone la etiqueta de emoción de v3 delante de la frase (y nada si es neutral)', () => {
    expect(elevenLine('¡Lo logramos!', 'emocionado')).toBe('[excited] ¡Lo logramos!')
    expect(elevenLine('Es un secreto', 'susurro')).toBe('[whispers] Es un secreto')
    expect(elevenLine('Hola', 'neutral')).toBe('Hola')
  })

  it('entiende la marca voz:eleven-<id> sin cambiar las mayúsculas del id', () => {
    expect(parseVoiceId('eleven-21m00Tcm4TlvDq8ikWAM')).toEqual({ engine: 'eleven', id: '21m00Tcm4TlvDq8ikWAM' })
    expect(parseVoiceId('eleven-x')).toBeNull()
  })

  it('sin clave no llama a nadie', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await elevenVoices(null)).toEqual([])
    expect(await elevenSpeak('abc', 'hola', join(tmpdir(), 'nada.mp3'))).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('lista las voces de la cuenta (primero las del idioma)', async () => {
    setElevenKeyResolver(() => 'sk_prueba')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            voices: [
              { voice_id: 'aaaaaaaa1', name: 'Rachel - calm', labels: { gender: 'female', accent: 'american' } },
              { voice_id: 'bbbbbbbb2', name: 'Lucas', labels: { gender: 'male', language: 'es' } },
              { voice_id: 'cccccccc3', name: 'Sofía', labels: { gender: 'female', accent: 'spanish' } }
            ]
          })
        )
      )
    )
    const list = await elevenVoices('sk_prueba', 'es')
    expect(list.map((v) => v.name)).toEqual(['Lucas', 'Sofía', 'Rachel'])
  })
})
