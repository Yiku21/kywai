// ¿Eso que suena es una voz? (31 dic 2026). Silero VAD (MIT, github.com/snakers4/silero-vad), el modelo de 16 kHz. El
// volumen solo no distingue a quien habla de un teclado, una aspiradora o un golpe; esto sí. Lo usan el dictado y «Manos
// libres» para saber cuándo empieza y acaba una frase. No entiende palabras ni distingue una voz de otra.
//
// Va en JavaScript corriente, sin el motor de ONNX (15 MB): la red es pequeña (0,3 millones de números, 1,2 MB) y así
// contesta en el momento, sin esperas ni hilos. Los pesos son los de silero_vad_16k.safetensors, uno detrás de otro
// (versión 446da2a); la cuenta es la de su tinygrad_model.py. Mediciones: el PR de la versión 1.525.0.
import weightsUrl from './silero-vad-16k.bin?url&no-inline'

/** Muestras que mira cada vez: 32 ms a 16 kHz. */
export const VAD_FRAME = 512
/** Seguridad (0 a 1) para dar por empezada una voz, y la de menos con la que sigue (las que recomienda Silero). */
export const VOICE_ON = 0.5
export const VOICE_OFF = 0.35

/** Lo que recuerda del trozo anterior, y el reflejo que se añade al final. */
const CONTEXT = 64
const BINS = 129
const HIDDEN = 128
const WEIGHTS = 309_633

/** Convolución de 3 con relleno de 1 y ReLU. Los datos van por instantes: x[t * canales + c]. */
function conv3(x: Float32Array, inCh: number, w: Float32Array, b: Float32Array, stride: number): Float32Array {
  const outCh = b.length
  const steps = x.length / inCh
  const outSteps = Math.floor((steps - 1) / stride) + 1
  const y = new Float32Array(outSteps * outCh)
  for (let t = 0; t < outSteps; t++)
    for (let o = 0; o < outCh; o++) {
      let sum = b[o]
      for (let k = 0; k < 3; k++) {
        const from = t * stride + k - 1
        if (from < 0 || from >= steps) continue
        const at = from * inCh
        const wAt = o * inCh * 3 + k
        for (let c = 0; c < inCh; c++) sum += x[at + c] * w[wAt + c * 3]
      }
      y[t * outCh + o] = sum > 0 ? sum : 0
    }
  return y
}

const sigmoid = (v: number): number => 1 / (1 + Math.exp(-v))

/** Recibe el audio según llega (16 kHz, trozos de cualquier tamaño) y dice lo seguro que está de que hay voz. */
export type VoiceDetector = (pcm: Float32Array) => number

export function createVoiceDetector(weights: Float32Array): VoiceDetector {
  if (weights.length !== WEIGHTS) throw new Error('El modelo de voz no llegó bien')
  let at = 0
  const take = (n: number): Float32Array => weights.subarray(at, (at += n))
  const stft = take(2 * BINS * 256)
  const w1 = take(128 * BINS * 3)
  const b1 = take(128)
  const w2 = take(64 * 128 * 3)
  const b2 = take(64)
  const w3 = take(64 * 64 * 3)
  const b3 = take(64)
  const w4 = take(128 * 64 * 3)
  const b4 = take(128)
  const wIn = take(4 * HIDDEN * HIDDEN)
  const wRec = take(4 * HIDDEN * HIDDEN)
  const bIn = take(4 * HIDDEN)
  const bRec = take(4 * HIDDEN)
  const wOut = take(HIDDEN)
  const bOut = take(1)[0]

  // Contexto + trozo + reflejo del final.
  const x = new Float32Array(CONTEXT + VAD_FRAME + CONTEXT)
  let filled = 0
  let h = new Float32Array(HIDDEN)
  const cell = new Float32Array(HIDDEN)
  const gates = new Float32Array(4 * HIDDEN)
  let prob = 0

  function run(): number {
    const end = CONTEXT + VAD_FRAME
    for (let i = 0; i < CONTEXT; i++) x[end + i] = x[end - 2 - i]
    const spec = new Float32Array(4 * BINS)
    for (let t = 0; t < 4; t++)
      for (let f = 0; f < BINS; f++) {
        let re = 0
        let im = 0
        const r = f * 256
        const j = (f + BINS) * 256
        for (let i = 0; i < 256; i++) {
          const v = x[t * 128 + i]
          re += v * stft[r + i]
          im += v * stft[j + i]
        }
        spec[t * BINS + f] = Math.sqrt(re * re + im * im)
      }
    const e = conv3(conv3(conv3(conv3(spec, BINS, w1, b1, 1), 128, w2, b2, 2), 64, w3, b3, 2), 64, w4, b4, 1)
    for (let o = 0; o < 4 * HIDDEN; o++) {
      let sum = bIn[o] + bRec[o]
      const r = o * HIDDEN
      for (let i = 0; i < HIDDEN; i++) sum += e[i] * wIn[r + i] + h[i] * wRec[r + i]
      gates[o] = sum
    }
    const next = new Float32Array(HIDDEN)
    let out = bOut
    for (let i = 0; i < HIDDEN; i++) {
      cell[i] = sigmoid(gates[HIDDEN + i]) * cell[i] + sigmoid(gates[i]) * Math.tanh(gates[2 * HIDDEN + i])
      next[i] = sigmoid(gates[3 * HIDDEN + i]) * Math.tanh(cell[i])
      if (next[i] > 0) out += next[i] * wOut[i]
    }
    h = next
    x.copyWithin(0, VAD_FRAME, end)
    return sigmoid(out)
  }

  return (pcm) => {
    for (let i = 0; i < pcm.length; ) {
      const n = Math.min(VAD_FRAME - filled, pcm.length - i)
      x.set(pcm.subarray(i, i + n), CONTEXT + filled)
      filled += n
      i += n
      if (filled === VAD_FRAME) {
        filled = 0
        prob = run()
      }
    }
    return prob
  }
}

let weights: Promise<Float32Array> | null = null

/**
 * Un detector nuevo para este uso del micrófono, listo en cuanto llegue el modelo (se baja una vez, del propio kywai).
 * Mientras tanto, o si falla, contesta undefined y quien lo usa decide por el volumen, como antes.
 */
export function voiceDetector(): (pcm: Float32Array) => number | undefined {
  weights ??= fetch(weightsUrl)
    .then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return new Float32Array(await r.arrayBuffer())
    })
    .catch((e) => {
      weights = null
      throw e
    })
  let detect: VoiceDetector | null = null
  weights
    .then((w) => void (detect = createVoiceDetector(w)))
    .catch((e) => console.warn('[voz] sin detector, se decide por el volumen:', (e as Error)?.message ?? e))
  return (pcm) => detect?.(pcm)
}
