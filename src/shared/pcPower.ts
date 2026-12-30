// «Conectar kywai cloud con este PC»: cuánta potencia tiene cada equipo conectado y a cuál le toca cada parte de un
// pedido. No hay reglas del tipo «sin este sistema o esta tarjeta no sirve»: cualquier equipo conectado puede hacer lo
// que tenga instalado, y lo que cambia es cuánto se espera que tarde. Al principio se estima por lo que tiene (tarjeta
// gráfica, memoria y núcleos); en cuanto un equipo termina trabajos de un tipo, manda lo que tardó de verdad. Gana el
// que lo terminaría antes contando lo que ya tiene en cola, y la nube queda siempre de respaldo (lo decide quien llama).
import type { HardwareInfo } from './modelAdvisor'

/** Los tipos de trabajo pesado que puede hacer un equipo para la nube. */
export type PcWork = 'imagen' | 'video' | 'instalar'

/** Lo que se sabe de un equipo candidato para un trabajo. */
export interface PcCandidate {
  id: string
  name: string
  hardware?: HardwareInfo
  /** Trabajos suyos sin terminar (en cola o haciéndose). */
  pending: number
  /** Segundos medidos de este tipo de trabajo en este equipo (media de los últimos), si ya hizo alguno. */
  measured?: number
  /** Segundos que lleva sin que nadie toque el teclado ni el ratón (si la persona está delante, molesta menos usar otro). */
  idleSec?: number
}

/** Potencia de la tarjeta gráfica, en una escala propia (0: sin tarjeta que ayude). */
export function gpuPower(hw: HardwareInfo | undefined): number {
  const gpu = hw?.gpu
  if (!gpu) return 0
  if (gpu.kind === 'nvidia') return Math.max(20, (gpu.vramGB ?? 6) * 10)
  // Apple Silicon: la memoria es de la tarjeta y del procesador a la vez.
  if (gpu.kind === 'apple') return Math.max(16, (hw?.ramGB ?? 8) * 4)
  return 8
}

/** Potencia total para un tipo de trabajo (cuanto más, antes termina). Nunca es 0: un equipo sin tarjeta también hace. */
export function workPower(hw: HardwareInfo | undefined, work: PcWork): number {
  const cores = Math.max(1, hw?.cores ?? 4)
  if (work === 'instalar') return 10
  if (work === 'imagen') return Math.max(5, gpuPower(hw) + cores)
  return Math.max(5, gpuPower(hw) + cores * 2)
}

/** Lo que se espera que tarde un trabajo antes de haber medido ninguno (segundos). */
export function estimateSeconds(hw: HardwareInfo | undefined, work: PcWork): number {
  const base = work === 'imagen' ? 2400 : work === 'video' ? 36000 : 300
  return Math.round(base / workPower(hw, work))
}

/**
 * Cuándo terminaría este equipo un trabajo nuevo: lo que tarda uno (medido o estimado) por los que tiene delante más
 * este. Si la persona lo está usando ahora mismo, cuenta un poco más (mejor que trabaje el que está libre).
 */
export function finishSeconds(c: PcCandidate, work: PcWork): number {
  const one = c.measured && c.measured > 0 ? c.measured : estimateSeconds(c.hardware, work)
  const inUse = typeof c.idleSec === 'number' && c.idleSec < 60 ? 1.25 : 1
  return one * (1 + Math.max(0, c.pending)) * inUse
}

/** Media que se va moviendo: lo último pesa más, para seguir al equipo si cambia (otro modelo, otra carga). */
export function blendSeconds(previous: number | undefined, latest: number): number {
  if (!(latest > 0)) return previous ?? 0
  return previous && previous > 0 ? Math.round((previous * 0.6 + latest * 0.4) * 10) / 10 : Math.round(latest * 10) / 10
}

/** Cómo va un equipo para cada tipo de trabajo, para la línea de Ajustes («Rápido para imágenes y vídeo»). */
export type PcSpeed = 'rapido' | 'bien' | 'lento'

export function pcSpeed(hw: HardwareInfo | undefined, work: 'imagen' | 'video'): PcSpeed {
  const s = estimateSeconds(hw, work)
  if (work === 'imagen') return s <= 30 ? 'rapido' : s <= 90 ? 'bien' : 'lento'
  return s <= 450 ? 'rapido' : s <= 1200 ? 'bien' : 'lento'
}

/** El nombre corto del equipo por lo que tiene («Apple M4 · 16 GB», «NVIDIA RTX 4070 · 12 GB · 32 GB»). */
export function pcLabel(hw: HardwareInfo | undefined): string {
  if (!hw) return ''
  const cpu = hw.cpu.replace(/\(R\)|\(TM\)|CPU|@.*$|\s+Processor/gi, '').replace(/\s+/g, ' ').trim()
  const parts = [hw.gpu?.kind === 'apple' ? hw.gpu.name || cpu : cpu, `${Math.round(hw.ramGB)} GB`]
  if (hw.gpu && hw.gpu.kind !== 'apple') parts.push(hw.gpu.vramGB ? `${hw.gpu.name} ${hw.gpu.vramGB} GB` : hw.gpu.name)
  return parts.filter(Boolean).join(' · ')
}

/**
 * La frase de Ajustes sobre lo que da de sí el equipo (texto en español con sus huecos, para traducir con tr/t).
 * Nunca dice «no sirve»: como mucho, que algo irá más despacio.
 */
export function pcVerdict(hw: HardwareInfo | undefined): string {
  if (!hw) return 'Mirando qué tiene este equipo…'
  const img = pcSpeed(hw, 'imagen')
  const vid = pcSpeed(hw, 'video')
  if (img === 'rapido' && vid === 'rapido') return 'Rápido para imágenes y vídeo'
  if (img === 'lento' && vid === 'lento') return 'Sirve para todo; lo pesado irá más despacio que en un equipo con tarjeta gráfica'
  if (img === 'lento') return 'Va bien para vídeo y voz; las imágenes irán más despacio sin tarjeta gráfica'
  return 'Va bien para imágenes y vídeo'
}
