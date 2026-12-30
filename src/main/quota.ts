import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tr } from '@shared/i18n'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentConfig, AppConfig, QuotaBudget, QuotaGroupConfig, QuotaInfo, QuotaSnapshot } from '@shared/types'
import { readCodexRateLimits, type CodexRateLimits, type CodexRateWindow } from './agents/codex'
import type { RateLimitInfo } from './agents/types'
import { emit } from './events'
import {
  probeAntigravityUsage,
  probeClaudeUsage,
  probeCodexRateLimits,
  probeDeepSeekBalance,
  type AntigravityBucket,
  type AntigravityUsage,
  type DeepSeekBalance
} from './quotaProbe'
import { currentSecretEnv } from './agents/secretScope'
import { savedAgentKey } from './agents/generic'
import { accountDirOf } from './agents/accounts'
import { lastKywaiState } from './agents/kywai'
import type { KywaiCreditsState } from '@shared/types'
import { secretScope } from './agents/secretScope'
import { omniRouteQuotaInfo, type OmniRouteQuota } from './omnirouteQuota'

interface UsageRecord {
  g: string
  ts: number
  tokens: number
  requests: number
}

const HOUR = 3600_000
const DAY = 24 * HOUR
const KEEP_MS = 8 * DAY

let root = ''
let records: UsageRecord[] = []
let claudeRate: RateLimitInfo | null = null
let codexRate: CodexRateLimits | null = null
/**
 * Cuota de las «otras cuentas» (src/shared/accounts.ts), por grupo: la de Claude llega con sus tareas; la de Codex se
 * lee de los archivos de sesión de su carpeta. No se mezcla con la de siempre (claudeRate / codexRate).
 */
const accountClaudeRate = new Map<string, RateLimitInfo>()
const accountCodexRate = new Map<string, CodexRateLimits>()
let latest: QuotaInfo[] = []
let timer: NodeJS.Timeout | null = null
let usageSaveTimer: NodeJS.Timeout | null = null
let getCfg: () => AppConfig = () => {
  throw new Error('quota not initialised')
}
let getAgents: () => AgentConfig[] = () => []

function usageFile(): string {
  return join(root, 'usage.json')
}
function cacheFile(): string {
  return join(root, 'quota-cache.json')
}

function writeJson(file: string, data: unknown): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data), 'utf8')
  renameSync(tmp, file)
}

export function initQuota(workspaceRoot: string, cfg: () => AppConfig, agents: () => AgentConfig[]): void {
  root = workspaceRoot
  getCfg = cfg
  getAgents = agents
  try {
    if (existsSync(usageFile())) {
      const j = JSON.parse(readFileSync(usageFile(), 'utf8')) as { records?: UsageRecord[] }
      records = (j.records ?? []).filter((r) => r && typeof r.g === 'string' && typeof r.ts === 'number')
    }
  } catch {
    records = []
  }
  try {
    if (existsSync(cacheFile())) {
      const j = JSON.parse(readFileSync(cacheFile(), 'utf8')) as { claude?: RateLimitInfo; accounts?: Record<string, RateLimitInfo> }
      if (j.claude && Array.isArray(j.claude.windows)) claudeRate = j.claude
      for (const [g, info] of Object.entries(j.accounts ?? {})) if (info && Array.isArray(info.windows)) accountClaudeRate.set(g, info)
    }
  } catch {
    claudeRate = null
  }
}

/** Cada cuánto se pregunta la cuota a Claude y Codex (no gasta uso). */
const PROBE_MS = 5 * 60_000
let probeTimer: NodeJS.Timeout | null = null

/**
 * Lee la cuota ya y la mantiene al día: los archivos de Codex cada minuto y la pregunta a los programas cada 5.
 *
 * `enPausa`: nadie mira la cuota de este equipo (la ventana tiene abierto tu espacio de kywai Cloud y aquí no trabaja
 * nadie). Mientras dure no se abre ningún programa ni se leen sus carpetas; al acabar, se pregunta en menos de un minuto.
 */
export function startQuotaTimer(enPausa: () => boolean = () => false): void {
  if (timer) clearInterval(timer)
  if (probeTimer) clearInterval(probeTimer)
  let pendiente = false
  const leerTodo = async (): Promise<void> => {
    pendiente = false
    await refreshQuotas({ codex: true })
    await refreshQuotas({ probe: true })
  }
  if (enPausa()) pendiente = true
  else void leerTodo()
  timer = setInterval(() => {
    if (enPausa()) pendiente = true
    else if (pendiente) void leerTodo()
    else void refreshQuotas({ codex: true })
  }, 60_000)
  probeTimer = setInterval(() => {
    if (enPausa()) pendiente = true
    else void refreshQuotas({ probe: true })
  }, PROBE_MS)
}

export function stopQuota(): void {
  if (timer) clearInterval(timer)
  if (probeTimer) clearInterval(probeTimer)
  timer = probeTimer = null
  flushUsage()
}

/** Se queda con los datos de Codex más recientes (los de su app-server o los de sus archivos de sesión). */
function setCodexRate(rl: CodexRateLimits | null): void {
  if (rl && (!codexRate || rl.updatedAt >= codexRate.updatedAt)) codexRate = rl
}

let probing: Promise<void> | null = null
/** Las comprobaciones automáticas (CLIs falsos) apagan las consultas a los CLIs reales. */
let probeEnabled = true

export function setQuotaProbing(on: boolean): void {
  probeEnabled = on
}
/** Por qué no se pudo leer la cuota de Claude en la última consulta (se enseña en su indicador). */
let claudeProblem: string | null = null
/** Claude Code pasa por otro servidor (OmniRoute…): se ofrece el arreglo en su indicador. */
let claudeOverride = false

/** Variables con las que se pregunta la cuota a Claude (en kywai Cloud, el token de su suscripción). */
let probeEnv: () => Record<string, string> = () => ({})

export function setQuotaProbeEnv(fn: () => Record<string, string>): void {
  probeEnv = fn
}

/** Cuota de Hermes leída de OmniRoute (src/main/omnirouteQuota.ts); el lector lo pone index.ts. */
interface OmniRouteReader {
  /** Algún Hermes del equipo trabaja con el OmniRoute de este equipo. */
  inUse: () => boolean
  read: () => Promise<OmniRouteQuota | null>
}
let omniRouteReader: OmniRouteReader | null = null
let omniRoute: OmniRouteQuota | null = null
/** Pasado este tiempo sin leerla de nuevo (OmniRoute apagado…), deja de enseñarse como dato real. */
const OMNIROUTE_FRESH_MS = 20 * 60_000

export function setOmniRouteQuotaReader(reader: OmniRouteReader | null): void {
  omniRouteReader = reader
}

/**
 * Créditos kywai del Agente kywai (28 nov 2026): su «cuota» no es una suscripción sino los créditos que le quedan a
 * quien lo usa. Los lee el portal de Mi cuenta (kywaiCredits.ts); el lector lo pone index.ts.
 */
type KywaiAccount = Extract<KywaiCreditsState, { status: 'ok' }>
let kywaiCreditsReader: (() => Promise<KywaiCreditsState>) | null = null
let kywaiAccount: { at: number; state: KywaiAccount } | null = null
let kywaiAccountTried = 0
/** Pasado este tiempo sin poder leerlos, dejan de enseñarse como dato real. */
const KYWAI_ACCOUNT_FRESH_MS = 10 * 60_000
const KYWAI_ACCOUNT_EVERY_MS = 20_000

export function setKywaiCreditsReader(reader: (() => Promise<KywaiCreditsState>) | null): void {
  kywaiCreditsReader = reader
  if (!reader) kywaiAccount = null
}

/** Solo para las pruebas: los créditos como si se acabaran de leer. */
export function setKywaiAccount(state: KywaiAccount | null, at = Date.now()): void {
  kywaiAccount = state ? { at, state } : null
}

async function readKywaiAccount(now = Date.now()): Promise<void> {
  if (!kywaiCreditsReader || now - kywaiAccountTried < KYWAI_ACCOUNT_EVERY_MS) return
  if (!getAgents().some((a) => a.enabled && a.provider === 'kywai')) return
  kywaiAccountTried = now
  try {
    const st = await Promise.race([kywaiCreditsReader(), new Promise<null>((r) => setTimeout(() => r(null), 5000))])
    if (st && st.status === 'ok') kywaiAccount = { at: Date.now(), state: st }
  } catch {
    /* se vuelve a intentar en la próxima vuelta */
  }
}

/** Solo para las pruebas: la cuota de OmniRoute como si se acabara de leer. */
export function setOmniRouteQuota(q: OmniRouteQuota | null): void {
  omniRoute = q
}

/** Antigravity CLI (agy) y Codewhale: se reconocen por su programa (son agentes de catálogo, proveedor 'cli'). */
const isAntigravity = (a: AgentConfig): boolean => a.provider === 'cli' && a.cli?.command === 'agy'
const isCodewhale = (a: AgentConfig): boolean => a.provider === 'cli' && a.cli?.command === 'codewhale'

let antigravity: AntigravityUsage | null = null
/** Por qué no se pudo leer la de Antigravity: 'missing', 'login', 'timeout', 'empty' o lo que respondió. */
let antigravityProblem: string | null = null
let deepseek: DeepSeekBalance | null = null
/** Codewhale sin clave de DeepSeek en kywai (usa otro proveedor o su propio inicio de sesión). */
let codewhaleNoKey = false
/** La última vez no se pudo leer el saldo con esa clave (clave no válida o sin conexión). */
let deepseekFailed = false
/** Pasado este tiempo sin poder leerlas de nuevo, dejan de enseñarse como dato real. */
const PROBED_FRESH_MS = 20 * 60_000

/** Solo para las pruebas. */
export function setProbedQuotas(q: { antigravity?: AntigravityUsage | null; deepseek?: DeepSeekBalance | null; codewhaleNoKey?: boolean }): void {
  if ('antigravity' in q) antigravity = q.antigravity ?? null
  if ('deepseek' in q) deepseek = q.deepseek ?? null
  if (q.codewhaleNoKey != null) codewhaleNoKey = q.codewhaleNoKey
}

/** La clave de DeepSeek con la que trabaja Codewhale: la que se le puso en kywai o la del entorno. */
function codewhaleKey(agents: AgentConfig[]): string | null {
  const env = { ...process.env, ...currentSecretEnv() }
  if (env.DEEPSEEK_API_KEY) return env.DEEPSEEK_API_KEY
  for (const a of agents) {
    if (!isCodewhale(a)) continue
    const k = savedAgentKey(a.id)
    if (k) return k
  }
  return null
}

function probeClaudeWithAccount(): ReturnType<typeof probeClaudeUsage> {
  let env: Record<string, string> = {}
  try {
    env = probeEnv()
  } catch {
    // Sin la cuenta se pregunta igual: el aviso dirá por qué no se pudo leer.
  }
  return Object.keys(env).length ? secretScope.run(env, () => probeClaudeUsage()) : probeClaudeUsage()
}

/** Pregunta la cuota a Claude («/usage») y a Codex (app-server), si están activos. */
function probeAll(): Promise<void> {
  if (!probeEnabled) return Promise.resolve()
  if (probing) return probing
  // Solo la cuenta de siempre: las «otras cuentas» informan de la suya en sus tareas (o sus archivos).
  const agents = getAgents().filter((a) => a.enabled && !a.isSubagent)
  const providers = new Set(agents.filter((a) => !a.accountId).map((a) => a.provider))
  const wantAgy = agents.some(isAntigravity)
  const dsKey = agents.some(isCodewhale) ? codewhaleKey(agents) : null
  codewhaleNoKey = agents.some(isCodewhale) && !dsKey
  probing = (async () => {
    const [claude, codex, omni, agy, balance] = await Promise.all([
      providers.has('claude') ? probeClaudeWithAccount().catch(() => null) : null,
      providers.has('codex') ? probeCodexRateLimits().catch(() => null) : null,
      providers.has('hermes') && omniRouteReader?.inUse() ? omniRouteReader.read().catch(() => null) : null,
      wantAgy ? probeAntigravityUsage().catch(() => null) : null,
      dsKey ? probeDeepSeekBalance(dsKey).catch(() => null) : null
    ])
    if (omni) omniRoute = omni
    if (agy?.usage) antigravity = agy.usage
    if (agy) antigravityProblem = agy.usage ? null : (agy.problem ?? 'empty')
    if (dsKey) deepseekFailed = !balance
    if (balance) deepseek = balance
    if (claude?.info) setClaudeRateLimit(claude.info)
    if (claude) {
      claudeProblem = claude.info ? null : (claude.problem ?? null)
      claudeOverride = !claude.info && !!claude.override
    }
    setCodexRate(codex)
  })().finally(() => {
    probing = null
  })
  return probing
}

function flushUsage(): void {
  if (usageSaveTimer) {
    clearTimeout(usageSaveTimer)
    usageSaveTimer = null
  }
  if (!root) return
  try {
    writeJson(usageFile(), { records })
  } catch (e) {
    console.error('[cowork] no se pudo guardar usage.json', e)
  }
}

export function recordUsage(groupId: string | undefined, tokens: number, requests = 1): void {
  if (!groupId) return
  const now = Date.now()
  records.push({ g: groupId, ts: now, tokens: Math.max(0, Math.round(tokens)), requests })
  records = records.filter((r) => now - r.ts < KEEP_MS)
  if (usageSaveTimer) clearTimeout(usageSaveTimer)
  usageSaveTimer = setTimeout(flushUsage, 500)
}

export function setClaudeRateLimit(info: RateLimitInfo): void {
  const group = info.quotaGroupId
  const before = group ? accountClaudeRate.get(group) : claudeRate
  // Keep windows we already knew if this event only carries a status.
  if (!info.windows.length && before) info = { ...info, windows: before.windows }
  if (group) accountClaudeRate.set(group, info)
  else claudeRate = info
  if (!root) return
  try {
    writeJson(cacheFile(), { claude: claudeRate, ...(accountClaudeRate.size ? { accounts: Object.fromEntries(accountClaudeRate) } : {}) })
  } catch {
    /* non fatal */
  }
}

export function latestQuotas(): QuotaInfo[] {
  return latest
}

// ---------- computation ----------

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n * 10) / 10))
}

function minutesLabel(min: number | null): string {
  if (min === 300) return tr('Ventana de 5 h')
  if (min === 10080) return tr('Ventana semanal')
  if (min == null) return tr('Ventana de uso')
  const h = Math.round(min / 60)
  return tr('Ventana de {h} h', { h })
}

function claudeWindowLabel(name: string): string {
  switch (name) {
    case 'five_hour':
      return tr('Ventana de 5 h')
    case 'seven_day':
      return tr('Ventana semanal')
    case 'seven_day_opus':
      return 'Semanal (Opus)'
    case 'seven_day_sonnet':
      return 'Semanal (Sonnet)'
    default: {
      // Ventana semanal de un modelo concreto (p. ej. «seven_day_fable» de «/usage»).
      const m = name.match(/^seven_day_(.+)$/)
      if (m) return `Semanal (${m[1].replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())})`
      return name.replace(/_/g, ' ')
    }
  }
}

interface PeriodWindow {
  start: number
  label: string
  resetsAt: number | null
}

function periodWindow(period: QuotaBudget['period'], groupId: string, now: number): PeriodWindow {
  if (period === 'diario') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    const start = d.getTime()
    const next = new Date(start)
    next.setDate(next.getDate() + 1)
    return { start, label: tr('Diario'), resetsAt: next.getTime() }
  }
  const span = period === '5h' ? 5 * HOUR : 7 * DAY
  const start = now - span
  const inWindow = records.filter((r) => r.g === groupId && r.ts >= start)
  const oldest = inWindow.length ? Math.min(...inWindow.map((r) => r.ts)) : null
  return {
    start,
    label: period === '5h' ? 'Últimas 5 h' : 'Últimos 7 días',
    resetsAt: oldest != null ? oldest + span : null
  }
}

function usedSince(groupId: string, start: number): { tokens: number; requests: number } {
  let tokens = 0
  let requests = 0
  for (const r of records) {
    if (r.g === groupId && r.ts >= start) {
      tokens += r.tokens
      requests += r.requests
    }
  }
  return { tokens, requests }
}

function estimate(g: QuotaGroupConfig, budget: QuotaBudget, now: number): Partial<QuotaInfo> {
  const w = periodWindow(budget.period, g.id, now)
  const used = usedSince(g.id, w.start)
  const usedAmount = budget.unit === 'tokens' ? used.tokens : used.requests
  const remaining = Math.max(0, budget.limit - usedAmount)
  return {
    kind: budget.unit === 'tokens' ? 'tokens' : 'requests',
    remainingPct: clampPct((remaining / budget.limit) * 100),
    remaining,
    limit: budget.limit,
    unit: budget.unit,
    period: w.label,
    resetsAt: w.resetsAt,
    updatedAt: now,
    source: 'estimate',
    note: tr('Estimación con el consumo registrado por la app y tu presupuesto.'),
    usedTokens: used.tokens,
    usedRequests: used.requests
  }
}

function codexReal(rl: CodexRateLimits, now: number): Partial<QuotaInfo> | null {
  const all = [rl.windows.primary, rl.windows.secondary].filter((w): w is CodexRateWindow => !!w)
  if (!all.length) return null
  const live = all.filter((w) => w.resetsAt == null || w.resetsAt > now)
  if (!live.length) {
    return {
      kind: 'usage',
      remainingPct: null,
      source: 'none',
      updatedAt: rl.updatedAt,
      note: tr('La ventana de uso de Codex se renovó; se actualizará con el próximo uso de Codex.')
    }
  }
  const scored = live.map((w) => ({ w, remaining: clampPct(100 - w.usedPercent), label: minutesLabel(w.windowMinutes) }))
  scored.sort((a, b) => a.remaining - b.remaining)
  const min = scored[0]
  const notes: string[] = []
  if (scored.length > 1) notes.push(scored.map((s) => `${s.label}: ${Math.round(s.remaining)}% restante`).join(' · '))
  if (rl.reachedType) notes.push(tr('Límite alcanzado'))
  if (rl.planType) notes.push(`Plan ${rl.planType}`)
  notes.push(tr('Dato real de Codex (última sesión registrada).'))
  return {
    kind: 'usage',
    remainingPct: rl.reachedType ? 0 : min.remaining,
    unit: '%',
    period: min.label,
    resetsAt: min.w.resetsAt,
    updatedAt: rl.updatedAt,
    source: 'real',
    note: notes.join(' · ')
  }
}

function claudeReal(info: RateLimitInfo, now: number): Partial<QuotaInfo> | null {
  const live = info.windows.filter((w) => w.usedPct != null && (w.resetsAt == null || w.resetsAt > now))
  const rejected = info.status === 'rejected' && (info.resetsAt == null || info.resetsAt > now)
  if (!live.length && !rejected) return null
  if (!live.length) {
    return {
      kind: 'usage',
      remainingPct: 0,
      resetsAt: info.resetsAt ?? null,
      updatedAt: info.receivedAt,
      source: 'real',
      note: tr('Claude rechazó la última solicitud por límite de uso.')
    }
  }
  const scored = live.map((w) => ({ w, remaining: clampPct(100 - (w.usedPct ?? 0)), label: claudeWindowLabel(w.name) }))
  scored.sort((a, b) => a.remaining - b.remaining)
  const min = scored[0]
  const notes: string[] = []
  if (scored.length > 1) notes.push(scored.map((s) => `${s.label}: ${Math.round(s.remaining)}% restante`).join(' · '))
  if (rejected) notes.push(tr('Límite alcanzado'))
  notes.push(tr('Dato real informado por Claude Code en la última ejecución.'))
  return {
    kind: 'usage',
    remainingPct: rejected ? 0 : min.remaining,
    unit: '%',
    period: min.label,
    resetsAt: min.w.resetsAt ?? null,
    updatedAt: info.receivedAt,
    source: 'real',
    note: notes.join(' · ')
  }
}

function bucketLabel(b: AntigravityBucket): string {
  const w = b.window.toLowerCase()
  const span = /week/.test(w) || /week/i.test(b.id) ? tr('Ventana semanal') : /5|five/.test(w) || /5h|five/i.test(b.id) ? tr('Ventana de 5 h') : b.window || b.id
  return b.group ? `${b.group} · ${span}` : span
}

/**
 * Lo que queda de Antigravity: el límite más bajo del grupo de modelos con el que trabaja el agente (Gemini por
 * defecto; Claude y GPT si se le eligió uno de esos). Los demás, en la nota.
 */
function antigravityReal(u: AntigravityUsage, model: string, now: number): Partial<QuotaInfo> | null {
  const live = u.buckets.filter((b) => b.resetsAt == null || b.resetsAt > now)
  if (!live.length) return null
  const third = /claude|gpt|openai|anthropic/i.test(model)
  const isThird = (b: AntigravityBucket): boolean => /claude|gpt|3p/i.test(`${b.group} ${b.id}`)
  const mine = live.filter((b) => isThird(b) === third)
  const pool = mine.length ? mine : live
  const min = [...pool].sort((a, b) => a.remainingPct - b.remainingPct)[0]
  const notes: string[] = []
  if (live.length > 1) notes.push(live.map((b) => `${bucketLabel(b)}: ${Math.round(b.remainingPct)}% restante`).join(' · '))
  notes.push(tr('Dato real de Antigravity («agy /usage»), con tu cuenta de Google.'))
  return {
    kind: 'usage',
    remainingPct: clampPct(min.remainingPct),
    unit: '%',
    period: bucketLabel(min),
    resetsAt: min.resetsAt,
    updatedAt: u.updatedAt,
    source: 'real',
    note: notes.join(' · ')
  }
}

function antigravityNote(): string {
  switch (antigravityProblem) {
    case null:
      return tr('Leyendo la cuota de Antigravity con «agy /usage»…')
    case 'missing':
      return tr('No se encontró el programa agy: instala o actualiza Antigravity CLI para ver su cuota aquí.')
    case 'login':
      return tr('Antigravity CLI no tiene la sesión iniciada: abre agy una vez en la terminal e inicia sesión con tu cuenta de Google para ver su cuota.')
    case 'timeout':
      return tr('Antigravity CLI no respondió a «/usage». Se volverá a intentar en unos minutos.')
    default:
      return tr('Tu versión de Antigravity CLI no da la cuota con «agy -p /usage» (hace falta la 1.3 o más nueva): actualízalo con «agy update». Mientras, ves lo que ha usado desde kywai.')
  }
}

function geminiAuthType(): string | null {
  try {
    const raw = readFileSync(join(homedir(), '.gemini', 'settings.json'), 'utf8')
    const j = JSON.parse(raw) as { security?: { auth?: { selectedType?: string } }; selectedAuthType?: string }
    return j.security?.auth?.selectedType ?? j.selectedAuthType ?? null
  } catch {
    return null
  }
}

function geminiNote(): string {
  const t = geminiAuthType()
  if (t === 'gemini-api-key') {
    return tr('Gemini CLI usa una API key (gemini-api-key) y no informa la cuota restante. Puedes configurar un presupuesto para estimarla.')
  }
  if (t === 'oauth-personal') {
    return tr('Gemini CLI (cuenta de Google) no informa la cuota restante. Puedes configurar un presupuesto para estimarla.')
  }
  return tr('Gemini CLI no informa la cuota restante. Puedes configurar un presupuesto para estimarla.')
}

/** Los grupos de cuota que son de una «otra cuenta» (sus agentes llevan accountId). */
function accountGroups(agents: AgentConfig[]): Set<string> {
  return new Set(agents.filter((a) => a.accountId && a.quotaGroupId).map((a) => a.quotaGroupId!))
}

export function computeQuotas(cfg: AppConfig, agents: AgentConfig[], now = Date.now()): QuotaInfo[] {
  const accounts = accountGroups(agents)
  return cfg.quotaGroups.map((g): QuotaInfo => {
    const ownAccount = accounts.has(g.id)
    const agentIds = agents.filter((a) => a.enabled && a.quotaGroupId === g.id).map((a) => a.id)
    const todayStart = periodWindow('diario', g.id, now).start
    const usedWindowStart = g.budget ? periodWindow(g.budget.period, g.id, now).start : todayStart
    const used = usedSince(g.id, usedWindowStart)
    const week = usedSince(g.id, now - 7 * DAY)
    const base: QuotaInfo = {
      id: g.id,
      label: g.label,
      kind: 'usage',
      agentIds,
      remainingPct: null,
      source: 'none',
      updatedAt: now,
      usedTokens: used.tokens,
      usedRequests: used.requests,
      usedWeekTokens: week.tokens,
      usedWeekRequests: week.requests
    }
    const withBudgetOr = (fallbackNote: string): QuotaInfo =>
      g.budget ? { ...base, ...estimate(g, g.budget, now) } : { ...base, note: fallbackNote }

    if (g.provider === 'local') {
      if (g.unlimited) {
        return { ...base, kind: 'local', source: 'config', unlimited: true, note: tr('Ejecución local en tu PC: sin cuota') }
      }
      return g.budget ? { ...base, ...estimate(g, g.budget, now) } : { ...base, kind: 'local', note: tr('Sin cuota configurada') }
    }
    if (g.provider === 'codex') {
      const rate = ownAccount ? accountCodexRate.get(g.id) : codexRate
      const real = rate ? codexReal(rate, now) : null
      if (real && real.source === 'real') return { ...base, ...real }
      if (g.budget) return { ...base, ...estimate(g, g.budget, now) }
      return { ...base, ...(real ?? {}), note: real?.note ?? 'No disponible' }
    }
    if (g.provider === 'claude') {
      const rate = ownAccount ? accountClaudeRate.get(g.id) : claudeRate
      const real = rate ? claudeReal(rate, now) : null
      if (real) return { ...base, ...real }
      if (ownAccount) return withBudgetOr(tr('La cuota de esta cuenta se verá en cuanto haga su primera tarea.'))
      // Claude Code solo da el % cuando te acercas al límite; antes dice «allowed» (te queda cuota) y nada más.
      const allowed = rate?.status === 'allowed' && (rate.resetsAt == null || rate.resetsAt > now)
      const fallback = withBudgetOr(
        allowed
          ? tr('Te queda cuota: Claude Code confirmó en su última tarea que puedes seguir usándolo. Solo da el % cuando te acercas al límite.')
          : (claudeProblem ?? tr('Claude Code no informa la cuota restante en modo automático. Puedes configurar un presupuesto para estimarla.'))
      )
      return claudeOverride ? { ...fallback, fix: 'claude-direct' } : fallback
    }
    if (g.provider === 'gemini') return withBudgetOr(geminiNote())
    if (g.provider === 'kywai') {
      // El modelo propio de kywai no tiene cuota de suscripción: se paga con créditos kywai (los cuenta el portal de
      // Mi cuenta). Lo que se enseña es cuántos le quedan a quien lo usa y a cuántas respuestas equivale.
      const st = lastKywaiState()
      const n = st?.perCredit ?? 20
      const acc = kywaiAccount && now - kywaiAccount.at < KYWAI_ACCOUNT_FRESH_MS ? kywaiAccount : null
      const total = acc ? acc.state.total : st?.status === 'ok' ? st.credits : null
      if (total != null) {
        const unlimited = acc?.state.unlimited === true
        const answers = total * n + (st?.status === 'ok' ? st.leftInBlock : 0)
        return {
          ...base,
          kind: 'credits',
          source: 'real',
          updatedAt: acc?.at ?? now,
          remaining: total,
          unit: tr('créditos'),
          ...(acc && !unlimited && acc.state.planCredits > 0 ? { limit: acc.state.planCredits } : {}),
          period: tr('1 crédito cada {n} respuestas', { n }),
          credits: { total, month: acc?.state.month ?? total, bought: acc?.state.bought ?? 0, unlimited, perCredit: n, answers },
          note: unlimited
            ? tr('Tu cuenta no tiene límite de créditos kywai: cada respuesta del Agente kywai se apunta pero no se descuenta.')
            : tr('El Agente kywai se paga con tus créditos kywai: 1 crédito cada {n} respuestas. Te quedan {credits} créditos (el detalle, en ⚙ → Uso y coste).', { n, credits: total })
        }
      }
      return withBudgetOr(tr('El Agente kywai se paga con tus créditos kywai: 1 crédito cada {n} respuestas (el detalle, en ⚙ → Uso y coste).', { n }))
    }
    if (g.provider === 'muse') {
      return withBudgetOr(tr('Muse Code no informa la cuota restante de la suscripción (límites cada 5 horas). Puedes configurar un presupuesto para estimarla.'))
    }
    if (g.provider === 'hermes') {
      // Hermes no tiene cuota propia: es la del proveedor que use. Con OmniRoute, se la pregunta a él.
      const viaOmniRoute = !!omniRouteReader?.inUse()
      if (viaOmniRoute && omniRoute && now - omniRoute.updatedAt < OMNIROUTE_FRESH_MS) {
        const info = omniRouteQuotaInfo(omniRoute)
        return { ...base, kind: 'usage', unit: '%', source: 'real', updatedAt: omniRoute.updatedAt, ...info }
      }
      return withBudgetOr(
        viaOmniRoute
          ? tr('Hermes no tiene cuota propia: es la de las suscripciones que conectaste en OmniRoute, y OmniRoute todavía no la ha dado (¿está apagado o sin suscripciones?). Aquí ves lo que ha usado desde kywai.')
          : tr('Hermes no tiene cuota propia: es la del proveedor que tenga configurado. Aquí ves lo que ha usado desde kywai.')
      )
    }
    const members = agents.filter((a) => a.quotaGroupId === g.id)
    if (members.some(isAntigravity)) {
      const fresh = antigravity && now - antigravity.updatedAt < PROBED_FRESH_MS ? antigravity : null
      const real = fresh ? antigravityReal(fresh, members.find(isAntigravity)?.model ?? '', now) : null
      if (real) return { ...base, ...real }
      return withBudgetOr(antigravityNote())
    }
    if (members.some(isCodewhale)) {
      if (deepseek && !codewhaleNoKey && now - deepseek.updatedAt < PROBED_FRESH_MS) {
        const { amount, currency, available } = deepseek
        return {
          ...base,
          kind: 'usage',
          source: 'real',
          updatedAt: deepseek.updatedAt,
          remaining: amount,
          unit: currency,
          money: { amount, currency, available },
          note: tr('Codewhale paga por uso con tu clave de DeepSeek: no tiene un % de cuota, sino el saldo de tu cuenta de DeepSeek. Recárgala en platform.deepseek.com cuando baje.')
        }
      }
      return withBudgetOr(
        codewhaleNoKey
          ? tr('Codewhale paga por uso con el proveedor que tenga configurado y no da un % de cuota. Si le pones tu clave de DeepSeek en kywai, aquí verás el saldo de tu cuenta. Mientras, ves lo que ha usado desde kywai.')
          : deepseekFailed
            ? tr('No se pudo leer el saldo de DeepSeek con la clave de Codewhale (¿clave no válida o sin conexión?). Se volverá a intentar en unos minutos.')
            : tr('Leyendo el saldo de tu cuenta de DeepSeek…')
      )
    }
    return withBudgetOr(tr('No disponible'))
  })
    // Un grupo sin ningún agente (se quitó o está desactivado) no enseña su indicador.
    .filter((q) => q.agentIds.length > 0)
}

/** Uso actual de cada ventana con dato real (Claude y Codex), para medir lo que gasta cada petición. */
export function quotaSnapshot(now = Date.now()): QuotaSnapshot {
  const snap: QuotaSnapshot = {}
  const groups = getCfg().quotaGroups
  const accounts = accountGroups(getAgents())
  const claudeSnap = (g: QuotaGroupConfig, rate: RateLimitInfo): void => {
    const windows = rate.windows
      .filter((w) => w.usedPct != null && (w.resetsAt == null || w.resetsAt > now))
      .map((w) => ({ name: w.name, label: claudeWindowLabel(w.name), usedPct: w.usedPct!, resetsAt: w.resetsAt ?? null }))
    if (windows.length) snap[g.id] = { label: g.label, at: rate.receivedAt, windows }
  }
  const codexSnap = (g: QuotaGroupConfig, rate: CodexRateLimits): void => {
    const windows = (['primary', 'secondary'] as const)
      .map((name) => ({ name, w: rate.windows[name] }))
      .filter((x): x is { name: 'primary' | 'secondary'; w: CodexRateWindow } => !!x.w && (x.w.resetsAt == null || x.w.resetsAt > now))
      .map(({ name, w }) => ({ name, label: minutesLabel(w.windowMinutes), usedPct: w.usedPercent, resetsAt: w.resetsAt }))
    if (windows.length) snap[g.id] = { label: g.label, at: rate.updatedAt, windows }
  }
  // La de siempre va al primer grupo de cada proveedor que no es de una «otra cuenta»; cada cuenta, al suyo.
  const claudeGroup = groups.find((g) => g.provider === 'claude' && !accounts.has(g.id))
  if (claudeRate && claudeGroup) claudeSnap(claudeGroup, claudeRate)
  const codexGroup = groups.find((g) => g.provider === 'codex' && !accounts.has(g.id))
  if (codexRate && codexGroup) codexSnap(codexGroup, codexRate)
  for (const g of groups) {
    if (!accounts.has(g.id)) continue
    const c = accountClaudeRate.get(g.id)
    if (g.provider === 'claude' && c) claudeSnap(g, c)
    const x = accountCodexRate.get(g.id)
    if (g.provider === 'codex' && x) codexSnap(g, x)
  }
  return snap
}

/** Pregunta la cuota (sin gastar uso) y devuelve la foto; si tarda más de maxWaitMs, la última conocida. */
export async function freshQuotaSnapshot(maxWaitMs: number): Promise<QuotaSnapshot> {
  await Promise.race([refreshQuotas({ codex: true, probe: true }).catch(() => undefined), new Promise((r) => setTimeout(r, maxWaitMs))])
  return quotaSnapshot()
}

let refreshing: Promise<QuotaInfo[]> | null = null

/** La cuota de cada «otra cuenta» de Codex, de los archivos de sesión de su carpeta. */
async function readAccountCodexRates(): Promise<void> {
  for (const a of getAgents()) {
    if (a.provider !== 'codex' || !a.accountId || !a.quotaGroupId || a.isSubagent) continue
    const dir = accountDirOf(a.accountId)
    if (!dir) continue
    try {
      const rl = await readCodexRateLimits(dir)
      const before = accountCodexRate.get(a.quotaGroupId)
      if (rl && (!before || rl.updatedAt >= before.updatedAt)) accountCodexRate.set(a.quotaGroupId, rl)
    } catch {
      /* sin datos todavía */
    }
  }
}

/** Publica los grupos del equipo actual sin esperar a consultas externas de cuota o presencia. */
export function recomputeQuotas(): QuotaInfo[] {
  latest = computeQuotas(getCfg(), getAgents())
  emit({ kind: 'quota.update', quotas: latest })
  return latest
}

/**
 * Recompute (optionally re-reading Codex rollout files, or asking Claude and Codex directly with `probe`)
 * and emit `quota.update`.
 */
export async function refreshQuotas(opts: { codex?: boolean; probe?: boolean } = {}): Promise<QuotaInfo[]> {
  await readKywaiAccount()
  if (opts.probe) await probeAll()
  if (opts.codex || !codexRate) {
    if (!refreshing) {
      refreshing = (async () => {
        try {
          setCodexRate(await readCodexRateLimits())
        } catch (e) {
          console.error('[cowork] no se pudo leer la cuota de Codex', e)
        }
        await readAccountCodexRates()
        return latest
      })().finally(() => {
        refreshing = null
      })
    }
    await refreshing
  }
  return recomputeQuotas()
}
