import type { VideoVoiceInfo } from '@shared/types'

type Engine = VideoVoiceInfo['engine']

/**
 * El orden de los motores dentro de cada idioma en «Voz para leer las respuestas»: primero las que funcionan en el
 * equipo sin internet (KittenTTS, la más ligera; luego Piper y Kokoro) y detrás Edge (con internet) y las de macOS.
 * El motor de la voz que lee por defecto en ese idioma sube al principio (KittenTTS en español, Kokoro en inglés).
 */
export const READ_ENGINE_ORDER: readonly Engine[] = ['kitten', 'piper', 'kokoro', 'edge', 'mac']

/** Un grupo de la lista: las voces de un idioma con un mismo motor. */
export type ReadVoiceGroup = { lang: string; engine: Engine; voices: VideoVoiceInfo[] }

/**
 * Parte las voces de cada idioma por motor, en el orden de {@link READ_ENGINE_ORDER} (con el motor de la voz por
 * defecto de ese idioma delante). Los idiomas salen en el orden en que llegan; dentro de cada grupo se respeta el
 * orden de la lista. Las voces sin idioma (Gemini, ElevenLabs, VoiceStudio…) no entran: van en sus propios grupos.
 */
export function readVoiceGroups(voices: readonly VideoVoiceInfo[], defaultFor: (lang: string) => string | null): ReadVoiceGroup[] {
  const langs = [...new Set(voices.map((v) => v.lang ?? ''))].filter(Boolean)
  return langs.flatMap((lang) => {
    const mine = voices.filter((v) => v.lang === lang)
    const first = mine.find((v) => v.id === defaultFor(lang))?.engine
    const known = [...new Set([...(first ? [first] : []), ...READ_ENGINE_ORDER])]
    const engines = [...known, ...new Set(mine.map((v) => v.engine).filter((e) => !known.includes(e)))]
    return engines.flatMap((engine): ReadVoiceGroup[] => {
      const list = mine.filter((v) => v.engine === engine)
      return list.length ? [{ lang, engine, voices: list }] : []
    })
  })
}
