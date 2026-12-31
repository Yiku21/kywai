// «Manos libres» (16 dic 2026, como Freefall): con el botón de la mano encendido, kywai te escucha sin parar. Cada vez
// que dejas de hablar, lo dicho pasa por Whisper en este equipo y se le manda al Agente kywai, que lo hace en tu
// ordenador moviendo el ratón a la vista (src/main/manosLibres.ts). «Para» corta lo que esté haciendo.

import { VOICE_OFF, VOICE_ON, voiceDetector } from '@/lib/detectorVoz'
import { checkVoice, wav16k } from '@/lib/recorder'

/** Nivel (0..1 del medidor de recorder.ts) a partir del cual se entiende que hablas. */
export const SPEECH_LEVEL = 0.12
/** Hablando, el nivel tiene que bajar de esto para contar como silencio (un poco por debajo: no corta a media palabra). */
export const SILENCE_LEVEL = 0.07
/** Voz seguida que hace falta para empezar una frase (un golpe o un clic no cuentan). */
export const START_MS = 180
/**
 * Silencio que cierra la frase (más corto = responde antes). La transcripción puede adelantarse al cierre. Si
 * alguien hace una pausa y sigue, la segunda parte llega como frase nueva, que corta lo de antes y lo continúa.
 */
export const END_MS = 450
/** Una frase no dura más que esto (se manda tal cual y se sigue escuchando). */
export const MAX_UTTERANCE_MS = 30_000

export type SegmentEvent = 'speech' | 'end' | null

/**
 * Corta lo que oye el micrófono en frases: recibe el nivel cada poco y dice cuándo empiezas a hablar ('speech') y
 * cuándo has terminado la frase ('end').
 */
/**
 * Escuchar solo a quien le habla (18 dic 2026: «que no se ponga a escuchar el ruido de fondo… ni a alguien que le
 * dice algo a otra persona»). Se mide el ruido de la habitación mientras nadie habla y, para empezar una frase, la voz
 * tiene que sobresalir de él con claridad: quien habla cerca del micrófono sí, las voces lejanas y la tele no.
 * Desde el 31 dic 2026, además, tiene que sonar a voz (`prob`, del detector): un golpe o la aspiradora ya no empiezan una
 * frase ni la alargan. Sin detector vale solo el volumen.
 */
export const NOISE_FACTOR = 2.5
export const NOISE_MARGIN = 0.04
/** Lo rápido que se adapta la medida del ruido (por cada tic de nivel). */
const NOISE_ALPHA = 0.05

/** El nivel que hace falta para empezar una frase con este ruido de fondo. */
export function startLevel(noise: number): number {
  return Math.max(SPEECH_LEVEL, noise * NOISE_FACTOR + NOISE_MARGIN)
}

export function createSegmenter(initialNoise = 0): {
  feed(level: number, now: number, prob?: number): SegmentEvent
  speaking(): boolean
  noise(): number
  silence(now: number): number
} {
  let loudSince: number | null = null
  let quietSince: number | null = null
  let talking = false
  let startedAt = 0
  let noise = initialNoise
  return {
    speaking: () => talking,
    silence: (now) => (quietSince === null ? 0 : now - quietSince),
    noise: () => noise,
    feed(level, now, prob = 1) {
      if (!talking) {
        const threshold = startLevel(noise)
        // El ruido se mide solo con lo que no llega a voz (si no, quien habla subiría su propio listón).
        const near = level >= threshold && prob >= VOICE_ON
        if (!near) noise += (level - noise) * NOISE_ALPHA
        if (near) {
          loudSince ??= now
          if (now - loudSince >= START_MS) {
            talking = true
            startedAt = loudSince
            quietSince = null
            return 'speech'
          }
        } else loudSince = null
        return null
      }
      if (now - startedAt >= MAX_UTTERANCE_MS) {
        talking = false
        loudSince = null
        return 'end'
      }
      if (prob < VOICE_OFF || level < Math.max(SILENCE_LEVEL, noise * 1.5 + NOISE_MARGIN / 2)) {
        quietSince ??= now
        if (now - quietSince >= END_MS) {
          talking = false
          loudSince = null
          return 'end'
        }
      } else quietSince = null
      return null
    }
  }
}

export type HandsFreeState = 'listening' | 'hearing' | 'thinking'

export interface HandsFreeOptions {
  /** Pasa a texto la frase grabada (WAV). */
  transcribe(wav: Uint8Array): Promise<string>
  /** Lo que dijiste, ya en texto. */
  onText(text: string): void | Promise<void>
  onState(state: HandsFreeState): void
  onError(e: unknown): void
  /** Medidor de nivel para animar el botón. */
  onLevel?(level: number): void
  /** Empezó una frase: el agente espera antes de hacer nada nuevo. */
  onSpeechStart?(): void
  /** La frase era ruido o no tenía texto: el agente puede seguir. */
  onDiscard?(): void
}

// 512 muestras de 16 kHz equivalen a 32 ms. Se conserva hasta medio segundo del comienzo de la frase.
const PRE = 16
type Draft = { text: string; error?: unknown }
export function handsFreeStream(o: HandsFreeOptions) {
  let off = false,
    version = 0,
    sent = false
  let chunks: Float32Array[] = []
  let draft: Promise<Draft> | null = null
  let seg = createSegmenter()
  function transcribe(): Promise<Draft> {
    const pcm = new Float32Array(chunks.reduce((n, c) => n + c.length, 0) + 2048)
    let pos = 0
    for (const c of chunks) {
      pcm.set(c, pos)
      pos += c.length
    }
    return Promise.resolve()
      .then(() => o.transcribe(wav16k(checkVoice(pcm))))
      .then(
        (text) => ({ text: text.trim() }),
        (error) => ({ text: '', error })
      )
  }
  function interrupt() {
    ++version
    chunks = []
    draft = null
    seg = createSegmenter(seg.noise())
    sent = false
    if (!off) o.onState('listening')
  }
  function feed(samples: Float32Array, now: number, prob?: number) {
    if (off) return
    let peak = 0
    for (const x of samples) peak = Math.max(peak, Math.abs(x))
    const level = Math.min(1, peak * 2)
    o.onLevel?.(level)
    chunks.push(samples)
    const ev = seg.feed(level, now, prob)
    if (ev === 'speech') {
      ++version
      o.onState('hearing')
      o.onSpeechStart?.()
    }
    if (!seg.speaking() && !ev && chunks.length > PRE) chunks.shift()
    if (chunks.length > 1024) {
      interrupt()
      o.onDiscard?.()
      return
    }
    // Una transcripción anticipada por frase. Reanudar el habla la invalida sin ejecutar nada.
    if (seg.speaking()) {
      if (seg.silence(now) === 0) draft = null
      if (!sent && seg.silence(now) >= 96) {
        sent = true
        draft = transcribe()
      }
    }
    if (ev !== 'end') return
    const current = version
    const result = draft ?? transcribe()
    draft = null
    sent = false
    chunks = []
    seg = createSegmenter(seg.noise())
    o.onState('thinking')
    void result
      .then(async ({ text, error }) => {
        if (off || current !== version) return
        if (error) throw error
        if (text) await o.onText(text)
        else o.onDiscard?.()
      })
      .catch((e) => {
        if (off || current !== version) return
        o.onDiscard?.()
        if (!['SilentRecording', 'ShortRecording'].includes(e?.name)) o.onError(e)
      })
      .finally(() => {
        if (!off && current === version) o.onState('listening')
      })
  }
  return {
    feed,
    interrupt,
    stop: () => {
      off = true
      interrupt()
    }
  }
}

export async function startHandsFree(o: HandsFreeOptions): Promise<(() => void) & { interrupt: () => void }> {
  const source = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false }
  })
  const stream = handsFreeStream(o)
  let ctx: AudioContext | undefined
  function stop() {
    stream.stop()
    source.getTracks().forEach((t) => t.stop())
    void ctx?.close()
    ctx = undefined
  }
  try {
    ctx = new AudioContext({ sampleRate: 16000 })
    const node = ctx.createScriptProcessor(512, 1, 1)
    ctx.createMediaStreamSource(source).connect(node)
    const detect = voiceDetector()
    node.onaudioprocess = (e) => {
      const pcm = e.inputBuffer.getChannelData(0).slice()
      stream.feed(pcm, e.playbackTime * 1000, detect(pcm))
    }
    node.connect(ctx.destination)
    await ctx.resume()
    o.onState('listening')
  } catch (e) {
    stop()
    throw e
  }
  return Object.assign(stop, { interrupt: stream.interrupt })
}
