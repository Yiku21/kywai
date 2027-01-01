// «Resumen de mañana» (31 dic 2026): a la hora que elija la persona, un aviso con qué se hizo, qué quedó bloqueado, qué
// espera su decisión y cuánto se gastó. Aquí, los ajustes y las cuentas de horas. Apagado de fábrica.
import { zonaValida } from './calendario'

export interface AjustesDeResumen {
  /** «08:00». */
  hora: string
  /** Zona de quien lo encendió: kywai Cloud corre en otra. */
  zona?: string
}

export const RESUMEN_DE_FABRICA: AjustesDeResumen = { hora: '08:00' }

export function resumenValido(raw: unknown): AjustesDeResumen | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.hora)) return null
  const zona = zonaValida(o.zona)
  return { hora: o.hora, ...(zona ? { zona } : {}) }
}

/** El día («2026-12-31») y la hora («08:05») en la zona de quien lo encendió. */
export function relojEn(now: number, zona?: string): { dia: string; hora: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { ...(zona ? { timeZone: zona } : {}), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(now))
      .map((x) => [x.type, x.value])
  )
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

/** ¿Toca hoy? Ya pasó la hora y el de hoy no ha salido (si kywai estaba cerrado, sale al abrirlo). */
export function tocaResumen(a: AjustesDeResumen, ultimoDia: string | undefined, now: number): boolean {
  const { dia, hora } = relojEn(now, a.zona)
  return hora >= a.hora && dia !== ultimoDia
}
