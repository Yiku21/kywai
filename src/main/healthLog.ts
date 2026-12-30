/**
 * Registro de salud: qué funciones de kywai salen bien, cuáles fallan y por qué, para verlo antes que el usuario.
 *
 * Cada vez que termina una tarea de un agente, una imagen, un vídeo, una voz o un trabajo del estudio (una edición, una
 * demo, unas portadas, una publicación en redes), se apunta aquí si salió o no, cuánto tardó y el motivo que dio el programa. También lo que el comprobador de entregas no encontró tras pedirlo otra vez
 * y los programas de fondo que hubo que parar. Con eso, `healthReport` dice de los últimos 7 días cuánto falla cada
 * función, las últimas causas y qué está en marcha ahora sin dar señales.
 *
 * Solo datos, nunca lo que escribió la persona: la función, sí o no, la duración y el motivo del programa (una línea).
 * Lo lee «Salud» de Administrar cuentas en kywai cloud (`getHealth`), que junta el de todas las cuentas.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { logSession } from './sessionLog'

/**
 * task: tarea de un agente; delivery: entrega que no llegó; job: programa de fondo que hubo que parar.
 * Del estudio de contenido: video (/video, /serie, /doblar y las películas), edit (/editar y /recortes), demo (/demo),
 * cover (/miniatura y las portadas de los reels) y publish (publicar en Instagram y TikTok).
 * view: las vistas del equipo (el espacio en 3D y en 2D) y la ventana; lo apunta la interfaz (viewHealth.ts).
 * plan: las acciones que pide quien coordina en su respuesta (un vídeo, una rutina, conectar, añadir a una tarea,
 * adjuntar): si todas se podían hacer o cuál no (planActions.ts).
 */
export type HealthFn = 'task' | 'image' | 'video' | 'voice' | 'edit' | 'demo' | 'cover' | 'publish' | 'view' | 'delivery' | 'job' | 'plan'
export const HEALTH_FNS: HealthFn[] = ['task', 'image', 'video', 'voice', 'edit', 'demo', 'cover', 'publish', 'view', 'delivery', 'job', 'plan']

export interface HealthEvent {
  at: number
  fn: HealthFn
  ok: boolean
  /** Cuánto tardó. */
  ms?: number
  /** Con qué se hizo (el motor de imagen, la voz, el agente). */
  how?: string
  /** Por qué falló, en una línea: el motivo que dio el programa. */
  why?: string
  /** ID de sesión de la conversación para la que trabajaba (sessionLog.ts); sin él, «sin sesión». */
  session?: string
}

export interface HealthRunning {
  kind: 'agent' | 'job'
  /** El agente o el programa de fondo. */
  label: string
  startedAt?: number
  /** Cuánto lleva sin dar señales. */
  quietMs: number
}

export interface HealthReport {
  at: number
  /** De cuántos días son las cuentas de `functions`. */
  days: number
  /** `ok`/`failed`: en esos días; `okDay`/`failedDay`: solo en las últimas 24 horas (lo que decide un aviso). */
  functions: { fn: HealthFn; ok: number; failed: number; okDay: number; failedDay: number }[]
  /** Las últimas causas de fallo, de la más nueva a la más vieja. */
  causes: { at: number; fn: HealthFn; why: string; how?: string }[]
  /** Lo que está en marcha ahora. */
  running: HealthRunning[]
  /** Cuántos de `running` llevan más de media hora sin dar señales. */
  stuck: number
}

const KEEP_MS = 30 * 24 * 3600_000
const MAX_EVENTS = 3000
const SAVE_MS = 1500
export const HEALTH_DAYS = 7
/** Sin dar señales este tiempo, lo que está en marcha cuenta como colgado. */
export const STUCK_MS = 30 * 60_000
const MAX_CAUSES = 10
const WHY_MAX = 160

let file = ''
let events: HealthEvent[] = []
let saveTimer: NodeJS.Timeout | null = null

const valid = (e: unknown): e is HealthEvent =>
  !!e && typeof e === 'object' && typeof (e as HealthEvent).at === 'number' && HEALTH_FNS.includes((e as HealthEvent).fn) && typeof (e as HealthEvent).ok === 'boolean'

export function initHealthLog(workspaceRoot: string): void {
  file = join(workspaceRoot, 'health-log.json')
  events = []
  try {
    if (existsSync(file)) {
      const j = JSON.parse(readFileSync(file, 'utf8')) as { events?: unknown[] }
      events = (Array.isArray(j.events) ? j.events : []).filter(valid)
    }
  } catch {
    events = []
  }
}

function save(): void {
  if (!file) return
  try {
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify({ events }), 'utf8')
    renameSync(tmp, file)
  } catch (e) {
    console.error('[cowork] no se pudo guardar el registro de salud', e)
  }
}

export function flushHealthLog(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  save()
}

/** Lo que queda de una ruta: «…» y, si la tenía, la extensión (y los dos puntos o el punto con que sigue la frase). */
function hidePath(m: string): string {
  const tail = /[:.]+$/.exec(m)?.[0] ?? ''
  const path = tail ? m.slice(0, -tail.length) : m
  return `…${/\.[A-Za-z0-9]{1,5}$/.exec(path)?.[0] ?? ''}${tail}`
}

/** Una ruta entre comillas (así las citan Node y Python): todo lo de dentro, tenga o no espacios. */
const QUOTED_PATH = /(?<![A-Za-z0-9])(['"])((?:(?!\1)[^\n])*[\\/](?:(?!\1)[^\n])*)\1/g
/**
 * Una ruta completa sin comillas (empieza en / o en una letra de unidad). Las carpetas pueden llevar espacios («Mi
 * novela secreta»); el último tramo llega hasta su extensión, hasta los dos puntos con que sigue la frase o, si no hay
 * ni lo uno ni lo otro, hasta el primer espacio.
 */
const FULL_PATH = /(?<![A-Za-z0-9])(?:[A-Za-z]:)?(?:[\\/]+[^\\/"'«»;,()\n]+(?=[\\/]))+[\\/]+(?:[^\\/"'«»;,()\n:]*?\.[A-Za-z0-9]{1,5}(?![A-Za-z0-9])|[^\\/"'«»;,()\n:]+(?=:\s)|[^\\/\s"'«»;,()]+)/g
/** Lo que quede con pinta de ruta (un trozo de una relativa): dos tramos o más, sin espacios. */
const LOOSE_PATH = /(?:(?<![A-Za-z])[A-Za-z]:)?(?:[\\/]+[^\\/\s"'«»;,()]+){2,}/g

/**
 * Las rutas de archivo y las direcciones no van al registro: el nombre de un archivo puede llevar palabras de la
 * persona (el título de su vídeo) y una dirección, una clave. Queda solo la extensión: «….mp4».
 */
export function withoutPaths(s: string): string {
  return s
    .replace(QUOTED_PATH, (_m, q: string, path: string) => `${q}${hidePath(path)}${q}`)
    .replace(FULL_PATH, hidePath)
    .replace(LOOSE_PATH, hidePath)
}

/** Una línea, sin saltos ni espacios de más y sin pasarse de largo. */
function oneLine(s: string | undefined, max: number): string {
  const t = (s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/**
 * Apunta cómo salió algo. Nunca lanza: el registro no puede estropear lo que está midiendo. Sin `initHealthLog` (las
 * pruebas, un proceso aparte) se queda en memoria y no escribe nada.
 */
export function recordHealth(fn: HealthFn, ok: boolean, info: { ms?: number; how?: string; why?: string; at?: number } = {}): void {
  try {
    const at = info.at ?? Date.now()
    // Del motivo solo se guarda el principio (WHY_MAX): no hace falta limpiar un volcado entero.
    const why = ok ? '' : oneLine(withoutPaths((info.why ?? '').slice(0, 2000)), WHY_MAX)
    const how = oneLine(info.how, 60)
    const session = logSession()
    events.push({ at, fn, ok, ...(typeof info.ms === 'number' && info.ms >= 0 ? { ms: Math.round(info.ms) } : {}), ...(how ? { how } : {}), ...(why ? { why } : {}), ...(session ? { session } : {}) })
    const from = at - KEEP_MS
    if (events.length > MAX_EVENTS || events[0].at < from) events = events.filter((e) => e.at >= from).slice(-MAX_EVENTS)
    if (file && !saveTimer) {
      saveTimer = setTimeout(() => {
        saveTimer = null
        save()
      }, SAVE_MS)
      saveTimer.unref?.()
    }
  } catch (e) {
    console.warn('[cowork] no se pudo apuntar en el registro de salud', e)
  }
}

/**
 * Mide una función entera: apunta si salió y cuánto tardó, y si lanza, por qué. `okOf` decide si un resultado que no
 * lanza cuenta como bueno; `aborted` (se pulsó «Detener») no se apunta, porque no es un fallo.
 */
export async function withHealth<T>(fn: HealthFn, work: () => Promise<T>, opts: { how?: string; aborted?: () => boolean; okOf?: (r: T) => { ok: boolean; why?: string; how?: string } } = {}): Promise<T> {
  const t0 = Date.now()
  try {
    const r = await work()
    if (!opts.aborted?.()) {
      const judged = opts.okOf ? opts.okOf(r) : { ok: true }
      recordHealth(fn, judged.ok, { ms: Date.now() - t0, how: judged.how ?? opts.how, why: judged.why })
    }
    return r
  } catch (e) {
    if (!opts.aborted?.()) recordHealth(fn, false, { ms: Date.now() - t0, how: opts.how, why: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

export function healthEvents(): HealthEvent[] {
  return events
}

/** De qué tipo fue un fallo. Solo el tipo: el texto del programa no entra en el encargo de quien coordina. */
const TROUBLE: [RegExp, string][] = [
  [/cuota|quota|l[ií]mite de uso|usage limit|rate.?limit|\b429\b/i, 'sin cuota'],
  [/sesi[oó]n|inicia|log ?in|auth|\b401\b|\b403\b/i, 'su cuenta pidió conectarse'],
  [/model/i, 'su modelo no respondió o ya no existe'],
  [/tard|timeout|timed out|sin dar señales|agot[oó] el tiempo/i, 'tardó demasiado'],
  [/overloaded|saturad|\b5\d\d\b|conexi[oó]n|network|ECONN|fetch failed/i, 'su servicio falló']
]
/** Lo de hace más ya lo cuenta su historial de 30 días. */
export const TROUBLE_DAYS = 3

const ago = (ms: number): string => (ms < 3600_000 ? 'hace menos de una hora' : ms < 48 * 3600_000 ? `hace ${Math.round(ms / 3600_000)} h` : `hace ${Math.round(ms / 86_400_000)} días`)

/**
 * Cómo le ha ido estos días a un agente, en una línea para quien reparte, o null si no falló nada. Los porcentajes de 30
 * días esconden que algo se rompió ayer; y si después del fallo ya le salió bien, también se dice.
 */
export function recentTrouble(name: string, now = Date.now()): string | null {
  const mine = events.filter((e) => e.how === name && e.at <= now && e.at >= now - TROUBLE_DAYS * 86_400_000)
  const work = mine.filter((e) => e.fn === 'task')
  const failed = work.filter((e) => !e.ok)
  const undelivered = mine.filter((e) => e.fn === 'delivery' && !e.ok).length
  if (!failed.length && !undelivered) return null
  const kinds = new Map<string, number>()
  for (const e of failed) {
    const kind = TROUBLE.find(([re]) => re.test(e.why ?? ''))?.[1]
    if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1)
  }
  const why = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => (n > 1 ? `${k} ×${n}` : k))
  const last = failed.at(-1)
  const since = last ? work.filter((e) => e.ok && e.at > last.at).length : 0
  return [
    ...(last ? [`fallaron ${failed.length} de ${work.length} intentos (${[...why, `el último, ${ago(now - last.at)}`].join('; ')})${since ? `, y desde entonces ${since === 1 ? 'le salió bien 1' : `le salieron bien ${since}`}` : ''}`] : []),
    ...(undelivered ? [`${undelivered} ${undelivered === 1 ? 'entrega que dijo hacer no estaba' : 'entregas que dijo hacer no estaban'}`] : [])
  ].join('; ')
}

/**
 * El parte de salud de ahora. `running`: lo que está en marcha según quien lo sabe (los agentes trabajando y los
 * programas de fondo), que este archivo no conoce.
 */
export function healthReport(running: HealthRunning[] = [], now = Date.now()): HealthReport {
  const from = now - HEALTH_DAYS * 24 * 3600_000
  const recent = events.filter((e) => e.at >= from && e.at <= now)
  const dayFrom = now - 24 * 3600_000
  const functions = HEALTH_FNS.map((fn) => {
    const mine = recent.filter((e) => e.fn === fn)
    const ok = mine.filter((e) => e.ok).length
    const day = mine.filter((e) => e.at >= dayFrom)
    const okDay = day.filter((e) => e.ok).length
    return { fn, ok, failed: mine.length - ok, okDay, failedDay: day.length - okDay }
  })
  const causes = recent
    .filter((e) => !e.ok && e.why)
    .slice(-MAX_CAUSES)
    .reverse()
    .map((e) => ({ at: e.at, fn: e.fn, why: e.why!, ...(e.how ? { how: e.how } : {}) }))
  const live = running.map((r) => ({ ...r, label: oneLine(r.label, 80), quietMs: Math.max(0, Math.round(r.quietMs)) }))
  return { at: now, days: HEALTH_DAYS, functions, causes, running: live, stuck: live.filter((r) => r.quietMs >= STUCK_MS).length }
}

/** Para las pruebas: empezar de cero sin archivo. */
export function __resetHealthLogForChecks(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  file = ''
  events = []
}
