// Cómo se enseñan las voces de «Leer en voz alta» (Ajustes): el nombre de cada motor, qué falta para tenerlo y la línea
// de cada voz. Salieron del selector de vídeo (ui/left/VideoPicker.tsx) al quitar el estudio de vídeo (15 dic 2026).
import type { VideoVoiceInfo } from '@shared/types'
import { lang, t } from '@/lib/i18n'

export type VoiceEngine = VideoVoiceInfo['engine']

export const ENGINES: { id: VoiceEngine; name: string; line: string }[] = [
  { id: 'eleven', name: 'ElevenLabs v3', line: 'La que más actúa: de pago, con tu clave.' },
  { id: 'voicebox', name: 'Tus voces (Voicebox)', line: 'Las de Voicebox, abierto en tu equipo: también tu voz clonada.' },
  { id: 'voicestudio', name: 'VoiceStudio', line: 'Abierto en tu equipo: tus voces creadas o clonadas, en cualquier idioma.' },
  { id: 'gemini', name: 'Gemini', line: 'En la nube, con tu clave: hablan en cualquier idioma.' },
  { id: 'kokoro', name: 'Kokoro', line: 'Gratis y en tu equipo, sin internet.' },
  { id: 'sistema', name: 'Sistema', line: 'La voz que trae tu ordenador.' }
]

/** Lo que falta para tener las voces de cada motor (vacío: no se dice nada). */
export const MISSING: Record<VoiceEngine, string> = {
  voicebox: 'Abre Voicebox para usar tus propias voces (o la tuya, clonada).',
  gemini: 'Con una clave de API de Gemini tendrás 12 voces más.',
  kokoro: '',
  sistema: '',
  eleven: 'Con una clave de ElevenLabs tendrás sus voces, las que más actúan.',
  voicestudio: 'Abre VoiceStudio (app gratis aparte) para usar sus voces y las que clones en ella.',
  edge: '',
  mac: '',
  piper: '',
  kitten: ''
}

export const langName = (code: string | undefined): string => {
  if (!code) return ''
  try {
    const n = new Intl.DisplayNames([lang()], { type: 'language' }).of(code) ?? code
    return n.charAt(0).toUpperCase() + n.slice(1)
  } catch {
    return code
  }
}

export const voiceName = (v: VideoVoiceInfo): string => (v.engine === 'sistema' ? t('Voz del sistema') : v.name)

export const voiceLine = (v: VideoVoiceInfo): string =>
  [
    v.engine === 'kokoro' && v.line === 'Kokoro' ? '' : v.engine === 'sistema' ? t('La del sistema operativo') : t(v.line),
    v.engine === 'edge' ? 'Microsoft Edge' : v.engine === 'piper' ? t('Piper · sin internet') : v.engine === 'kitten' ? t('KittenTTS · ligera, sin internet') : v.engine === 'mac' ? t('Siri (Mac)') : v.engine === 'kokoro' && v.line !== 'Kokoro' ? 'Kokoro' : '',
    v.engine === 'gemini' || v.engine === 'edge' || v.engine === 'piper' || v.engine === 'kitten' || v.engine === 'mac' || (v.engine === 'kokoro' && v.line !== 'Kokoro') ? '' : langName(v.lang),
    v.gender === 'f' ? t('voz de mujer') : v.gender === 'm' ? t('voz de hombre') : ''
  ]
    .filter(Boolean)
    .join(' · ')
