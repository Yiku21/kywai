// Dictado con atajo global (ver src/main/dictation.ts): el atajo del sistema pide aquí empezar o terminar de grabar;
// la nota pasa por Whisper en el propio equipo y el texto vuelve al motor, que lo pega en la aplicación de delante.

import type { CoworkApi } from '@shared/types'
import { lang, t } from '@/lib/i18n'
import { startRecording, type Recording } from '@/lib/recorder'

function why(e: unknown): string {
  const name = (e as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return t('Sin permiso para el micrófono (actívalo en los ajustes de privacidad del sistema)')
  if (name === 'NotFoundError') return t('No se encontró ningún micrófono')
  if (name === 'SilentRecording') return t('No se oyó nada en la nota de voz')
  if (name === 'ShortRecording') return t('La nota de voz es demasiado corta')
  return (e as Error)?.message || String(e)
}

/** Escucha el atajo. Devuelve cómo dejar de escuchar. */
export function listenDictation(a: CoworkApi): () => void {
  if (!a.onDictation || !a.dictationResult) return () => {}
  let rec: Promise<Recording> | null = null
  const off = a.onDictation((action) => {
    if (action === 'start') {
      if (rec) return
      rec = (async () => {
        if (!(await a.requestMicrophone())) throw Object.assign(new Error('mic'), { name: 'NotAllowedError' })
        return startRecording()
      })()
      // Si no arranca, se avisa ya (el siguiente atajo empieza de nuevo).
      rec.catch((e) => {
        rec = null
        void a.dictationResult!({ error: why(e) })
      })
      return
    }
    const cur = rec
    rec = null
    if (!cur) return
    void (async () => {
      try {
        const wav = await (await cur).stop()
        const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
        const path = await a.savePastedFile(`dictado-${stamp}.wav`, wav)
        const text = await a.transcribeAudio(path, lang())
        await a.dictationResult!({ text })
      } catch (e) {
        await a.dictationResult!({ error: why(e) })
      }
    })()
  })
  return off
}
