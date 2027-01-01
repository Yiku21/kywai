import type { CostSettings, UsageRun } from './types'
import { callCost, dayStart } from './costs'

export interface TodayUsage {
  /** Tokens de hoy (entrada + salida; si el agente no los cuenta, la estimación). */
  tokens: number
  /** De esos tokens, los que el modelo ya había leído y vuelve a usar (caché): valen mucho menos. */
  cached: number
  /** Valor de hoy a precios de API, en dólares (solo lo que tiene precio conocido). */
  usd: number
  /** Algo de hoy es estimado o no tiene precio: el valor es un mínimo. */
  approx: boolean
  calls: number
}

/**
 * Lo gastado hoy (idea de Orca: el consumo a la vista en la barra de abajo). Cuenta las llamadas de hoy aunque la
 * petición empezara ayer. Con `from`, desde ese momento (el «Resumen de mañana»).
 */
export function todayUsage(runs: Iterable<UsageRun>, now: number, costs?: CostSettings, from = dayStart(now)): TodayUsage {
  const out: TodayUsage = { tokens: 0, cached: 0, usd: 0, approx: false, calls: 0 }
  for (const run of runs) {
    if ((run.finishedAt ?? now) < from) continue
    for (const call of run.calls) {
      if (call.ts < from) continue
      out.calls++
      out.tokens += call.noTokens ? (call.estInput ?? 0) + (call.estOutput ?? 0) : call.input + call.output
      if (!call.noTokens) out.cached += Math.min(call.cached, call.input)
      const cost = callCost(call, costs)
      if (cost.usd == null) out.approx = true
      else {
        out.usd += cost.usd
        if (cost.source === 'estimated') out.approx = true
      }
    }
  }
  return out
}

/** 1234 → «1,2 k», 2_500_000 → «2,5 M». */
export function shortTokens(n: number, loc = 'es-ES'): string {
  const fmt = (v: number): string => new Intl.NumberFormat(loc, { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v)
  if (n >= 1_000_000) return `${fmt(n / 1_000_000)} M`
  if (n >= 1_000) return `${fmt(n / 1_000)} k`
  return String(Math.round(n))
}
