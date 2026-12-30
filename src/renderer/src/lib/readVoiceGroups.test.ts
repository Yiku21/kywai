import { describe, expect, it } from 'vitest'
import type { VideoVoiceInfo } from '@shared/types'
import { readVoiceGroups } from './readVoiceGroups'

const v = (id: string, engine: VideoVoiceInfo['engine'], lang?: string): VideoVoiceInfo => ({ id, engine, name: id, line: '', ...(lang ? { lang } : {}) })

// Como llega de listReadVoices con la app en español: las de los vídeos y, detrás, las del equipo.
const voices = [
  v('edge-es-ES-AlvaroNeural', 'edge', 'es'),
  v('edge-es-MX-JorgeNeural', 'edge', 'es'),
  v('mac-carmen', 'mac', 'es'),
  v('kitten-es-lucia', 'kitten', 'es'),
  v('kitten-es-javier', 'kitten', 'es'),
  v('piper-claudia', 'piper', 'es'),
  v('kokoro-ef_dora', 'kokoro', 'es'),
  v('kokoro-af_bella', 'kokoro', 'en'),
  v('kitten-en-grace', 'kitten', 'en'),
  v('gemini-kore', 'gemini')
]
const defaults: Record<string, string> = { es: 'kitten-es-lucia', en: 'kokoro-af_bella' }

describe('readVoiceGroups', () => {
  it('en español, KittenTTS va la primera y Edge detrás de las que no necesitan internet', () => {
    const es = readVoiceGroups(voices, (l) => defaults[l] ?? null).filter((g) => g.lang === 'es')
    expect(es.map((g) => g.engine)).toEqual(['kitten', 'piper', 'kokoro', 'edge', 'mac'])
    expect(es[0].voices.map((x) => x.id)).toEqual(['kitten-es-lucia', 'kitten-es-javier'])
  })

  it('el motor de la voz por defecto del idioma sube al principio (Kokoro en inglés)', () => {
    const en = readVoiceGroups(voices, (l) => defaults[l] ?? null).filter((g) => g.lang === 'en')
    expect(en.map((g) => g.engine)).toEqual(['kokoro', 'kitten'])
  })

  it('los idiomas salen en el orden de la lista y las voces sin idioma no entran', () => {
    const all = readVoiceGroups(voices, () => null)
    expect([...new Set(all.map((g) => g.lang))]).toEqual(['es', 'en'])
    expect(all.flatMap((g) => g.voices).some((x) => x.engine === 'gemini')).toBe(false)
  })

  it('un motor que no está en la lista fija sale al final de su idioma', () => {
    const all = readVoiceGroups([v('voicebox-yo', 'voicebox', 'es'), v('kitten-es-lucia', 'kitten', 'es')], () => null)
    expect(all.map((g) => g.engine)).toEqual(['kitten', 'voicebox'])
  })
})
