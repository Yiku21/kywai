// Cuota real de Hermes cuando trabaja con el OmniRoute de este equipo. Quien sabe cuánto queda es OmniRoute, porque
// es el que habla con las suscripciones (Claude, Codex, Copilot…): lo pregunta él mismo a cada proveedor cada pocos
// minutos y lo guarda. kywai entra en su panel con la contraseña que le puso al prepararlo y lee dos rutas:
//   GET /api/usage/quota            → las conexiones activas: nombre, proveedor y su id.
//   GET /api/usage/provider-limits  → por id de conexión, sus ventanas de uso con el % que queda y cuándo se renueva.
// (Leído del código de OmniRoute 3.8.54; su API no documenta las respuestas.) No gasta uso: solo lee lo que ya sabe.
import { tr } from '@shared/i18n'

export interface OmniRouteWindow {
  name: string
  remainingPct: number
  resetsAt: number | null
}

export interface OmniRouteConnectionQuota {
  id: string
  name: string
  provider: string
  windows: OmniRouteWindow[]
  /** Lo que queda en su ventana más justa (0..100). */
  remainingPct: number
  limitReached: boolean
}

export interface OmniRouteQuota {
  /** Las conexiones con dato que puede usar el modelo de Hermes (o todas, si el modelo no dice de cuál es). */
  connections: OmniRouteConnectionQuota[]
  /** El modelo de Hermes es de un proveedor concreto (p. ej. «cc/…» = Claude). */
  matched: boolean
  updatedAt: number
}

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)

/** Alias cortos de OmniRoute para los proveedores de suscripción más usados («cc/claude-opus-5» = claude). */
const ALIASES: Record<string, string> = { cc: 'claude', cx: 'codex', gh: 'github', kr: 'kiro', cu: 'cursor', ds: 'deepseek', mc: 'muse-code', if: 'qoder', cl: 'cline', aug: 'auggie' }

/** Proveedor de OmniRoute al que apunta un modelo de Hermes, o null si no lo dice (un combo, «auto»…). */
export function omniRouteProviderOf(model: string | undefined): string | null {
  const m = /^([a-z0-9-]+)\//i.exec((model ?? '').trim())
  if (!m) return null
  const prefix = m[1].toLowerCase()
  return ALIASES[prefix] ?? prefix
}

function parseTime(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v
  if (typeof v === 'string' && v.trim()) {
    const t = Date.parse(v)
    return Number.isFinite(t) ? t : null
  }
  return null
}

function windowRemaining(w: Json): number | null {
  if (w.unlimited === true || w.fractionReported === false) return null
  if (typeof w.remainingPercentage === 'number' && Number.isFinite(w.remainingPercentage)) return w.remainingPercentage
  if (typeof w.total === 'number' && w.total > 0 && typeof w.remaining === 'number') return (w.remaining / w.total) * 100
  return null
}

/** Junta las dos respuestas de OmniRoute en lo que kywai enseña (solo conexiones con algún % real). */
export function parseOmniRouteQuota(quotaJson: unknown, limitsJson: unknown, model: string | undefined, now = Date.now()): OmniRouteQuota | null {
  const providers = isObj(quotaJson) && Array.isArray(quotaJson.providers) ? quotaJson.providers.filter(isObj) : []
  const caches = isObj(limitsJson) && isObj(limitsJson.caches) ? limitsJson.caches : {}
  const all: OmniRouteConnectionQuota[] = []
  for (const p of providers) {
    const id = typeof p.connectionId === 'string' ? p.connectionId : ''
    const cache = id ? caches[id] : undefined
    if (!isObj(cache) || !isObj(cache.quotas)) continue
    const windows: OmniRouteWindow[] = []
    for (const [name, w] of Object.entries(cache.quotas)) {
      if (!isObj(w)) continue
      const rem = windowRemaining(w)
      if (rem == null) continue
      const resetsAt = parseTime(w.resetAt)
      // Una ventana que ya se renovó vuelve a estar entera hasta que OmniRoute la lea de nuevo.
      windows.push({ name, remainingPct: resetsAt != null && resetsAt <= now ? 100 : Math.max(0, Math.min(100, rem)), resetsAt })
    }
    if (!windows.length) continue
    windows.sort((a, b) => a.remainingPct - b.remainingPct)
    const limitReached = cache.limitReached === true
    all.push({
      id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : String(p.provider ?? id),
      provider: typeof p.provider === 'string' ? p.provider : 'unknown',
      windows,
      remainingPct: limitReached ? 0 : windows[0].remainingPct,
      limitReached
    })
  }
  if (!all.length) return null
  const wanted = omniRouteProviderOf(model)
  const mine = wanted ? all.filter((c) => c.provider === wanted) : []
  return { connections: mine.length ? mine : all, matched: mine.length > 0, updatedAt: now }
}

/** Lo que enseña el indicador de Hermes: la conexión con más margen (OmniRoute pasa a la siguiente si una se agota). */
export function omniRouteQuotaInfo(q: OmniRouteQuota): {
  remainingPct: number
  period: string
  resetsAt: number | null
  note: string
} {
  const best = [...q.connections].sort((a, b) => b.remainingPct - a.remainingPct)[0]
  const tight = best.windows[0]
  const lines = q.connections.map((c) => `${c.name}: ${c.windows.map((w) => `${w.name} ${Math.round(w.remainingPct)}%`).join(', ')}`)
  const where = q.matched ? tr('Dato real de OmniRoute para el proveedor del modelo de Hermes.') : tr('Dato real de OmniRoute: la cuenta con más margen de las que tiene conectadas.')
  return { remainingPct: best.remainingPct, period: tight.name, resetsAt: tight.resetsAt, note: [lines.join(' · '), where].join(' · ') }
}

// ---------- Lectura en su panel ----------

const TIMEOUT_MS = 4000
/** Si la contraseña no entra, no se insiste: su panel bloquea tras varios intentos fallidos. */
const LOGIN_BACKOFF_MS = 30 * 60_000

let cookie: string | null = null
let loginBlockedUntil = 0

async function login(origin: string, password: string, doFetch: typeof fetch, now: number): Promise<boolean> {
  if (now < loginBlockedUntil) return false
  const res = await doFetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  const token = /(?:^|[;,]\s*)auth_token=([^;,\s]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1]
  if (!res.ok || !token) {
    loginBlockedUntil = now + LOGIN_BACKOFF_MS
    cookie = null
    return false
  }
  cookie = `auth_token=${token}`
  return true
}

async function getJson(origin: string, path: string, doFetch: typeof fetch, extra?: Record<string, string>, method = 'GET', timeoutMs = TIMEOUT_MS): Promise<{ status: number; body: unknown }> {
  const res = await doFetch(`${origin}${path}`, { method, headers: extra ?? (cookie ? { cookie } : {}), signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) return { status: res.status, body: null }
  return { status: res.status, body: await res.json().catch(() => null) }
}

/** OmniRoute solo pregunta la cuota a cada proveedor cada 70 min: si aún no la tiene, se le pide una vez (y no más a menudo). */
const REFRESH_EVERY_MS = 10 * 60_000
const REFRESH_TIMEOUT_MS = 30_000
let lastRefresh = 0

/** Hay conexiones activas pero OmniRoute aún no guardó su cuota (recién conectada o recién encendido). */
function missingLimits(quotaJson: unknown, limitsJson: unknown): boolean {
  const providers = isObj(quotaJson) && Array.isArray(quotaJson.providers) ? quotaJson.providers.filter(isObj) : []
  const caches = isObj(limitsJson) && isObj(limitsJson.caches) ? limitsJson.caches : {}
  return providers.some((p) => typeof p.connectionId === 'string' && !isObj(caches[p.connectionId]))
}

/**
 * Lee la cuota de las suscripciones conectadas en OmniRoute. null si está apagado, no tiene suscripciones con
 * dato o no se pudo entrar (sin contraseña guardada o no válida). Nunca lanza.
 */
export async function readOmniRouteQuota(opts: {
  origin: string
  password: string | null
  model: string | undefined
  /** En el espacio de la nube: la llave de su API (x-omniroute-cli-token), que entra sin la contraseña del panel. */
  headers?: () => Promise<Record<string, string>>
  doFetch?: typeof fetch
  now?: number
}): Promise<OmniRouteQuota | null> {
  const doFetch = opts.doFetch ?? fetch
  const now = opts.now ?? Date.now()
  try {
    const extra = opts.headers ? await opts.headers() : undefined
    const both = () => Promise.all([getJson(opts.origin, '/api/usage/quota', doFetch, extra), getJson(opts.origin, '/api/usage/provider-limits', doFetch, extra)])
    let [quota, limits] = await both()
    // Pide entrar (sin sesión o caducada): se entra con la contraseña del panel y se repite una vez.
    if (!extra && (quota.status === 401 || limits.status === 401)) {
      if (!opts.password || !(await login(opts.origin, opts.password, doFetch, now))) return null
      ;[quota, limits] = await both()
    }
    // Recién conectada la suscripción, OmniRoute aún no la ha preguntado: se le pide ahora (como su botón «Actualizar»).
    if (missingLimits(quota.body, limits.body) && now - lastRefresh >= REFRESH_EVERY_MS) {
      lastRefresh = now
      const fresh = await getJson(opts.origin, '/api/usage/provider-limits', doFetch, extra, 'POST', REFRESH_TIMEOUT_MS)
      if (fresh.body) limits = fresh
    }
    return parseOmniRouteQuota(quota.body, limits.body, opts.model, now)
  } catch {
    return null
  }
}

/** Solo para las pruebas: olvida la sesión y el bloqueo. */
export function resetOmniRouteSession(): void {
  cookie = null
  loginBlockedUntil = 0
  lastRefresh = 0
}
