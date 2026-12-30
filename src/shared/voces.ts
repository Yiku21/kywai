// Las voces de kywai: las que leen en voz alta las respuestas del chat, las notas de voz de Telegram y WhatsApp y el
// asistente (el móvil y kywai pocket). Cada voz se escribe «motor-id» («edge-es-ES-AlvaroNeural», «kitten-es-lucia»);
// la elegida se guarda en Ajustes. Salió de videoChoice.ts al quitar el estudio de vídeo de kywai (15 dic 2026).

/** Una voz elegida: el motor y la voz de ese motor. */
export type VoiceEngine = 'gemini' | 'kokoro' | 'voicebox' | 'voicestudio' | 'sistema' | 'edge' | 'mac' | 'eleven' | 'piper' | 'kitten'

/** «gemini-puck» → { engine: 'gemini', id: 'Puck' }. null si no se entiende. */
export function parseVoiceId(v: string | null | undefined): { engine: VoiceEngine; id: string } | null {
  if (!v) return null
  if (v === 'sistema') return { engine: 'sistema', id: '' }
  // ElevenLabs: el id de la voz de la cuenta, tal cual (distingue mayúsculas).
  const el = /^eleven-([A-Za-z0-9]{8,64})$/i.exec(v)
  if (el) return { engine: 'eleven', id: el[1] }
  // VoiceStudio: el id de su voz, tal cual («default» es la suya por defecto).
  const vs = /^voicestudio-([A-Za-z0-9_.:-]{1,80})$/i.exec(v)
  if (vs) return { engine: 'voicestudio', id: vs[1] }
  const pv = /^piper-([a-z0-9-]+)$/i.exec(v)
  if (pv) return PIPER_VOICES.some((x) => x.key === pv[1].toLowerCase()) ? { engine: 'piper', id: pv[1].toLowerCase() } : null
  const kt = /^kitten-([a-z]{2})-([a-z0-9]+)$/i.exec(v)
  if (kt) {
    const k = KITTEN_VOICES.find((x) => x.lang === kt[1].toLowerCase() && x.key === kt[2].toLowerCase())
    return k ? { engine: 'kitten', id: `${k.lang}-${k.key}` } : null
  }
  const m = /^(gemini|kokoro|voicebox|edge|mac)-(.+)$/i.exec(v)
  if (!m) return null
  m[1] = m[1].toLowerCase()
  if (m[1] === 'edge') {
    const e = EDGE_VOICES.find((x) => x.id.toLowerCase() === m[2].toLowerCase())
    return e ? { engine: 'edge', id: e.id } : null
  }
  if (m[1] === 'mac') {
    const c = MAC_VOICES.find((x) => x.key === m[2].toLowerCase())
    return c ? { engine: 'mac', id: c.key } : null
  }
  if (m[1] === 'gemini') {
    const g = GEMINI_VOICES.find((x) => x.id.toLowerCase() === m[2].toLowerCase())
    return g ? { engine: 'gemini', id: g.id } : null
  }
  if (m[1] === 'kokoro') return KOKORO_VOICE_LIST.some((x) => x.id === m[2]) ? { engine: 'kokoro', id: m[2] } : null
  return { engine: 'voicebox', id: m[2] }
}

/** Voces neuronales de Microsoft Edge (edge-tts: gratis, con internet). */
export const EDGE_VOICES: { id: string; name: string; lang: string; region: string; gender: 'f' | 'm' }[] = [
  { id: 'es-ES-AlvaroNeural', name: 'Álvaro', lang: 'es', region: 'España', gender: 'm' },
  { id: 'es-MX-JorgeNeural', name: 'Jorge', lang: 'es', region: 'México', gender: 'm' },
  { id: 'en-US-AriaNeural', name: 'Aria', lang: 'en', region: 'Estados Unidos', gender: 'f' },
  { id: 'en-US-GuyNeural', name: 'Guy', lang: 'en', region: 'Estados Unidos', gender: 'm' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia', lang: 'en', region: 'Reino Unido', gender: 'f' },
  { id: 'en-GB-RyanNeural', name: 'Ryan', lang: 'en', region: 'Reino Unido', gender: 'm' }
]

/** Voces de macOS (AVSpeechSynthesizer): la de Siri hay que tenerla descargada en Ajustes del sistema. */
export const MAC_VOICES: { key: string; identifier: string; name: string; lang: string; region: string; gender: 'f' | 'm' }[] = [
  { key: 'carmen', identifier: 'com.apple.siri.natural.Carmen', name: 'Carmen', lang: 'es-MX', region: 'México', gender: 'f' }
]

/**
 * Voces de Piper (gratis, en el propio equipo y sin internet una vez descargadas; cada una pesa entre 60 y 110 MB y
 * se baja la primera vez que se usa). `model`: su archivo en huggingface.co/rhasspy/piper-voices; `speaker`: cuál de
 * las voces del modelo, si trae varias. Los nombres son los de kywai (los modelos se llaman davefx, ald, claude…).
 */
export const PIPER_VOICES: { key: string; model: string; speaker?: number; name: string; lang: string; region: string; gender: 'f' | 'm' }[] = [
  { key: 'dave', model: 'es/es_ES/davefx/medium/es_ES-davefx-medium', name: 'Dave', lang: 'es', region: 'España', gender: 'm' },
  { key: 'mateo', model: 'es/es_ES/sharvard/medium/es_ES-sharvard-medium', speaker: 0, name: 'Mateo', lang: 'es', region: 'España', gender: 'm' },
  { key: 'lucia', model: 'es/es_ES/sharvard/medium/es_ES-sharvard-medium', speaker: 1, name: 'Lucía', lang: 'es', region: 'España', gender: 'f' },
  { key: 'aldo', model: 'es/es_MX/ald/medium/es_MX-ald-medium', name: 'Aldo', lang: 'es', region: 'México', gender: 'm' },
  { key: 'claudia', model: 'es/es_MX/claude/high/es_MX-claude-high', name: 'Claudia', lang: 'es', region: 'México', gender: 'f' },
  { key: 'daniela', model: 'es/es_AR/daniela/high/es_AR-daniela-high', name: 'Daniela', lang: 'es', region: 'Argentina', gender: 'f' }
]

/**
 * Voces de KittenTTS 2 mini (KittenML, Apache 2.0, pesos incluidos): un solo modelo de ~83 MB para 16 idiomas, que
 * va más rápido que el habla con el procesador, sin gráfica ni internet una vez bajado. Cabe en kywai cloud (la
 * imagen lo trae ya). `key`: el nombre de la voz en el modelo (voices_<lang>.npz); el id en kywai es
 * «kitten-<lang>-<key>».
 */
export const KITTEN_VOICES: { key: string; name: string; lang: string; gender: 'f' | 'm' }[] = [
  { key: 'lucia', name: 'Lucía', lang: 'es', gender: 'f' },
  { key: 'carmen', name: 'Carmen', lang: 'es', gender: 'f' },
  { key: 'javier', name: 'Javier', lang: 'es', gender: 'm' },
  { key: 'diego', name: 'Diego', lang: 'es', gender: 'm' },
  // En inglés: solo en la app de escritorio (piden un añadido de 1 a 1,5 GB para pronunciar el inglés; en la nube no cabe).
  { key: 'grace', name: 'Grace', lang: 'en', gender: 'f' },
  { key: 'serena', name: 'Serena', lang: 'en', gender: 'f' },
  { key: 'martha', name: 'Martha', lang: 'en', gender: 'f' },
  { key: 'danny', name: 'Danny', lang: 'en', gender: 'm' },
  { key: 'max', name: 'Max', lang: 'en', gender: 'm' },
  { key: 'otis', name: 'Otis', lang: 'en', gender: 'm' }
]

/**
 * Idiomas de KittenTTS que necesitan el añadido pesado (misaki, spaCy y torch para pasar el texto a sonidos): solo en
 * la app de escritorio, no en kywai cloud.
 */
export const KITTEN_HEAVY_LANGS: readonly string[] = ['en']

/** La voz de KittenTTS de un id «es-lucia». */
export const kittenVoice = (id: string): (typeof KITTEN_VOICES)[number] | undefined => KITTEN_VOICES.find((x) => `${x.lang}-${x.key}` === id)

/**
 * Voces de más para «Leer las respuestas en voz alta», además de las de los vídeos: las que funcionan en el propio
 * equipo sin internet (KittenTTS, Piper y Kokoro). Por idioma de la app.
 */
export const READ_EXTRA_VOICES: Record<string, readonly string[]> = {
  es: [
    'kitten-es-lucia',
    'kitten-es-carmen',
    'kitten-es-javier',
    'kitten-es-diego',
    'piper-dave',
    'piper-mateo',
    'piper-lucia',
    'piper-aldo',
    'piper-claudia',
    'piper-daniela',
    'kokoro-ef_dora',
    'kokoro-em_alex',
    'kokoro-em_santa'
  ],
  en: ['kitten-en-grace', 'kitten-en-serena', 'kitten-en-martha', 'kitten-en-danny', 'kitten-en-max', 'kitten-en-otis']
}

/**
 * La voz con la que se leen las respuestas si no se elige otra: en español, Lucía de KittenTTS (sin internet y la que
 * mejor suena en la comparación del 24 nov); en los demás idiomas, la primera de los vídeos.
 */
export const DEFAULT_READ_VOICES: Record<string, string> = { es: 'kitten-es-lucia' }

export const defaultReadVoiceFor = (lang: string): string | null => DEFAULT_READ_VOICES[lang] ?? defaultVoiceFor(lang)

/**
 * Las voces que se ofrecen en los vídeos de estos idiomas (las eligió el usuario de kywai escuchando muestras: 28 en
 * español, 60 en inglés). La primera va por defecto: sin marca «voz:», un vídeo en español sale con Álvaro y uno en
 * inglés con Bella. En los demás idiomas, todas las que haya y la automática.
 */
export const LANG_VOICES: Record<string, readonly string[]> = {
  es: ['edge-es-ES-AlvaroNeural', 'edge-es-MX-JorgeNeural', 'mac-carmen'],
  en: [
    'kokoro-af_bella',
    'kokoro-af_heart',
    'kokoro-af_nicole',
    'kokoro-af_sarah',
    'kokoro-am_adam',
    'kokoro-bf_isabella',
    'kokoro-bm_george',
    'edge-en-US-AriaNeural',
    'edge-en-US-GuyNeural',
    'edge-en-GB-SoniaNeural',
    'edge-en-GB-RyanNeural'
  ]
}

/** La voz por defecto de un idioma con voces elegidas (null: la automática). */
export const defaultVoiceFor = (lang: string): string | null => LANG_VOICES[lang]?.[0] ?? null

/** Voces de Gemini que ofrece el selector (de las 30 que tiene, las más claras para narrar), con su carácter. */
export const GEMINI_VOICES: { id: string; line: string; gender: 'f' | 'm' }[] = [
  { id: 'Puck', line: 'Alegre y cercana', gender: 'm' },
  { id: 'Fenrir', line: 'Con energía', gender: 'm' },
  { id: 'Charon', line: 'Informativa, de documental', gender: 'm' },
  { id: 'Orus', line: 'Firme y segura', gender: 'm' },
  { id: 'Enceladus', line: 'Suave, casi susurrada', gender: 'm' },
  { id: 'Achird', line: 'Amable', gender: 'm' },
  { id: 'Kore', line: 'Firme y clara', gender: 'f' },
  { id: 'Aoede', line: 'Fresca y natural', gender: 'f' },
  { id: 'Leda', line: 'Juvenil', gender: 'f' },
  { id: 'Zephyr', line: 'Brillante', gender: 'f' },
  { id: 'Sulafat', line: 'Cálida', gender: 'f' },
  { id: 'Gacrux', line: 'Madura y serena', gender: 'f' }
]

/** Voces de Kokoro (gratis, en el equipo) por idioma: las que mejor suenan de cada uno. */
export const KOKORO_VOICE_LIST: { id: string; name: string; lang: string; gender: 'f' | 'm' }[] = [
  { id: 'ef_dora', name: 'Dora', lang: 'es', gender: 'f' },
  { id: 'em_alex', name: 'Álex', lang: 'es', gender: 'm' },
  { id: 'em_santa', name: 'Santa', lang: 'es', gender: 'm' },
  { id: 'af_heart', name: 'Heart', lang: 'en', gender: 'f' },
  { id: 'af_bella', name: 'Bella', lang: 'en', gender: 'f' },
  { id: 'af_nicole', name: 'Nicole', lang: 'en', gender: 'f' },
  { id: 'af_sarah', name: 'Sarah', lang: 'en', gender: 'f' },
  { id: 'am_adam', name: 'Adam', lang: 'en', gender: 'm' },
  { id: 'am_michael', name: 'Michael', lang: 'en', gender: 'm' },
  { id: 'bf_emma', name: 'Emma', lang: 'en', gender: 'f' },
  { id: 'bf_isabella', name: 'Isabella', lang: 'en', gender: 'f' },
  { id: 'bm_george', name: 'George', lang: 'en', gender: 'm' },
  { id: 'ff_siwis', name: 'Siwis', lang: 'fr', gender: 'f' },
  { id: 'if_sara', name: 'Sara', lang: 'it', gender: 'f' },
  { id: 'im_nicola', name: 'Nicola', lang: 'it', gender: 'm' },
  { id: 'pf_dora', name: 'Dora', lang: 'pt', gender: 'f' },
  { id: 'pm_alex', name: 'Alex', lang: 'pt', gender: 'm' },
  { id: 'jf_alpha', name: 'Alpha', lang: 'ja', gender: 'f' },
  { id: 'zf_xiaobei', name: 'Xiaobei', lang: 'zh', gender: 'f' },
  { id: 'hf_alpha', name: 'Alpha', lang: 'hi', gender: 'f' },
  { id: 'hf_beta', name: 'Beta', lang: 'hi', gender: 'f' },
  { id: 'hm_omega', name: 'Omega', lang: 'hi', gender: 'm' },
  { id: 'hm_psi', name: 'Psi', lang: 'hi', gender: 'm' }
]

/** Género de una voz (para darle a cada personaje de un diálogo una que le pegue). null si no se sabe. */
export function voiceGender(voice: string | null | undefined): 'f' | 'm' | null {
  const v = parseVoiceId(voice)
  if (!v) return null
  if (v.engine === 'edge') return EDGE_VOICES.find((x) => x.id === v.id)?.gender ?? null
  if (v.engine === 'piper') return PIPER_VOICES.find((x) => x.key === v.id)?.gender ?? null
  if (v.engine === 'kitten') return kittenVoice(v.id)?.gender ?? null
  if (v.engine === 'mac') return MAC_VOICES.find((x) => x.key === v.id)?.gender ?? null
  if (v.engine === 'kokoro') return KOKORO_VOICE_LIST.find((x) => x.id === v.id)?.gender ?? null
  if (v.engine === 'gemini') return GEMINI_VOICES.find((x) => x.id === v.id)?.gender ?? null
  return null
}
