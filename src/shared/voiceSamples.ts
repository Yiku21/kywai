// Muestras de voz ya hechas (kywai cloud): al construir la imagen del servidor se graba UNA vez la frase de muestra de
// cada voz gratis (KittenTTS, Piper, Kokoro y Edge) y todas las cuentas la comparten en solo lectura. Al pulsar ▶ solo
// se reproduce ese audio: no se genera uno cada vez que alguien lo pide (ni se carga el modelo en un espacio de 2 GB).
// Este archivo lo usan la app (para encontrar la muestra) y el script que las graba al construir la imagen
// (kywai-cloud, docker/crear-muestras-voz.mjs), que lo compila con esbuild: por eso solo importa archivos de shared.
import { EDGE_VOICES, KITTEN_HEAVY_LANGS, KITTEN_VOICES, KOKORO_VOICE_LIST, PIPER_VOICES, parseVoiceId } from './voces'

/** La frase de muestra de una voz, en su propio idioma. */
export const VOICE_SAMPLES: Record<string, string> = {
  es: 'Hola, así sonará la voz de tu vídeo. ¿Te gusta cómo suena?',
  en: 'Hi, this is how your video will sound. Do you like it?',
  fr: 'Bonjour, voici comment sonnera votre vidéo. Elle vous plaît ?',
  pt: 'Olá, é assim que o seu vídeo vai soar. Gostou?',
  it: 'Ciao, ecco come suonerà il tuo video. Ti piace?',
  ja: 'こんにちは。動画の声はこんな感じです。いかがですか？',
  zh: '你好，这就是你视频的声音。喜欢吗？',
  hi: 'नमस्ते, आपके वीडियो की आवाज़ ऐसी होगी। आपको पसंद आई?'
}

/** El código de idioma que pide Kokoro (HyperFrames `tts -l`) para cada idioma. */
export const KOKORO_LANGS: Record<string, string> = { es: 'es', en: 'en-us', fr: 'fr-fr', it: 'it', pt: 'pt-br', ja: 'ja', zh: 'zh', hi: 'hi' }

export interface VoiceSampleJob {
  /** Nombre del archivo en <estudio compartido>/muestras/. */
  file: string
  engine: 'kitten' | 'piper' | 'kokoro' | 'edge'
  /** El id de la voz dentro de su motor (el mismo que `parseVoiceId`). */
  id: string
  lang: string
  text: string
  /** Piper: el modelo (ruta en huggingface.co/rhasspy/piper-voices) y cuál de sus voces. */
  model?: string
  speaker?: number
  /** Kokoro: el idioma que se le pide. */
  kokoroLang?: string
}

/** El archivo de la muestra de una voz («kokoro-ef_dora.mp3»), o null si esa voz no lleva muestra hecha. */
export function voiceSampleFile(voice: string): string | null {
  const v = parseVoiceId(voice)
  if (!v || !['kitten', 'piper', 'kokoro', 'edge'].includes(v.engine)) return null
  return `${v.engine}-${v.id}.mp3`.replace(/[^a-zA-Z0-9_.-]/g, '_')
}

/** Todas las muestras que se graban al construir la imagen de la nube. */
export function voiceSamplePlan(): VoiceSampleJob[] {
  const job = (engine: VoiceSampleJob['engine'], id: string, lang: string): VoiceSampleJob => ({
    file: voiceSampleFile(`${engine}-${id}`)!,
    engine,
    id,
    lang,
    text: VOICE_SAMPLES[lang] ?? VOICE_SAMPLES.en
  })
  return [
    // En la nube no van las voces de KittenTTS que piden el añadido pesado (el inglés).
    ...KITTEN_VOICES.filter((k) => !KITTEN_HEAVY_LANGS.includes(k.lang)).map((k) => job('kitten', `${k.lang}-${k.key}`, k.lang)),
    ...PIPER_VOICES.map((p) => ({ ...job('piper', p.key, p.lang), model: p.model, ...(p.speaker !== undefined ? { speaker: p.speaker } : {}) })),
    ...KOKORO_VOICE_LIST.map((k) => ({ ...job('kokoro', k.id, k.lang), kokoroLang: KOKORO_LANGS[k.lang] ?? 'en-us' })),
    ...EDGE_VOICES.map((e) => job('edge', e.id, e.lang))
  ]
}
