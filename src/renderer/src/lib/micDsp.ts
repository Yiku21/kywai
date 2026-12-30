/**
 * Núcleo (sin navegador) del limpiador de micrófono de las llamadas entre amigos: lo que se calcula con las muestras.
 * El micrófono, el modelo y la conexión están en `micClean.ts`.
 *
 * El modelo (GTCRN, en WebAssembly) trabaja con tramos de 768 muestras a 48 kHz (16 ms) y quita el ruido que no es voz,
 * también el que cambia (teclas, clics, golpes). Detrás va una puerta de ruido: baja el sonido cuando no hay voz, para
 * que lo poco que deje pasar el modelo entre frases no se oiga.
 */

/** Cuánto limpia el micrófono: apagado (solo el supresor del navegador), normal o fuerte. */
export type MicLevel = 'off' | 'normal' | 'strong'

export const MIC_LEVELS: readonly MicLevel[] = ['off', 'normal', 'strong']

/** El valor guardado, o «normal» si no vale. */
export function micLevel(value: string | null | undefined): MicLevel {
  return MIC_LEVELS.includes(value as MicLevel) ? (value as MicLevel) : 'normal'
}

/** Frecuencia con la que se trabaja (la del modelo en su modo de 48 kHz). */
export const MIC_RATE = 48000
/** Muestras por tramo que pide el modelo a 48 kHz (16 ms). */
export const MIC_FRAME = 768

/** La puerta de ruido de cada nivel. Los umbrales son nivel eficaz (dB respecto al máximo). */
export interface GateSettings {
  /** Se abre cuando el nivel pasa de aquí. */
  openDb: number
  /** Empieza a cerrarse cuando baja de aquí. */
  closeDb: number
  /** Cuánto espera abierta tras la última voz (no corta el final de las palabras). */
  holdMs: number
  attackMs: number
  releaseMs: number
  /** Ganancia con la puerta cerrada (1 = nada, 0 = silencio). */
  floor: number
}

export const GATES: Record<Exclude<MicLevel, 'off'>, GateSettings> = {
  normal: { openDb: -54, closeDb: -60, holdMs: 250, attackMs: 4, releaseMs: 120, floor: 0.2 },
  strong: { openDb: -46, closeDb: -52, holdMs: 200, attackMs: 4, releaseMs: 90, floor: 0.04 }
}

const toLinear = (db: number): number => Math.pow(10, db / 10)

/** Puerta de ruido con retención: sigue el nivel de la señal y sube o baja la ganancia sin cortes bruscos. */
export class NoiseGate {
  private readonly open: number
  private readonly close: number
  private readonly holdSamples: number
  private readonly attack: number
  private readonly release: number
  private readonly level: number
  private energy = 0
  private gain = 1
  private hold = 0
  private opened = true

  constructor(
    private readonly settings: GateSettings,
    rate: number = MIC_RATE
  ) {
    this.open = toLinear(settings.openDb)
    this.close = toLinear(settings.closeDb)
    this.holdSamples = Math.round((settings.holdMs / 1000) * rate)
    this.attack = 1 - Math.exp(-1 / ((settings.attackMs / 1000) * rate))
    this.release = 1 - Math.exp(-1 / ((settings.releaseMs / 1000) * rate))
    // El nivel se mide con una ventana de unos 10 ms.
    this.level = 1 - Math.exp(-1 / (0.01 * rate))
  }

  /** Aplica la puerta a las muestras, en el sitio. */
  run(samples: Float32Array): void {
    const { floor } = this.settings
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i]
      this.energy += this.level * (x * x - this.energy)
      if (this.energy > this.open) {
        this.opened = true
        this.hold = this.holdSamples
      } else if (this.energy < this.close && this.opened) {
        if (this.hold > 0) this.hold--
        else this.opened = false
      }
      const target = this.opened ? 1 : floor
      this.gain += (target - this.gain) * (target > this.gain ? this.attack : this.release)
      samples[i] = x * this.gain
    }
  }
}

/**
 * Pasa el sonido por una función que solo admite tramos de tamaño fijo (el modelo), con bloques de cualquier tamaño: lo
 * que entra sale con la misma longitud, retrasado un tramo. El primer tramo sale en silencio.
 */
export class FrameRelay {
  private readonly pending: Float32Array
  private filled = 0
  private ready: Float32Array
  private readyFrom = 0
  private readyTo = 0

  constructor(
    private readonly frame: number,
    private readonly process: (frame: Float32Array) => Float32Array,
    maxBlock = 4096
  ) {
    this.pending = new Float32Array(frame)
    this.ready = new Float32Array(frame + maxBlock + frame)
    // Un tramo de silencio por delante: así siempre hay algo que sacar sin quedarse corto.
    this.readyTo = frame
  }

  /** Mete un bloque y devuelve otro de la misma longitud con lo ya limpio. */
  push(block: Float32Array): Float32Array {
    for (let i = 0; i < block.length; ) {
      const take = Math.min(this.frame - this.filled, block.length - i)
      this.pending.set(block.subarray(i, i + take), this.filled)
      this.filled += take
      i += take
      if (this.filled === this.frame) {
        const cleaned = this.process(this.pending)
        this.ensureRoom(cleaned.length)
        this.ready.set(cleaned, this.readyTo)
        this.readyTo += cleaned.length
        this.filled = 0
      }
    }
    const out = new Float32Array(block.length)
    const have = this.readyTo - this.readyFrom
    const give = Math.min(have, block.length)
    out.set(this.ready.subarray(this.readyFrom, this.readyFrom + give))
    this.readyFrom += give
    return out
  }

  private ensureRoom(extra: number): void {
    if (this.readyTo + extra <= this.ready.length) return
    // Primero se tira lo ya entregado; si aun así no cabe (un bloque enorme), se agranda.
    const kept = this.readyTo - this.readyFrom
    const room = kept + extra > this.ready.length ? new Float32Array((kept + extra) * 2) : this.ready
    room.set(this.ready.subarray(this.readyFrom, this.readyTo))
    this.ready = room
    this.readyTo = kept
    this.readyFrom = 0
  }
}
