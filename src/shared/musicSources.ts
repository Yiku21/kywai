/**
 * Fuentes de la música del espacio digital. YouTube suena en su reproductor oficial (con su publicidad). Las radios
 * de SomaFM (sin anuncios, las mantienen sus oyentes) suenan en un reproductor de audio propio, directamente desde
 * sus servidores públicos.
 *
 * En la cola todo se identifica con un texto: el id de 11 caracteres de YouTube o «radio:<id>».
 * Audius se quitó en la 1.33.0: sus canciones guardadas («audius:<id>») se descartan al abrir (ver isRetired).
 */

export type MusicSource = 'youtube' | 'radio'

const RADIO_ID = /^[a-z0-9]{1,40}$/

/** De qué fuente es una canción de la cola. */
export function musicSourceOf(id: string | null | undefined): MusicSource {
  if (id?.startsWith('radio:')) return 'radio'
  return 'youtube'
}

/** Canción de una fuente que kywai ya no tiene (Audius): se quita de la cola guardada en vez de intentar sonar. */
export const isRetired = (id: string | null | undefined): boolean => !!id?.startsWith('audius:')

export const radioKey = (channelId: string): string => `radio:${channelId}`

/** Dirección del audio de una radio de SomaFM (null si no es una radio o no es válida). */
export function streamUrlOf(id: string): string | null {
  const source = musicSourceOf(id)
  const raw = id.slice(id.indexOf(':') + 1)
  if (source === 'radio' && RADIO_ID.test(raw)) return `https://ice2.somafm.com/${raw}-128-mp3`
  return null
}

/** Página para abrir la canción o la radio fuera de kywai. */
export function webPageOf(id: string): string {
  const source = musicSourceOf(id)
  if (source === 'radio') return `https://somafm.com/${encodeURIComponent(id.slice('radio:'.length))}/`
  return `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`
}

/** Una radio no tiene duración ni final: no se puede saltar dentro ni buscar su BPM (cambia de canción sola). */
export const isLive = (id: string | null | undefined): boolean => musicSourceOf(id) === 'radio'
