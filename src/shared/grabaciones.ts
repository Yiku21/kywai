// Grabaciones de kywai pocket (21 dic 2026): la placa graba una reunión o una nota sin parar y la manda a kywai
// mientras graba. Al terminar quedan el audio, la transcripción completa y un resumen sencillo de Nia, con un nombre
// según lo que se habló. Se ven en la sección «Grabaciones», por días. Motor: main/grabaciones.ts.

import { locale, t } from './i18n'

/** Carpeta del proyecto «kywai pocket» donde queda cada grabación (una subcarpeta por grabación). */
export const CARPETA_GRABACIONES = 'grabaciones'

/** Con menos palabras que estas no hay nada que resumir, ni de donde sacar un nombre fiable. */
export const PALABRAS_RESUMEN = 12

/** Por debajo de esta seguridad de Whisper (0 a 1) el texto se enseña como dudoso. Lo normal al oír bien es 0,7 o más. */
export const CONFIANZA_BAJA = 0.55

export type GrabacionTipo = 'reunion' | 'nota'
/** grabando: llega audio · procesando: transcribe y resume · lista · error: el audio está, falló la transcripción. */
export type GrabacionEstado = 'grabando' | 'procesando' | 'lista' | 'error'

export interface TramoGrabacion {
  /** Segundo de la grabación en que empieza. */
  s: number
  texto: string
  /** Quién lo dice: posición en las voces de la grabación. Sin ella, no se sabe. */
  voz?: number
  /** Lo seguro que está Whisper de lo que oyó (0 a 1); falta en las antiguas y si no lo dijo. */
  confianza?: number
}

/** Una de las personas que hablan en una grabación. */
export interface VozGrabacion {
  /** Vacío mientras no se le ponga: se enseña «Persona 1», «Persona 2»… */
  nombre: string
  /** Cuánto habla, en total. */
  segundos: number
}

export interface Grabacion {
  id: string
  /** Proyecto y carpeta relativa a él: con ellos se piden el audio y los documentos. */
  projectId: string
  carpeta: string
  tipo: GrabacionTipo
  estado: GrabacionEstado
  /** El que puso Nia o la persona. Vacío: se enseña con su fecha (tituloGrabacion). */
  nombre: string
  /** Cuándo empezó (ms desde 1970). */
  inicio: number
  /** Lo que dura el archivo de audio (mientras graba, lo que ha llegado). */
  segundos: number
  /** Archivo del audio dentro de su carpeta, cuando ya se puede oír. */
  audio?: string
  /** Hay resumen de Nia. */
  resumida?: boolean
  /** Se cortó antes de que la placa la cerrara (sin batería, sin red…): lo que llegó está guardado. */
  incompleta?: boolean
  /** Casi todo se oyó mal: la transcripción puede no ser lo que se dijo. */
  dudosa?: boolean
  error?: string
}

export interface GrabacionDetalle extends Grabacion {
  resumen: string
  tramos: TramoGrabacion[]
  /** Quién habla; vacío si no se pudo separar (o es de antes del 27 dic 2026). */
  voces: VozGrabacion[]
}

/** Lo que Whisper no oyó bien. */
export const tramoDudoso = (x: TramoGrabacion): boolean => x.confianza !== undefined && x.confianza < CONFIANZA_BAJA

const cuantas = (texto: string): number => texto.split(/\s+/).filter(Boolean).length

/** Si la transcripción entera es poco fiable: al menos la mitad de lo que se dijo se oyó mal. */
export function transcripcionDudosa(tramos: TramoGrabacion[], segundos: number): boolean {
  const total = tramos.reduce((n, x) => n + cuantas(x.texto), 0)
  if (!total) return false
  // Sin el dato de Whisper (las antiguas): un audio de un suspiro, o cuatro palabras sueltas en uno largo, no son de fiar.
  if (tramos.every((x) => x.confianza === undefined)) return total < PALABRAS_RESUMEN && (segundos < 5 || (segundos >= 15 && total / segundos < 0.5))
  return tramos.reduce((n, x) => n + (tramoDudoso(x) ? cuantas(x.texto) : 0), 0) * 2 >= total
}

/** La hora con dos cifras donde se usan 24 horas: «0:20» parecía una duración (27 dic 2026). */
export function formatoHora(): { hour: 'numeric' | '2-digit'; minute: '2-digit' } {
  return { hour: new Intl.DateTimeFormat(locale(), { hour: 'numeric' }).resolvedOptions().hour12 ? 'numeric' : '2-digit', minute: '2-digit' }
}

/** Su nombre o, si no tiene, «Grabación del 24 dic, 00:20». `zona`: segundos con UTC, si no es la de este equipo. */
export function tituloGrabacion(g: Pick<Grabacion, 'nombre' | 'tipo' | 'inicio'>, zona?: number): string {
  if (g.nombre) return g.nombre
  const fecha = new Date(g.inicio + (zona ?? 0) * 1000).toLocaleString(locale(), { day: 'numeric', month: 'short', ...formatoHora(), ...(zona === undefined ? {} : { timeZone: 'UTC' }) })
  return g.tipo === 'nota' ? t('Nota de voz del {fecha}', { fecha }) : t('Grabación del {fecha}', { fecha })
}

/** 75 → «1:15»; 3675 → «1:01:15». */
export function duracion(segundos: number): string {
  const n = Math.max(0, Math.floor(segundos))
  const h = Math.floor(n / 3600)
  const m = Math.floor((n % 3600) / 60)
  const s = String(n % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Las grabaciones por días (en la hora de quien mira), de la más nueva a la más antigua. */
export function porDias<T extends Pick<Grabacion, 'inicio'>>(lista: T[]): { dia: number; grabaciones: T[] }[] {
  const dias = new Map<number, T[]>()
  for (const g of [...lista].sort((a, b) => b.inicio - a.inicio)) {
    const dia = new Date(g.inicio).setHours(0, 0, 0, 0)
    dias.set(dia, [...(dias.get(dia) ?? []), g])
  }
  return [...dias].map(([dia, grabaciones]) => ({ dia, grabaciones }))
}
