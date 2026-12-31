// Dictado en directo del chat (22 dic 2026: «que el usuario pueda hablar y se escriba… en tiempo real»): mientras
// hablas, lo dicho va saliendo en el cuadro de escribir. Whisper no trabaja en directo, así que se le pasa una y otra
// vez el trozo que estás diciendo: un borrador rápido (modelo pequeño) cada poco y, al cerrar el trozo, un repaso con
// el modelo bueno que corrige lo que ya se veía. Todo en el propio equipo, como el dictado de siempre (src/main/voice.ts).

import { checkVoice, wav16k } from '@/lib/recorder'
import { VOICE_OFF, VOICE_ON, voiceDetector } from '@/lib/detectorVoz'
import workletUrl from './microfono.worklet.js?url&no-inline'

const RATE = 16000
/** Muestras por trozo de audio: 32 ms a 16 kHz. */
const FRAME = 512
/** Lo que se guarda de antes de que empieces a hablar, para no comerse la primera sílaba (≈0,5 s). */
const PRE = 16
/** Trozos con voz que hacen falta para dar por bueno que alguien habló (≈0,1 s: un clic no cuenta). */
const MIN_VOICED = 3
/** Más flojo que esto no es alguien hablando al micrófono. */
const MIN_RMS = 0.004
/** Audio nuevo que hace falta para pedir otro borrador. */
const DRAFT_EVERY = 0.7 * RATE
/** Una pausa así cierra el trozo a cualquier altura: la frase ha terminado y toca el repaso con el modelo bueno. */
const LONG_PAUSE = 1.6 * RATE
/** Con el trozo ya largo basta una pausa corta. Cortar menos deja a Whisper más contexto: puntúa y acierta mejor. */
const SHORT_PAUSE = 0.6 * RATE
const ENOUGH = 12 * RATE
/** Whisper mira ventanas de 30 s: antes de llegar se corta aunque no haya pausa. */
const MAX_PHRASE = 28 * RATE
/** Sin oír a nadie este rato, el micrófono se apaga solo. */
export const QUIET_STOP_MS = 45_000
/** Lo más que se espera al repaso cuando lo dicho ya se ve escrito (al darle a Enviar). */
export const POLISH_MS = 4000

/** 'borrador': rápido, para verlo mientras hablas. 'frase': el bueno, cuando el trozo ha terminado. */
export type DictationPass = 'borrador' | 'frase'

export interface DictationOptions {
  transcribe(wav: Uint8Array, pass: DictationPass): Promise<string>
  /** Todo lo dictado hasta ahora (cambia mientras hablas y cuando llega el repaso). */
  onText(text: string): void
  /** Un trozo no se pudo pasar a texto y no hay ni borrador suyo. */
  onError(e: unknown): void
  onLevel?(level: number): void
  /** Mucho rato sin voz: quien lo usa apaga el micrófono. */
  onQuiet?(): void
  /** La pausa que cierra un trozo, si no vale la de siempre (una orden corta se cierra antes). */
  pauseMs?: number
  /** Se cerró un trozo por una pausa o por largo. */
  onPhrase?(): void
}

interface Phrase {
  text: string
  /** Ya no cambia: llegó el repaso, falló o se dejó como estaba. */
  done: boolean
  final?: Promise<void>
}

export function dictationStream(o: DictationOptions) {
  const longPause = o.pauseMs === undefined ? LONG_PAUSE : (o.pauseMs / 1000) * RATE
  let phrases: Phrase[] = []
  let chunks: Float32Array[] = []
  let samples = 0
  let voiced = 0
  /** Muestras del trozo actual hasta la última voz. */
  let lastVoice = 0
  let drafted = 0
  let current: Phrase | null = null
  let draftBusy = false
  let draftsOff = false
  let off = false
  let dead = false
  let noise = 0.002
  let quiet = 0

  const text = (): string => phrases.map((p) => p.text).filter(Boolean).join(' ')
  const show = (p: Phrase, said: string): void => {
    if (dead || p.done || p.text === said) return
    p.text = said
    o.onText(text())
  }
  const wav = (): Uint8Array => {
    const pcm = new Float32Array(Math.max(samples, RATE * 0.6))
    let at = 0
    for (const c of chunks) {
      pcm.set(c, at)
      at += c.length
    }
    return wav16k(checkVoice(pcm))
  }
  const reset = (): void => {
    chunks = []
    samples = voiced = lastVoice = drafted = 0
    current = null
  }

  async function draft(p: Phrase): Promise<void> {
    draftBusy = true
    drafted = samples
    try {
      const said = (await o.transcribe(wav(), 'borrador')).trim()
      // Un borrador vacío no borra lo que ya se veía: lo decide el repaso.
      if (said) show(p, said)
    } catch (e) {
      // Sin borradores (el modelo rápido no va en este equipo), el texto sale igual al cerrar cada trozo.
      if ((e as Error)?.name !== 'SilentRecording') draftsOff = true
    } finally {
      draftBusy = false
    }
  }

  /** Cierra el trozo actual y pide su repaso. */
  function cut(): void {
    const p = current
    if (!p) return reset()
    let audio: Uint8Array
    try {
      audio = wav()
    } catch {
      p.done = true
      return reset()
    }
    reset()
    p.final = Promise.resolve()
      .then(() => o.transcribe(audio, 'frase'))
      .then(
        (said) => show(p, said.trim()),
        (e) => {
          if (!dead && !p.done && !p.text) o.onError(e)
        }
      )
      .then(() => void (p.done = true))
  }

  /** `prob`: lo seguro que está el detector de que es una voz. Sin él, se decide por el volumen. */
  function feed(frame: Float32Array, prob?: number): void {
    if (off) return
    let sum = 0
    let peak = 0
    for (const x of frame) {
      sum += x * x
      peak = Math.max(peak, Math.abs(x))
    }
    o.onLevel?.(Math.min(1, peak * 2))
    const rms = Math.sqrt(sum / Math.max(1, frame.length))
    // El ruido de la habitación: baja deprisa y sube muy despacio, para que tu propia voz no lo suba.
    noise += (rms - noise) * (rms < noise ? 0.2 : 0.002)
    const voice = prob === undefined ? rms > Math.max(MIN_RMS, noise * 3) : rms > MIN_RMS && prob >= (current ? VOICE_OFF : VOICE_ON)
    chunks.push(frame)
    samples += frame.length
    if (voice) {
      voiced++
      lastVoice = samples
      quiet = 0
    } else {
      quiet += frame.length
      if (!current) {
        voiced = 0
        while (chunks.length > PRE) samples -= chunks.shift()!.length
      }
    }
    if (!current) {
      if (voiced < MIN_VOICED) {
        if (quiet >= (QUIET_STOP_MS / 1000) * RATE) {
          quiet = 0
          o.onQuiet?.()
        }
        return
      }
      current = { text: '', done: false }
      phrases.push(current)
    }
    const pause = samples - lastVoice
    if (samples >= MAX_PHRASE || pause >= longPause || (samples >= ENOUGH && pause >= SHORT_PAUSE)) {
      cut()
      o.onPhrase?.()
      return
    }
    // Solo si has dicho algo nuevo desde el último borrador.
    if (!draftsOff && !draftBusy && samples - drafted >= DRAFT_EVERY && lastVoice > drafted) void draft(current)
  }

  /** Deja de escuchar; lo último que dijiste se repasa. */
  function stop(): void {
    if (off) return
    cut()
    off = true
  }

  return {
    feed,
    text,
    stop,
    /**
     * Deja de escuchar y espera al texto definitivo. Lo que ya se ve escrito espera al repaso como mucho `polishMs`;
     * lo que aún no ha salido se espera siempre (la primera vez hay que descargar el modelo).
     */
    async finish(polishMs = Infinity): Promise<void> {
      stop()
      const all = Promise.all(phrases.map((p) => p.final))
      if (polishMs !== Infinity) {
        await Promise.race([all, new Promise((r) => setTimeout(r, polishMs))])
        for (const p of phrases) if (p.text) p.done = true
        await Promise.all(phrases.map((p) => (p.done ? undefined : p.final)))
      } else await all
    },
    /** ¿Hay algo dicho que todavía no ha salido escrito? */
    missing: () => phrases.some((p) => !p.done && !p.text),
    /**
     * La persona cambia el texto a mano: deja de escuchar y suelta lo que ya se veía (no se vuelve a tocar). Lo que aún
     * no había salido sigue su curso y es lo único que queda en `text()`.
     */
    release(): void {
      stop()
      for (const p of phrases) if (p.text) p.done = true
      phrases = phrases.filter((p) => !p.done)
    },
    /** Descarta todo: nada de lo pendiente vuelve a tocar el texto. */
    cancel(): void {
      off = true
      dead = true
      reset()
    }
  }
}

export type DictationStream = ReturnType<typeof dictationStream>

/** Pasa el audio a 16 kHz cuando el navegador no deja abrir el micrófono así (Firefox): promedia cada tramo. */
export function toRate16k(input: Float32Array, rate: number): Float32Array {
  if (rate === RATE) return input.slice()
  const step = rate / RATE
  const out = new Float32Array(Math.floor(input.length / step))
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * step)
    const to = Math.max(from + 1, Math.min(input.length, Math.floor((i + 1) * step)))
    let sum = 0
    for (let j = from; j < to; j++) sum += input[j]
    out[i] = sum / (to - from)
  }
  return out
}

export type LiveDictation = Pick<DictationStream, 'finish' | 'cancel' | 'missing' | 'release' | 'text'>

/**
 * Pasa el sonido a `onFrame` sin perder nada. Antes se recogía en el hilo de la página en trozos de 32 ms: con la app
 * ocupada 60 ms de cada 260 se perdía un tercio de la voz, y Whisper rellenaba los huecos con palabras inventadas (29 dic
 * 2026, «entonces ya la publicácila descreaste»). Si el worklet no carga, el método de antes con trozos de 256 ms.
 */
export async function captureFrames(ctx: AudioContext, source: AudioNode, onFrame: (pcm: Float32Array) => void): Promise<void> {
  try {
    await ctx.audioWorklet.addModule(workletUrl)
    const node = new AudioWorkletNode(ctx, 'kywai-microfono', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    node.port.onmessage = (e: MessageEvent<Float32Array>) => onFrame(e.data)
    source.connect(node)
  } catch {
    const node = ctx.createScriptProcessor(4096, 1, 1)
    node.onaudioprocess = (e) => {
      const pcm = e.inputBuffer.getChannelData(0)
      for (let i = 0; i < pcm.length; i += FRAME) onFrame(pcm.slice(i, i + FRAME))
    }
    source.connect(node)
    node.connect(ctx.destination)
  }
}

/** Abre el micrófono y empieza a dictar. `onEnded`: el micrófono se desconectó. */
export async function startLiveDictation(o: DictationOptions & { onEnded?(): void }): Promise<LiveDictation> {
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  })
  const stream = dictationStream(o)
  let ctx: AudioContext | undefined
  const release = (): void => {
    mic.getTracks().forEach((track) => {
      track.onended = null
      track.stop()
    })
    void ctx?.close().catch(() => {})
    ctx = undefined
  }
  try {
    let source: MediaStreamAudioSourceNode
    try {
      ctx = new AudioContext({ sampleRate: RATE })
      source = ctx.createMediaStreamSource(mic)
    } catch {
      void ctx?.close().catch(() => {})
      ctx = new AudioContext()
      source = ctx.createMediaStreamSource(mic)
    }
    const rate = ctx.sampleRate
    const detect = voiceDetector()
    await captureFrames(ctx, source, (pcm) => {
      const frame = toRate16k(pcm, rate)
      stream.feed(frame, detect(frame))
    })
    await ctx.resume()
    mic.getTracks().forEach((track) => (track.onended = () => o.onEnded?.()))
  } catch (e) {
    release()
    throw e
  }
  return {
    text: stream.text,
    missing: stream.missing,
    release() {
      release()
      stream.release()
    },
    async finish(polishMs) {
      // La última palabra aún está en camino desde el micrófono.
      await new Promise((r) => setTimeout(r, 120))
      release()
      return stream.finish(polishMs)
    },
    cancel() {
      release()
      stream.cancel()
    }
  }
}

/** Mete lo dictado en el punto del texto donde estaba el cursor, con sus espacios. */
export function insertDictated(before: string, said: string, after: string): { text: string; caret: number } {
  if (!said) return { text: before + after, caret: before.length }
  const head = before && !/\s$/.test(before) ? `${before} ${said}` : before + said
  const tail = after && !/^[\s.,;:!?)»]/.test(after) ? ` ${after}` : after
  return { text: head + tail, caret: head.length }
}
