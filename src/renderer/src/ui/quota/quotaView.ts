import type { AgentId, QuotaInfo, QuotaKind, QuotaSource, QuotaThresholds, Task } from '@shared/types'
import { KYWAI_LOW_CREDITS, quotaLevel, type QuotaLevel } from '@shared/defaults'
import { locale, t } from '@/lib/i18n'

/** Variante visual del chip: los niveles de quotaLevel + 'local' (ejecución local sin presupuesto). */
export type QuotaVariant = QuotaLevel | 'local' | 'balance'

export interface QuotaView {
  variant: QuotaVariant
  /** Color de acento (CSS). */
  color: string
  /** Porcentaje numérico que se muestra/interpola (null si no aplica). */
  pct: number | null
  /** Anchura de la barra 0..100. */
  barPct: number
  estimate: boolean
  /** Texto del valor cuando no es un porcentaje. */
  fixedValue: string | null
  /** Frase completa para lectores de pantalla y tooltip. */
  sentence: string
}

export const SOURCE_LABEL: Record<QuotaSource, string> = {
  real: t('Dato real'),
  estimate: t('Estimación'),
  config: t('Según tu configuración'),
  demo: 'Demo',
  none: t('No disponible')
}

const SOURCE_SENTENCE: Record<QuotaSource, string> = {
  real: t('dato real'),
  estimate: t('estimación'),
  config: t('según tu configuración'),
  demo: t('dato de demostración'),
  none: t('sin datos')
}

export const KIND_LABEL: Record<QuotaKind, string> = {
  usage: t('Cuota de uso de la suscripción'),
  tokens: t('Presupuesto de tokens'),
  requests: t('Presupuesto de solicitudes'),
  local: t('Ejecución local'),
  credits: t('Créditos kywai')
}

export function levelColor(variant: QuotaVariant, agentColor: string | undefined): string {
  switch (variant) {
    case 'warn':
      return 'var(--warn)'
    case 'alert':
    case 'empty':
      return 'var(--alert)'
    case 'unknown':
      return 'var(--text-3)'
    default:
      return agentColor || 'var(--cyan)'
  }
}

export function describeQuota(q: QuotaInfo, th: QuotaThresholds, agentColor: string | undefined): QuotaView {
  let variant: QuotaVariant = quotaLevel(q.remainingPct, th, q.unlimited)
  if (variant === 'unknown' && q.kind === 'local') variant = 'local'
  const estimate = q.source === 'estimate'
  const color = levelColor(variant, agentColor)
  const pct = q.remainingPct != null && !Number.isNaN(q.remainingPct) ? Math.max(0, Math.min(100, q.remainingPct)) : null
  const src = SOURCE_SENTENCE[q.source] ?? t('sin datos')
  const approx = estimate ? t('aproximadamente ') : ''

  // Paga por uso (Codewhale con DeepSeek): el saldo de la cuenta en vez de un %.
  if (q.money) {
    const { amount, currency, available } = q.money
    const money = formatMoney(amount, currency)
    if (!available || amount <= 0) {
      return { variant: 'empty', color: levelColor('empty', agentColor), pct: 0, barPct: 0, estimate: false, fixedValue: money, sentence: t('{label}: sin saldo ({money}), recarga tu cuenta', { label: q.label, money }) }
    }
    const low = amount < (currency === 'CNY' ? 7 : 1)
    const v: QuotaVariant = low ? 'warn' : 'balance'
    return {
      variant: v,
      color: levelColor(v, agentColor),
      pct: null,
      barPct: 100,
      estimate: false,
      fixedValue: money,
      sentence: low ? t('{label}: saldo bajo, {money}', { label: q.label, money }) : t('{label}: saldo de {money}', { label: q.label, money })
    }
  }

  // El Agente kywai se paga con créditos kywai: lo que se enseña son los que le quedan a quien lo usa.
  if (q.credits) {
    const { total, unlimited, answers } = q.credits
    if (unlimited) {
      return { variant: 'balance', color: levelColor('balance', agentColor), pct: null, barPct: 100, estimate: false, fixedValue: t('Sin límite'), sentence: t('{label}: tu cuenta no tiene límite de créditos kywai', { label: q.label }) }
    }
    const n = creditsText(total)
    if (total <= 0) {
      return { variant: 'empty', color: levelColor('empty', agentColor), pct: 0, barPct: 0, estimate: false, fixedValue: n, sentence: t('{label}: sin créditos kywai, recarga en Mi cuenta → Créditos kywai', { label: q.label }) }
    }
    const low = total < KYWAI_LOW_CREDITS
    const v: QuotaVariant = low ? 'warn' : 'balance'
    const pctOfMonth = q.limit && q.limit > 0 ? Math.max(0, Math.min(100, (total / q.limit) * 100)) : 100
    return {
      variant: v,
      color: levelColor(v, agentColor),
      pct: null,
      barPct: low ? Math.max(8, pctOfMonth) : pctOfMonth,
      estimate: false,
      fixedValue: n,
      sentence: low
        ? t('{label}: quedan pocos créditos kywai ({n}, unas {answers} respuestas)', { label: q.label, n, answers })
        : t('{label}: te quedan {n} (unas {answers} respuestas)', { label: q.label, n, answers })
    }
  }

  switch (variant) {
    case 'unlimited':
      return { variant, color, pct: null, barPct: 100, estimate, fixedValue: '∞', sentence: t('{label}: ejecución local sin límite de cuota', { label: q.label }) }
    case 'local':
      return { variant, color, pct: null, barPct: 100, estimate, fixedValue: 'Local', sentence: t('{label}: ejecución local, sin presupuesto configurado', { label: q.label }) }
    case 'unknown': {
      // Sin dato de cuota (p. ej. Gemini con clave de API o Hermes sin OmniRoute): en lugar de «N/D», lo que se ha
      // usado hoy desde la app, también cuando es 0.
      const used = q.usedRequests ?? 0
      const sentence =
        used === 0
          ? t('{label}: cuota no disponible; sin uso hoy desde kywai', { label: q.label })
          : used === 1
            ? t('{label}: cuota no disponible; 1 uso hoy desde kywai', { label: q.label })
            : t('{label}: cuota no disponible; {used} usos hoy desde kywai', { label: q.label, used })
      // Sin «?»: lo que se sabe (los usos de hoy) dicho entero; el porqué, al abrirlo.
      const fixedValue = used === 0 ? t('Sin uso hoy') : used === 1 ? t('1 uso hoy') : t('{used} usos hoy', { used })
      return { variant, color, pct: null, barPct: 0, estimate, fixedValue, sentence }
    }
    case 'empty':
      return { variant, color, pct: 0, barPct: 0, estimate, fixedValue: t('Agotada'), sentence: t('{label}: cuota agotada, {src}', { label: q.label, src }) }
    default: {
      const p = pct ?? 0
      const extra = variant === 'warn' ? t(', cuota baja') : variant === 'alert' ? t(', cuota casi agotada') : ''
      return {
        variant,
        color,
        pct: p,
        barPct: p,
        estimate,
        fixedValue: null,
        sentence: t('{label}: {approx}{Math}% de cuota restante, {src}{extra}', { label: q.label, approx, Math: Math.round(p), src, extra })
      }
    }
  }
}

/** «150 créditos», «1 crédito». */
export function creditsText(n: number): string {
  return n === 1 ? t('1 crédito') : t('{n} créditos', { n: new Intl.NumberFormat(locale()).format(n) })
}

/** «4,20 $», «12,50 ¥»… con el formato del idioma de la app. */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

/** Gravedad para ordenar/resumir (mayor = peor). */
export function severity(v: QuotaVariant): number {
  switch (v) {
    case 'empty':
      return 4
    case 'alert':
      return 3
    case 'warn':
      return 2
    case 'unknown':
      return 1
    default:
      return 0
  }
}

/** Resumen de todas las fichas para el botón único de la cabecera. */
export interface QuotaSummary {
  /** % que enseña el botón (null si ningún agente tiene porcentaje). */
  shownPct: number | null
  /** De quién es ese %. */
  shownLabel: string | null
  shownColor: string
  /** El % que se enseña es una estimación, no un dato real. */
  shownEstimate: boolean
  /** Es el del agente principal porque ninguno va justo; si no, es el más bajo de los que están en uso. */
  shownIsMain: boolean
  /** Agentes con margen de sobra: cuota normal, sin límite, créditos o ejecución local. */
  available: number
  /** Agentes con cuota baja o agotada. */
  flagged: number
  /** Variante del punto de aviso; null = sin punto. Rojo solo si ningún agente tiene margen. */
  dot: QuotaVariant | null
}

/** Con todos los agentes en uso en este % o más, ninguno es «crítico»: el botón enseña el agente principal. */
const COMFORTABLE_PCT = 50
const RECENT_MS = 7 * 24 * 3600_000

/** Agentes con tareas de los últimos 7 días, sin repetir y en orden fijo (los del proyecto abierto, si se le pasan sus tareas). */
export function agentsInUse(tasks: Pick<Task, 'agentId' | 'createdAt' | 'startedAt' | 'finishedAt'>[], now = Date.now()): AgentId[] {
  const recent = tasks.filter((x) => now - (x.finishedAt ?? x.startedAt ?? x.createdAt) < RECENT_MS)
  return [...new Set(recent.map((x) => x.agentId))].sort()
}

/**
 * Qué enseña el botón de cuota de la cabecera: el % MÁS BAJO entre los agentes que se usan de verdad (con uso en los
 * últimos 7 días, con tareas en el proyecto abierto o el principal), con su nombre. Si ninguno baja del 50 %, el del
 * agente principal. Si aún no se ha usado ninguno, cuentan todos. Los agentes por usos («2 usos hoy»), los de
 * saldo/créditos y los «Sin límite» no tienen % comparable: no se enseñan. El punto cuenta a todos: solo sale en rojo si
 * ningún agente tiene margen; si alguno sí, el aviso de los que van justos es ámbar.
 */
export function summarizeQuotas(quotas: QuotaInfo[], th: QuotaThresholds, use: { inUse?: AgentId[]; main?: AgentId } = {}): QuotaSummary {
  const withPct: { q: QuotaInfo; view: QuotaView; pct: number }[] = []
  let worst = 0
  let worstVariant: QuotaVariant = 'normal'
  let available = 0
  let flagged = 0
  for (const q of quotas) {
    const view = describeQuota(q, th, undefined)
    const sev = severity(view.variant)
    if (sev >= 2) flagged++
    if (sev > worst) {
      worst = sev
      worstVariant = view.variant
    }
    if (sev === 0 && view.variant !== 'unknown') available++
    // Solo cuentan los que tienen un % de cuota (los agotados valen 0); saldo, créditos y «usos hoy» no.
    if (view.pct != null && !q.money && !q.credits) withPct.push({ q, view, pct: view.pct })
  }
  const isMain = (q: QuotaInfo): boolean => use.main != null && q.agentIds.includes(use.main)
  const used = withPct.filter(({ q }) => (q.usedRequests ?? 0) > 0 || (q.usedWeekRequests ?? 0) > 0 || isMain(q) || q.agentIds.some((id) => use.inUse?.includes(id)))
  const pool = used.length > 0 ? used : withPct
  const lowest = pool.reduce<(typeof pool)[number] | null>((min, x) => (min == null || x.pct < min.pct ? x : min), null)
  const main = lowest != null && lowest.pct >= COMFORTABLE_PCT ? pool.find((x) => isMain(x.q)) : undefined
  const shown = main ?? lowest
  let dot: QuotaVariant | null = null
  if (flagged > 0) dot = available > 0 ? 'warn' : worst >= 3 ? worstVariant : worst === 2 ? 'warn' : null
  return {
    shownPct: shown ? Math.round(shown.pct) : null,
    shownLabel: shown?.q.label ?? null,
    shownColor: shown?.view.color ?? 'var(--cyan)',
    shownEstimate: shown?.view.estimate ?? false,
    shownIsMain: main != null,
    available,
    flagged,
    dot
  }
}
