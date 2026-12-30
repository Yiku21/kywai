import { create } from 'zustand'
import { FrameRelay, GATES, MIC_FRAME, MIC_RATE, NoiseGate, micLevel, type MicLevel } from './micDsp'

/**
 * Limpieza del micrófono en las llamadas entre amigos: quita el ruido de fondo, también el que cambia (teclas,
 * clics, golpes), en el equipo de quien habla y antes de enviar la voz. No usa ningún servidor ni cuesta créditos.
 *
 * El modelo es GTCRN (MIT, unos 200 KB de WebAssembly: `@sapphi-red/gtcrn-wasm`). Corre en el hilo de la interfaz con un
 * `ScriptProcessor` (como la voz en directo: un AudioWorklet no carga desde el archivo local de la app de escritorio) y
 * el WebAssembly viaja dentro del paquete, sin pedirlo por red. Cuesta un 4 % de un núcleo.
 */

const KEY = 'aicowork.llamada.limpieza-de-ruido'

function readStored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

interface MicLevelStore {
  level: MicLevel
  setLevel: (level: MicLevel) => void
}

/** El nivel elegido en Ajustes (en este dispositivo). Vale desde la próxima llamada. */
export const useMicLevel = create<MicLevelStore>((set) => ({
  level: micLevel(readStored()),
  setLevel: (level) => {
    try {
      localStorage.setItem(KEY, level)
    } catch {
      /* Sin almacenamiento: vale para esta sesión. */
    }
    set({ level })
  }
}))

/**
 * Cómo se abre el micrófono. Con la limpieza puesta se apaga el supresor del navegador (no hay que limpiar dos veces) y,
 * en «fuerte», también el control automático de volumen, que sube el ruido flojo entre palabras.
 */
export function micConstraints(level: MicLevel): MediaTrackConstraints {
  if (level === 'off') return { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  return { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: level === 'normal' }
}

/** El micrófono ya limpio: la pista que se envía y cómo soltarlo todo. */
export interface CleanMic {
  stream: MediaStream
  destroy: () => void
}

type Module = Awaited<ReturnType<typeof import('@sapphi-red/gtcrn-wasm').loadGtcrnModule>>
let model: Promise<{ module: Module; Processor: typeof import('@sapphi-red/gtcrn-wasm').GtcrnProcessor }> | null = null

/** El WebAssembly viene en el propio paquete como dirección «data:»: sin red ni archivos aparte. */
function wasmBytes(dataUrl: string): Uint8Array {
  const raw = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** Carga el modelo una vez (se queda para las llamadas siguientes). Si falla, la próxima vez vuelve a intentarlo. */
function loadModel(): NonNullable<typeof model> {
  model ??= (async () => {
    const [lib, wasm] = await Promise.all([import('@sapphi-red/gtcrn-wasm'), import('@sapphi-red/gtcrn-wasm/gtcrn.wasm?inline')])
    return { module: await lib.loadGtcrnModule({ wasmBinary: wasmBytes(wasm.default) }), Processor: lib.GtcrnProcessor }
  })().catch((e) => {
    model = null
    throw e
  })
  return model
}

/** Tramo de audio que pide el navegador por vez: 43 ms. Más pequeño se entrecorta si la interfaz anda ocupada. */
const BLOCK = 2048

/** Pasa el micrófono por el modelo y la puerta de ruido. Falla si no hay WebAssembly o audio: quien llama sigue sin limpiar. */
export async function openCleanMic(raw: MediaStream, level: Exclude<MicLevel, 'off'>): Promise<CleanMic> {
  const { module, Processor } = await loadModel()
  const ctx = new AudioContext({ sampleRate: MIC_RATE })
  let processor: InstanceType<typeof Processor> | null = null
  try {
    if (ctx.state === 'suspended') await ctx.resume()
    processor = new Processor(module, { sampleRate: MIC_RATE })
    const model = processor
    const relay = new FrameRelay(MIC_FRAME, (frame) => model.process(frame), BLOCK)
    const gate = new NoiseGate(GATES[level])
    const source = ctx.createMediaStreamSource(raw)
    const node = ctx.createScriptProcessor(BLOCK, 1, 1)
    const out = ctx.createMediaStreamDestination()
    node.onaudioprocess = (ev) => {
      const cleaned = relay.push(ev.inputBuffer.getChannelData(0))
      gate.run(cleaned)
      ev.outputBuffer.getChannelData(0).set(cleaned)
    }
    source.connect(node)
    node.connect(out)
    return {
      stream: out.stream,
      destroy: () => {
        node.onaudioprocess = null
        try {
          source.disconnect()
          node.disconnect()
        } catch {
          /* Ya estaba suelto. */
        }
        out.stream.getTracks().forEach((track) => track.stop())
        model.destroy()
        void ctx.close().catch(() => undefined)
      }
    }
  } catch (e) {
    processor?.destroy()
    void ctx.close().catch(() => undefined)
    throw e
  }
}

/**
 * Abre el micrófono según el nivel elegido. Si la limpieza no arranca (sin WebAssembly, sin audio…) se abre como antes,
 * con el supresor del navegador, y la llamada sigue: nunca se queda sin voz por esto.
 */
export async function openMic(level: MicLevel = useMicLevel.getState().level): Promise<{ raw: MediaStream; send: MediaStream; clean: CleanMic | null }> {
  const raw = await navigator.mediaDevices.getUserMedia({ audio: micConstraints(level) })
  if (level === 'off') return { raw, send: raw, clean: null }
  try {
    const clean = await openCleanMic(raw, level)
    return { raw, send: clean.stream, clean }
  } catch {
    raw.getTracks().forEach((track) => track.stop())
    const plain = await navigator.mediaDevices.getUserMedia({ audio: micConstraints('off') })
    return { raw: plain, send: plain, clean: null }
  }
}
