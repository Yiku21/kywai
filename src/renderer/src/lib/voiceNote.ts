// Notas de voz para los amigos: se graba con MediaRecorder (Opus en webm u ogg, o AAC en m4a en Safari) y el archivo se
// manda como cualquier otro por la conversación. Pesa unos 0,2 MB por minuto, mucho menos que el WAV del dictado.
import { VOICE_NOTE_MAX_SECONDS, VOICE_NOTE_PREFIX } from '@shared/friends'

/** Hay micrófono y grabadora: en el navegador exige HTTPS o localhost. */
export const canRecordVoiceNote = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

/** Formatos en orden de preferencia, con la extensión con la que la nube los reconoce como audio. */
const FORMATS: { mime: string; ext: string }[] = [
  { mime: 'audio/webm;codecs=opus', ext: 'webm' },
  { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  { mime: 'audio/mp4', ext: 'm4a' }
]

export function pickFormat(supports: (mime: string) => boolean): { mime: string; ext: string } | null {
  return FORMATS.find((f) => supports(f.mime)) ?? null
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** «nota-de-voz-20261127-183405-12s.webm»: la duración va en el nombre porque la grabación no la trae. */
export function voiceNoteName(seconds: number, ext: string, now = new Date()): string {
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `${VOICE_NOTE_PREFIX}-${stamp}-${Math.min(9999, Math.max(1, Math.round(seconds)))}s.${ext}`
}

export interface VoiceNote {
  /** Termina y devuelve el archivo listo para mandar (null si fue demasiado corta). */
  stop(): Promise<File | null>
  /** Descarta la grabación. */
  cancel(): void
  /** Segundos grabados hasta ahora. */
  seconds(): number
  /** Nivel de entrada 0..1 (para animar la onda). */
  level(): number
}

/** Una nota más corta que esto no se manda (un toque sin querer). */
export const VOICE_NOTE_MIN_SECONDS = 1

/** Empieza a grabar. Lanza un error si no hay micrófono, no hay permiso o el navegador no sabe grabar audio. */
export async function startVoiceNote(onLimit?: () => void): Promise<VoiceNote> {
  if (!canRecordVoiceNote()) throw new Error('Tu navegador no puede grabar audio.')
  const format = pickFormat((m) => MediaRecorder.isTypeSupported(m))
  if (!format) throw new Error('Tu navegador no puede grabar audio.')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const recorder = new MediaRecorder(stream, { mimeType: format.mime })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)

  // Nivel de entrada para la onda: se mira el volumen del micrófono sin sacarlo por los altavoces.
  let ctx: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  const buffer = new Uint8Array(256)
  try {
    ctx = new AudioContext()
    analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    ctx.createMediaStreamSource(stream).connect(analyser)
  } catch {
    /* Sin análisis: la onda queda quieta, pero se graba igual. */
  }

  const started = Date.now()
  let done = false
  const release = (): void => {
    done = true
    window.clearTimeout(limit)
    stream.getTracks().forEach((t) => t.stop())
    void ctx?.close().catch(() => {})
  }
  const limit = window.setTimeout(() => !done && onLimit?.(), VOICE_NOTE_MAX_SECONDS * 1000)
  recorder.start(250)

  const seconds = (): number => (Date.now() - started) / 1000
  return {
    seconds,
    level(): number {
      if (!analyser) return 0
      analyser.getByteTimeDomainData(buffer)
      let peak = 0
      for (const v of buffer) peak = Math.max(peak, Math.abs(v - 128))
      return Math.min(1, peak / 64)
    },
    stop(): Promise<File | null> {
      const length = seconds()
      return new Promise((resolve) => {
        if (done) return resolve(null)
        recorder.onstop = () => {
          release()
          if (length < VOICE_NOTE_MIN_SECONDS || !chunks.length) return resolve(null)
          resolve(new File(chunks, voiceNoteName(Math.min(length, VOICE_NOTE_MAX_SECONDS), format.ext), { type: format.mime.split(';')[0] }))
        }
        try {
          recorder.stop()
        } catch {
          release()
          resolve(null)
        }
      })
    },
    cancel(): void {
      if (done) return
      recorder.onstop = null
      try {
        recorder.stop()
      } catch {
        /* Ya estaba parada. */
      }
      release()
    }
  }
}
