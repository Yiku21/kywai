// Cuentas del registro de consumo: totales, reparto por agente, cuota gastada y exportación a CSV.
import type { CostSettings, QuotaSnapshot, UsageCall, UsageRun } from '@shared/types'
import { baseAgentId } from '@shared/agentQuality'
import { callCost } from '@shared/costs'
import { locale, t } from '@/lib/i18n'
import { serverNow } from './serverClock'

/** Tokens de una llamada (entrada + salida). */
export const callTokens = (c: UsageCall): number => c.input + c.output

/** Tokens «nuevos»: sin la entrada leída de caché, que cuesta mucho menos. */
export const freshTokens = (c: UsageCall): number => Math.max(0, c.input - c.cached) + c.output

export function runDuration(r: UsageRun, now = serverNow()): number {
  return Math.max(0, (r.finishedAt ?? now) - r.startedAt - (r.pausedMs ?? 0))
}

export interface QuotaDelta {
  groupId: string
  group: string
  window: string
  label: string
  /** Puntos de porcentaje gastados durante la petición. */
  delta: number
}

/** Cuánto subió el uso de cada ventana de cuota entre el antes y el después (si no se renovó por medio). */
export function quotaDeltas(before?: QuotaSnapshot, after?: QuotaSnapshot): QuotaDelta[] {
  if (!before || !after) return []
  const out: QuotaDelta[] = []
  for (const [groupId, b] of Object.entries(before)) {
    const a = after[groupId]
    if (!a) continue
    for (const wb of b.windows) {
      const wa = a.windows.find((w) => w.name === wb.name)
      if (!wa) continue
      if (wb.resetsAt != null && wa.resetsAt != null && Math.abs(wa.resetsAt - wb.resetsAt) > 15 * 60_000) continue
      out.push({ groupId, group: b.label, window: wb.name, label: wb.label, delta: Math.max(0, Math.round((wa.usedPct - wb.usedPct) * 10) / 10) })
    }
  }
  return out
}

/** Nombre corto de una ventana de cuota: «5 h», «semana», «semana Fable». */
export function shortWindow(label: string): string {
  if (/5\s*h/i.test(label)) return '5 h'
  if (/^ventana semanal$/i.test(label)) return 'semana'
  const m = label.match(/^semanal \((.+)\)$/i)
  if (m) return t('semana {n}', { n: m[1] })
  return label.replace(/^ventana de /i, '')
}

/** «Claude 5 h +5 %» (con espacios que no se parten). */
export function deltaText(d: QuotaDelta): string {
  return `${d.group} ${shortWindow(d.label)} +${d.delta.toLocaleString(locale())} %`.replace(/ (?=\+)/, ' ')
}

export interface AgentTotals {
  key: string
  name: string
  provider: string
  calls: number
  failed: number
  input: number
  output: number
  cached: number
  tokens: number
  durationMs: number
  noTokens: boolean
}

export interface QuotaTotal {
  key: string
  group: string
  label: string
  delta: number
  /** Peticiones en las que se pudo medir. */
  runs: number
}

export interface UsageTotals {
  runs: number
  ok: number
  failed: number
  cancelled: number
  running: number
  /** Suma de lo que tardó cada petición (tiempo real). */
  wallMs: number
  /** Suma del tiempo de todas las llamadas (los agentes trabajan a la vez: puede ser mayor que el real). */
  agentMs: number
  calls: number
  failedCalls: number
  input: number
  output: number
  cached: number
  tokens: number
  freshTokens: number
  /** Tokens de planificar (coste de coordinar el equipo). */
  planTokens: number
  /** Tokens de llamadas que fallaron (gastados sin resultado). */
  wastedTokens: number
  /** Tokens de comprobar resultados (llamadas de verificar que acabaron bien). */
  verifyTokens: number
  /** Tokens de hacer las tareas (llamadas de tarea que acabaron bien). */
  workTokens: number
  /** Tokens que los agentes no tuvieron que leer gracias a las salidas recortadas (v1.30.42). */
  trimmedTokens: number
  /** Llamadas en las que kywai recortó alguna salida. */
  trimmedCalls: number
  /** Avisos de bucle (v1.30.43). */
  loops: number
  noTokenCalls: number
  byAgent: AgentTotals[]
  quota: QuotaTotal[]
}

export function summarize(runs: UsageRun[], now = serverNow()): UsageTotals {
  const t: UsageTotals = {
    runs: runs.length,
    ok: 0,
    failed: 0,
    cancelled: 0,
    running: 0,
    wallMs: 0,
    agentMs: 0,
    calls: 0,
    failedCalls: 0,
    input: 0,
    output: 0,
    cached: 0,
    tokens: 0,
    freshTokens: 0,
    planTokens: 0,
    wastedTokens: 0,
    verifyTokens: 0,
    workTokens: 0,
    trimmedTokens: 0,
    trimmedCalls: 0,
    loops: 0,
    noTokenCalls: 0,
    byAgent: [],
    quota: []
  }
  const agents = new Map<string, AgentTotals>()
  const quota = new Map<string, QuotaTotal>()
  for (const r of runs) {
    t[r.status === 'ok' ? 'ok' : r.status === 'failed' ? 'failed' : r.status === 'cancelled' ? 'cancelled' : 'running']++
    t.wallMs += runDuration(r, now)
    for (const c of r.calls) {
      const tokens = callTokens(c)
      t.calls++
      t.agentMs += c.durationMs
      t.input += c.input
      t.output += c.output
      t.cached += c.cached
      t.tokens += tokens
      t.freshTokens += freshTokens(c)
      if (c.kind === 'plan') t.planTokens += tokens
      if (!c.ok) {
        t.failedCalls++
        t.wastedTokens += tokens
      } else if (c.kind === 'verify') t.verifyTokens += tokens
      else if (c.kind === 'task') t.workTokens += tokens
      if (c.trimmedTokens) {
        t.trimmedTokens += c.trimmedTokens
        t.trimmedCalls++
      }
      if (c.loops) t.loops += c.loops
      if (c.noTokens) t.noTokenCalls++
      const key = `${c.provider}:${c.agentName}`
      const a = agents.get(key) ?? {
        key,
        name: c.agentName,
        provider: c.provider,
        calls: 0,
        failed: 0,
        input: 0,
        output: 0,
        cached: 0,
        tokens: 0,
        durationMs: 0,
        noTokens: false
      }
      a.calls++
      if (!c.ok) a.failed++
      a.input += c.input
      a.output += c.output
      a.cached += c.cached
      a.tokens += tokens
      a.durationMs += c.durationMs
      a.noTokens ||= !!c.noTokens
      agents.set(key, a)
    }
    for (const d of quotaDeltas(r.quotaBefore, r.quotaAfter)) {
      const key = `${d.groupId}:${d.window}`
      const q = quota.get(key) ?? { key, group: d.group, label: d.label, delta: 0, runs: 0 }
      q.delta = Math.round((q.delta + d.delta) * 10) / 10
      q.runs++
      quota.set(key, q)
    }
  }
  t.byAgent = [...agents.values()].sort((a, b) => b.tokens - a.tokens || b.calls - a.calls)
  t.quota = [...quota.values()]
  return t
}

/** «1,2 M», «184 k», «950». */
export function compactTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString(locale(), { maximumFractionDigits: 1 })} M`
  if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString(locale())} k`
  if (n >= 1000) return `${(n / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })} k`
  return String(n)
}

/**
 * Cuánto duró cada paso de una petición, de reloj (las llamadas de un mismo paso que van a la vez no se suman dos
 * veces): coordinar (triaje, plan, respuesta), trabajar (las tareas) y revisar. Solo los pasos que hubo.
 */
export function stepTimes(calls: UsageCall[]): { step: 'plan' | 'task' | 'verify'; ms: number }[] {
  const out: { step: 'plan' | 'task' | 'verify'; ms: number }[] = []
  for (const step of ['plan', 'task', 'verify'] as const) {
    const spans = calls.filter((c) => c.kind === step && c.durationMs > 0).map((c) => [c.ts - c.durationMs, c.ts] as const).sort((a, b) => a[0] - b[0])
    let ms = 0
    let end = -Infinity
    for (const [a, b] of spans) {
      if (b <= end) continue
      ms += b - Math.max(a, end)
      end = b
    }
    if (ms > 0) out.push({ step, ms })
  }
  return out
}

/** Parte de los tokens que se leyeron de caché (cuestan mucho menos): de 0 a 1. */
export function cachedShare(calls: UsageCall[]): number {
  const input = calls.reduce((n, c) => n + (c.noTokens ? 0 : c.input), 0)
  const total = calls.reduce((n, c) => n + callTokens(c), 0)
  const cached = calls.reduce((n, c) => n + (c.noTokens ? 0 : c.cached), 0)
  return total > 0 && input > 0 ? Math.min(1, cached / total) : 0
}

/** «45 s», «12 min», «1 h 05 min». */
export function shortDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

const STATUS_LABEL: Record<UsageRun['status'], string> = { running: t('en marcha'), ok: t('bien'), failed: t('con errores'), cancelled: t('cancelada') }

export function statusLabel(s: UsageRun['status']): string {
  return STATUS_LABEL[s]
}

function csvCell(v: string | number): string {
  const s = String(v)
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Una fila por llamada a un agente, con los datos de su petición (para abrirlo en Excel o Numbers). */
export function usageCsv(runs: UsageRun[], costs?: CostSettings): string {
  const head = [
    'fecha',
    'proyecto',
    'peticion',
    'estado_peticion',
    'duracion_peticion_s',
    'cuota_gastada',
    'tipo',
    'agente',
    'proveedor',
    'modelo',
    'tokens_entrada',
    'tokens_salida',
    'tokens_cache',
    'duracion_llamada_s',
    'llamada_ok',
    'coste_api_usd',
    'coste_origen'
  ]
  const rows = [head.join(',')]
  for (const r of runs) {
    const quota = quotaDeltas(r.quotaBefore, r.quotaAfter)
      .map((d) => `${d.group} ${d.label} +${d.delta}%`)
      .join(' · ')
    const base = [new Date(r.startedAt).toISOString(), r.projectName, r.request, statusLabel(r.status), Math.round(runDuration(r) / 1000), quota]
    for (const c of r.calls) {
      rows.push(
        [
          ...base,
          c.kind === 'plan' ? 'planificar' : c.kind === 'verify' ? 'verificar' : 'tarea',
          c.agentName,
          c.provider,
          c.model ?? '',
          c.noTokens ? '' : c.input,
          c.noTokens ? '' : c.output,
          c.noTokens ? '' : c.cached,
          Math.round(c.durationMs / 1000),
          c.ok ? 'si' : 'no',
          ...(() => {
            const cost = callCost(c, costs)
            const origin = { real: 'cli', price: 'tabla', estimated: 'estimado', free: 'gratis', unpriced: 'sin_precio' }[cost.source]
            return [cost.usd == null ? '' : Math.round(cost.usd * 1e6) / 1e6, origin]
          })()
        ]
          .map(csvCell)
          .join(',')
      )
    }
  }
  return `${rows.join('\n')}\n`
}

/** Una fila de «Modelos» → Uso: lo que llevó un agente o un modelo en el periodo. */
export interface UsageRow {
  key: string
  name: string
  calls: number
  tokens: number
  input: number
  output: number
  failed: number
  durationMs: number
  /** Valor a precios de API de las llamadas con precio, en dólares; null si ninguna lo tiene. */
  usd: number | null
  /** La mitad o más de ese valor sale de tokens estimados. */
  approx: boolean
  /** Parte del total del periodo, 0..1. */
  share: number
  /** Tokens por llamada (solo las que informan tokens); null si ninguna los informa. */
  perCall: number | null
  /** Parte de la entrada leída de caché, 0..1; null sin entrada. */
  cached: number | null
}

/** Reparto del consumo desde `from`, por agente (sus copias y sub-agentes cuentan con él) o por modelo. */
export function usageRows(runs: UsageRun[], from: number, by: 'agent' | 'model', costs?: CostSettings): UsageRow[] {
  const acc = new Map<string, { name: string; calls: number; failed: number; durationMs: number; priced: number; usd: number; estimated: number; told: number; input: number; output: number; cached: number }>()
  for (const run of runs)
    for (const c of run.calls) {
      if (c.ts < from) continue
      const key = by === 'agent' ? baseAgentId(c.agentId) : (c.model ?? '')
      const row = acc.get(key) ?? { name: by === 'agent' ? c.agentName : key, calls: 0, failed: 0, durationMs: 0, priced: 0, usd: 0, estimated: 0, told: 0, input: 0, output: 0, cached: 0 }
      // El nombre del agente, no el de su copia («Claude 2»).
      if (by === 'agent' && c.agentId === key) row.name = c.agentName
      row.calls++
      if (!c.ok) row.failed++
      row.durationMs += c.durationMs
      const cost = callCost(c, costs)
      if (cost.usd != null) {
        row.priced++
        row.usd += cost.usd
        if (cost.source === 'estimated') row.estimated += cost.usd
      }
      if (!c.noTokens) {
        row.told++
        row.input += c.input
        row.output += c.output
        row.cached += c.cached
      }
      acc.set(key, row)
    }
  const total = [...acc.values()].reduce((n, r) => n + r.input + r.output, 0)
  return [...acc]
    .map(([key, r]) => {
      const tokens = r.input + r.output
      return { key, name: r.name, calls: r.calls, tokens, input: r.input, output: r.output, failed: r.failed, durationMs: r.durationMs, usd: r.priced ? r.usd : null, approx: r.estimated > 0 && r.estimated >= r.usd / 2, share: total ? tokens / total : 0, perCall: r.told ? tokens / r.told : null, cached: r.input ? Math.min(1, r.cached / r.input) : null }
    })
    .sort((a, b) => b.tokens - a.tokens || b.calls - a.calls)
}

const DAY = 24 * 3600_000

const midnight = (ts: number): number => new Date(ts).setHours(0, 0, 0, 0)

/** Las columnas de una gráfica por días, de `from` a hoy: un día cada una o, si no caben, semanas enteras. */
export interface DayColumns {
  /** Medianoche del primer día de cada columna. */
  starts: number[]
  /** Días que junta cada columna. */
  step: number
  /** La columna de un momento; -1 si queda fuera. */
  at: (ts: number) => number
}

export function dayColumns(from: number, now: number, maxColumns = 92): DayColumns {
  const first = midnight(Math.min(from, now))
  // Redondeado: los días del cambio de hora duran 23 o 25 h.
  const dayOf = (ts: number): number => Math.round((midnight(ts) - first) / DAY)
  const days = dayOf(now) + 1
  const step = days <= maxColumns ? 1 : Math.ceil(days / maxColumns / 7) * 7
  const starts = Array.from({ length: Math.ceil(days / step) }, (_, i) => midnight(first + i * step * DAY + DAY / 2))
  return {
    starts,
    step,
    at: (ts) => {
      const d = dayOf(ts)
      return d < 0 || d >= days ? -1 : Math.floor(d / step)
    }
  }
}

/** «3 nov», o «3 nov – 9 nov» si la columna junta varios días. */
export function columnLabel(start: number, step: number, now: number): string {
  const label = (ts: number): string => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
  return step === 1 ? label(start) : `${label(start)} – ${label(Math.min(now, start + (step - 1) * DAY + DAY / 2))}`
}

/** Peticiones terminadas que hacen falta de un modo (y de Automático) para decir cuánto gasta. */
export const EFFORT_MIN_RUNS = 5

/**
 * Cuántas veces más (o menos) gasta cada modo del selector de esfuerzo que Automático: la mediana de tus peticiones
 * terminadas de cada uno. Los tokens pesan como suelen cobrarse (la salida unas 5 veces la entrada; lo leído de caché, la
 * décima parte). Sin bastantes peticiones de un modo, no sale: nunca un número inventado.
 */
export function effortCosts(runs: UsageRun[]): Partial<Record<'low' | 'high' | 'team', number>> {
  const by: Record<'auto' | 'low' | 'high' | 'team', number[]> = { auto: [], low: [], high: [], team: [] }
  for (const r of runs) {
    // Sin «lane» no pasó por el selector (mensajes directos, órdenes, repasos…): no se compara.
    if (r.status !== 'ok' || !r.lane) continue
    const spent = r.calls.reduce((n, c) => n + Math.max(0, c.input - c.cached) + c.cached * 0.1 + c.output * 5, 0)
    if (spent > 0) by[r.effort ?? 'auto'].push(spent)
  }
  const median = (list: number[]): number => {
    const a = [...list].sort((x, y) => x - y)
    const m = Math.floor(a.length / 2)
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
  }
  if (by.auto.length < EFFORT_MIN_RUNS) return {}
  const base = median(by.auto)
  const out: Partial<Record<'low' | 'high' | 'team', number>> = {}
  for (const k of ['low', 'high', 'team'] as const) if (by[k].length >= EFFORT_MIN_RUNS) out[k] = Math.max(0.1, Math.round((median(by[k]) / base) * 10) / 10)
  return out
}
