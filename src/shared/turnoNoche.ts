// Turno de noche: tareas del Tablero que esperan a la noche, con un tope de cuota. Aquí, lo que comparten el motor
// (src/main/turnoNoche.ts) y la interfaz: los ajustes y las cuentas de horas y de cuota. Apagado de fábrica.
import { zonaValida } from './calendario'
import type { QuotaInfo } from './types'

export interface TurnoNoche {
  /** Hora a la que empieza y a la que deja de coger tareas (0 a 23). */
  desde: number
  hasta: number
  /** Cuánta cuota puede gastar cada agente en una noche (puntos de su %, 5 a 100). */
  tope: number
  /** Zona horaria de quien lo encendió: kywai Cloud corre en otra. */
  zona?: string
}

export const TURNO_DE_FABRICA: TurnoNoche = { desde: 23, hasta: 7, tope: 20 }
export const TOPES_DE_NOCHE = [5, 10, 20, 30, 50]

const hora = (h: unknown): h is number => typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23

/** Los ajustes que llegan de la interfaz o del archivo; null si no valen (o está apagado). */
export function turnoValido(raw: unknown): TurnoNoche | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (!hora(o.desde) || !hora(o.hasta) || o.desde === o.hasta) return null
  if (typeof o.tope !== 'number' || !Number.isFinite(o.tope) || o.tope < 5 || o.tope > 100) return null
  const zona = zonaValida(o.zona)
  return { desde: o.desde, hasta: o.hasta, tope: Math.round(o.tope), ...(zona ? { zona } : {}) }
}

function horaEn(now: number, zona: string | undefined): number {
  const p = new Intl.DateTimeFormat('en-US', { ...(zona ? { timeZone: zona } : {}), hourCycle: 'h23', hour: '2-digit' }).formatToParts(new Date(now))
  return Number(p.find((x) => x.type === 'hour')?.value ?? 0) % 24
}

/** ¿Es hora del turno? Vale cruzando la medianoche (23 a 7) o sin cruzarla (1 a 5). */
export function enTurno(t: TurnoNoche, now: number): boolean {
  const h = horaEn(now, t.zona)
  return t.desde < t.hasta ? h >= t.desde && h < t.hasta : h >= t.desde || h < t.hasta
}

/** Lo que dura el turno, en horas. */
export const horasDeTurno = (t: TurnoNoche): number => (t.hasta - t.desde + 24) % 24

/** Falta poco para que empiece (menos de `horas`): el equipo no debe dormirse si hay tareas para la noche. */
export function turnoCerca(t: TurnoNoche, now: number, horas: number): boolean {
  if (enTurno(t, now)) return true
  const faltan = (t.desde - horaEn(now, t.zona) + 24) % 24
  return faltan <= horas
}

/** Lo que le queda a una cuota, para restar: su % o, si va por créditos o saldo, la cantidad. null si no se sabe. */
export function quedaDe(q: QuotaInfo): { queda: number; en: 'pct' | 'cantidad' } | null {
  if (q.unlimited || q.credits?.unlimited) return null
  if (q.remainingPct !== null) return { queda: q.remainingPct, en: 'pct' }
  if (q.credits) return { queda: q.credits.total, en: 'cantidad' }
  if (q.money) return { queda: q.money.amount, en: 'cantidad' }
  return null
}

/** Lo apuntado de una cuota durante la noche: con cuánto empezó, lo último visto y lo gastado (en la misma unidad). */
export interface GastoDeCuota {
  label: string
  en: 'pct' | 'cantidad'
  inicio: number
  ultimo: number
  gastado: number
}

/** Suma lo que bajó cada cuota desde la última vez. Si sube es que se renovó o se recargó: lo gastado se conserva. */
export function sumarGasto(antes: Record<string, GastoDeCuota>, quotas: QuotaInfo[]): Record<string, GastoDeCuota> {
  const out = { ...antes }
  for (const q of quotas) {
    const ahora = quedaDe(q)
    if (!ahora) continue
    const g = out[q.id]
    out[q.id] =
      g && g.en === ahora.en
        ? { ...g, ultimo: ahora.queda, gastado: g.gastado + Math.max(0, g.ultimo - ahora.queda) }
        : { label: q.label, en: ahora.en, inicio: ahora.queda, ultimo: ahora.queda, gastado: 0 }
  }
  return out
}

/** Lo gastado en %, redondeado. Los créditos y el saldo se comparan con lo que había al empezar. */
export function pctGastado(g: GastoDeCuota): number {
  const pct = g.en === 'pct' ? g.gastado : g.inicio > 0 ? (g.gastado / g.inicio) * 100 : 0
  return Math.round(pct * 10) / 10
}

/** La primera cuota que llegó al tope, o null. */
export function llegoAlTope(gasto: Record<string, GastoDeCuota>, tope: number): GastoDeCuota | null {
  return Object.values(gasto).find((g) => pctGastado(g) >= tope) ?? null
}
