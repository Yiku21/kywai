// Calidad de cada agente a partir del registro de consumo (usage-runs.json): cuántas tareas hizo, cuántas le
// sirvieron al usuario (👍/👎), cuántas pasaron la verificación de otro agente a la primera, cuántas necesitaron
// corrección, cuántas fallaron o se pasaron a otro, y el tiempo y los tokens medianos. Por agente y por dificultad
// (kywai no clasifica las tareas por tipo: la dificultad que pone el coordinador es lo que hay).
// Función pura: la usan el panel «Cómo rinde cada agente», la ficha que ve el coordinador y la API móvil.
import type { Difficulty, ProviderKind, UsageCall, UsageRun } from './types'
import { CATEGORY_LABEL, type TaskCategory } from './taskCategory'

/** Dificultad de la tarea; «unknown» para registros anteriores a que se guardara. */
export type QualityGroup = Difficulty | 'unknown'

export interface QualityStats {
  /** Tareas en las que trabajó el agente (una tarea con varios intentos suyos cuenta una vez). */
  tasks: number
  /** Valoradas por el usuario y, de ellas, con 👍. */
  rated: number
  liked: number
  /**
   * Comprobadas por otro agente con un veredicto claro (CUMPLE o FALLOS); pasaron a la primera; necesitaron corrección
   * (el primer veredicto vio fallos) y, de esas, aprobadas tras corregir; y las que acabaron con fallos (requieren
   * intervención o se relevaron). Las «sin verificar» no cuentan en ninguna de estas: van aparte.
   */
  verified: number
  firstPass: number
  fixed: number
  passedAfterFix: number
  reviewFailed: number
  /** El verificador no dio un veredicto reconocible ni al pedírselo otra vez (no es aprobada ni suspendida). */
  unverified: number
  /** Fallaron con él (no pudo, o la terminó otro agente). */
  failed: number
  /** % de 👍 sobre las valoradas; % a la primera y % corregidas sobre las verificadas; % falladas sobre todas. null sin base. */
  likedPct: number | null
  firstPassPct: number | null
  fixedPct: number | null
  /** % sobre las verificadas. */
  passedAfterFixPct: number | null
  reviewFailedPct: number | null
  /** % sobre todas las tareas. */
  unverifiedPct: number | null
  failedPct: number | null
  /** Tiempo mediano de trabajo del agente en una tarea (incluida su corrección). */
  medianMs: number | null
  /** Tokens medianos (entrada + salida) por tarea; null si el agente no informa de sus tokens. */
  medianTokens: number | null
}

export interface AgentQuality extends QualityStats {
  agentId: string
  agentName: string
  provider: ProviderKind
  /** Lo mismo, por dificultad (fáciles, normales, difíciles y sin dato), solo las que tienen tareas. */
  byDifficulty: Array<QualityStats & { difficulty: QualityGroup }>
  /** Lo mismo, por tipo de tarea (imágenes, webs, código…), solo los que tienen tareas. */
  byCategory: Array<QualityStats & { category: TaskCategory }>
}

/** Mínimo de tareas para que el coordinador vea las cifras de calidad en la ficha (con menos, es ruido). */
export const QUALITY_MIN_TASKS = 5

export const DIFFICULTY_LABEL: Record<QualityGroup, string> = {
  easy: 'Fáciles',
  medium: 'Normales',
  hard: 'Difíciles',
  unknown: 'Sin dato'
}

const GROUP_ORDER: QualityGroup[] = ['hard', 'medium', 'easy', 'unknown']

/** Los becarios cuentan para su jefe («codex-becario-2» → «codex»). */
export const baseAgentId = (id: string): string => id.replace(/-becario-\d+$/, '')

/** Lo que hizo un agente en una tarea. */
interface Attempt {
  agentId: string
  ts: number
  difficulty: QualityGroup
  category?: TaskCategory
  ok: boolean
  cancelled: boolean
  /** Dijo «BLOQUEADA» (le faltaba algo): no cuenta como fallo del agente. */
  blocked: boolean
  /** Veredictos del verificador sobre su trabajo, en orden (uno por revisión: la primera y las de cada corrección). */
  verdicts: Array<'pass' | 'fail' | 'unverified'>
  rating?: 'up' | 'down'
  durationMs: number
  tokens: number
  noTokens: boolean
}

/** Agrupa las llamadas de cada tarea y las reparte por agente. */
function attempts(runs: UsageRun[], from: number, categoryOf?: (taskId: string) => TaskCategory | undefined): Attempt[] {
  const out: Attempt[] = []
  for (const run of runs) {
    const byTask = new Map<string, UsageCall[]>()
    for (const c of run.calls) {
      if (!c.taskId || (c.kind !== 'task' && c.kind !== 'verify')) continue
      const list = byTask.get(c.taskId) ?? []
      list.push(c)
      byTask.set(c.taskId, list)
    }
    for (const calls of byTask.values()) {
      calls.sort((a, b) => a.ts - b.ts)
      const mine = new Map<string, Attempt>()
      let last: Attempt | undefined
      let rating: 'up' | 'down' | undefined
      for (const c of calls) {
        if (c.kind === 'verify') {
          // El veredicto es sobre el trabajo de quien acaba de hacer la tarea (el relevo tiene los suyos).
          if (last && c.verdict) last.verdicts.push(c.verdict)
          continue
        }
        rating ??= c.rating
        const id = baseAgentId(c.agentId)
        const a = mine.get(id) ?? {
          agentId: id,
          ts: c.ts,
          difficulty: c.difficulty ?? 'unknown',
          category: c.category ?? categoryOf?.(c.taskId!),
          ok: false,
          cancelled: false,
          blocked: false,
          verdicts: [],
          durationMs: 0,
          tokens: 0,
          noTokens: false
        }
        a.ok = c.ok
        a.blocked = !c.ok && !!c.blocked
        // Registros antiguos sin «cancelled»: una llamada que no salió bien en una petición cancelada se canceló.
        a.cancelled = !c.ok && (!!c.cancelled || (c.cancelled === undefined && run.status === 'cancelled'))
        if (c.difficulty) a.difficulty = c.difficulty
        if (c.category) a.category = c.category
        a.durationMs += c.durationMs
        a.tokens += c.input + c.output
        a.noTokens ||= !!c.noTokens
        mine.set(id, a)
        last = a
      }
      for (const a of mine.values()) {
        if (a.cancelled || a.ts < from) continue
        // La valoración es del resultado que llegó al usuario: de quien la terminó, no de quien falló antes.
        if (a.ok) a.rating = rating
        out.push(a)
      }
    }
  }
  return out
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const v = [...values].sort((a, b) => a - b)
  const m = v.length >> 1
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2)
}

const pct = (part: number, total: number): number | null => (total > 0 ? Math.round((part / total) * 100) : null)

function stats(list: Attempt[]): QualityStats {
  const rated = list.filter((a) => a.rating)
  // Primer veredicto claro (el «sin verificar» de un intento no cuenta como aprobado ni como suspenso) y el último.
  const first = (a: Attempt) => a.verdicts.find((v) => v !== 'unverified')
  const final = (a: Attempt) => a.verdicts[a.verdicts.length - 1]
  const verified = list.filter((a) => first(a))
  const liked = rated.filter((a) => a.rating === 'up').length
  const firstPass = verified.filter((a) => first(a) === 'pass').length
  const fixed = verified.length - firstPass
  const passedAfterFix = verified.filter((a) => first(a) === 'fail' && final(a) === 'pass').length
  const reviewFailed = verified.filter((a) => final(a) === 'fail').length
  const unverified = list.filter((a) => a.verdicts.length && final(a) === 'unverified').length
  // Bloquearse por algo que falta (y decirlo) no es fallar: no castiga al agente.
  const failed = list.filter((a) => !a.ok && !a.blocked).length
  return {
    tasks: list.length,
    rated: rated.length,
    liked,
    verified: verified.length,
    firstPass,
    fixed,
    passedAfterFix,
    reviewFailed,
    unverified,
    failed,
    likedPct: pct(liked, rated.length),
    firstPassPct: pct(firstPass, verified.length),
    fixedPct: pct(fixed, verified.length),
    passedAfterFixPct: pct(passedAfterFix, verified.length),
    reviewFailedPct: pct(reviewFailed, verified.length),
    unverifiedPct: pct(unverified, list.length),
    failedPct: pct(failed, list.length),
    medianMs: median(list.map((a) => a.durationMs)),
    medianTokens: median(list.filter((a) => !a.noTokens).map((a) => a.tokens))
  }
}

/**
 * Calidad de cada agente en las tareas desde `from` (ms; 0 = todo el registro), de más a menos tareas.
 * Solo cuenta tareas (no planificar ni verificar); lo cancelado no cuenta.
 */
export function agentQuality(runs: UsageRun[], from = 0, categoryOf?: (taskId: string) => TaskCategory | undefined): AgentQuality[] {
  const list = attempts(runs, from, categoryOf)
  // Nombre y programa: de las llamadas del propio agente (las de sus becarios dicen «Becario»).
  const info = new Map<string, { name: string; provider: ProviderKind }>()
  for (const run of runs) {
    for (const c of run.calls) {
      const id = baseAgentId(c.agentId)
      if (c.agentId === id || !info.has(id)) info.set(id, { name: c.agentId === id ? c.agentName : id, provider: c.provider })
    }
  }
  const byAgent = new Map<string, Attempt[]>()
  for (const a of list) byAgent.set(a.agentId, [...(byAgent.get(a.agentId) ?? []), a])
  return [...byAgent.entries()]
    .map(([agentId, mine]) => ({
      agentId,
      agentName: info.get(agentId)?.name ?? agentId,
      provider: info.get(agentId)?.provider ?? 'cli',
      ...stats(mine),
      byDifficulty: GROUP_ORDER.map((difficulty) => ({ difficulty, list: mine.filter((a) => a.difficulty === difficulty) }))
        .filter((g) => g.list.length)
        .map((g) => ({ difficulty: g.difficulty, ...stats(g.list) })),
      byCategory: (Object.keys(CATEGORY_LABEL) as TaskCategory[])
        .map((category) => ({ category, list: mine.filter((a) => a.category === category) }))
        .filter((g) => g.list.length)
        .map((g) => ({ category: g.category, ...stats(g.list) }))
    }))
    .sort((a, b) => b.tasks - a.tasks || a.agentName.localeCompare(b.agentName))
}

const took = (ms: number): string => (ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`)
const kTokens = (n: number): string => (n >= 1000 ? `${Math.round(n / 1000)} k` : String(n))

/** «le sirvieron 7 de 9 valoradas; verificación: 6 de 8 a la primera, 2 con corrección; 1 falló o pasó a otro». */
function statsPhrase(q: QualityStats): string {
  const parts: string[] = []
  if (q.rated) parts.push(`le sirvieron al usuario ${q.liked} de ${q.rated} valoradas`)
  if (q.verified)
    parts.push(
      `verificación: ${q.firstPass} de ${q.verified} a la primera${q.fixed ? `, ${q.fixed} ${q.fixed === 1 ? 'necesitó' : 'necesitaron'} corrección${q.passedAfterFix ? ` (${q.passedAfterFix} aprobada${q.passedAfterFix === 1 ? '' : 's'} después)` : ''}` : ''}${q.reviewFailed ? `, ${q.reviewFailed} sin superar la revisión` : ''}`
    )
  if (q.unverified) parts.push(`${q.unverified} sin verificar`)
  parts.push(q.failed ? `${q.failed} ${q.failed === 1 ? 'falló o pasó' : 'fallaron o pasaron'} a otro (${q.failedPct} %)` : 'ninguna falló')
  return parts.join('; ')
}

/**
 * Línea corta para la ficha del coordinador, o null si el agente tiene menos de QUALITY_MIN_TASKS tareas.
 * Por dificultad solo las que tienen al menos 3 tareas y se distinguen del total (fallos, correcciones o 👎).
 */
export function qualityLine(q: AgentQuality | null | undefined, days = 30): string | null {
  if (!q || q.tasks < QUALITY_MIN_TASKS) return null
  const cost = [q.medianMs != null && `unos ${took(q.medianMs)}`, q.medianTokens != null && `${kTokens(q.medianTokens)} tokens`].filter(Boolean).join(' y ')
  const groups = q.byDifficulty
    .filter((g) => g.difficulty !== 'unknown' && g.tasks >= 3 && (g.failed || g.fixed || g.unverified || g.rated > g.liked))
    .map((g) => `${DIFFICULTY_LABEL[g.difficulty].toLowerCase()} ${g.tasks}: ${statsPhrase(g)}`)
  const kinds = q.byCategory
    .filter((g) => g.category !== 'other' && g.tasks >= 2)
    .map((g) => `${CATEGORY_LABEL[g.category]} ${g.tasks}: ${g.verified ? `${g.firstPass} de ${g.verified} a la primera` : 'sin verificar'}${g.failed ? `, ${g.failed} fallida${g.failed === 1 ? '' : 's'}` : ''}${g.medianMs != null ? `, unos ${took(g.medianMs)}` : ''}`)
  return `calidad (${days} días, ${q.tasks} tareas): ${statsPhrase(q)}${cost ? `; mediana ${cost} por tarea` : ''}${groups.length ? ` · por dificultad → ${groups.join(' · ')}` : ''}${kinds.length ? ` · por tipo de tarea → ${kinds.join(' · ')}` : ''}`
}

/** Ventana y umbrales de «mala racha»: con pocas tareas ya se ve si un agente suspende casi siempre. */
export const POOR_RECORD_DAYS = 14
export const POOR_RECORD_MIN_TASKS = 3
export const POOR_RECORD_PCT = 60

/**
 * Motivo («3 de 3 tareas sin superar la revisión o fallidas en 14 días») si el agente está en mala racha: en los
 * últimos POOR_RECORD_DAYS días hizo al menos POOR_RECORD_MIN_TASKS tareas y en el POOR_RECORD_PCT % o más acabó
 * suspendido por el verificador (tras correcciones) o sin poder hacerlas. Corregir y aprobar no cuenta en contra:
 * solo lo que no llegó a buen puerto. null si no.
 */
export function poorRecordReason(q: QualityStats | null | undefined, days = POOR_RECORD_DAYS): string | null {
  const r = poorRecord(q)
  return r && `${r.bad} de ${r.tasks} tareas sin superar la revisión o fallidas en ${days} días`
}

/** Las cifras de la mala racha (tareas que acabaron mal y tareas en total), o null si no la hay. */
export function poorRecord(q: QualityStats | null | undefined): { bad: number; tasks: number } | null {
  if (!q || q.tasks < POOR_RECORD_MIN_TASKS) return null
  const bad = Math.min(q.reviewFailed + q.failed, q.tasks)
  return bad * 100 < POOR_RECORD_PCT * q.tasks ? null : { bad, tasks: q.tasks }
}

/** Cómo verifica cada agente: cuántas revisiones hizo, cuánto tarda (mediana) y cuántas sin veredicto claro. */
export interface VerifierStats {
  count: number
  medianMs: number
  unclear: number
}

/** Verificaciones desde `from` (ms), por agente. Las detenidas no cuentan. */
export function verifierStats(runs: UsageRun[], from = 0): Map<string, VerifierStats> {
  const by = new Map<string, { ms: number[]; unclear: number }>()
  for (const run of runs)
    for (const c of run.calls) {
      if (c.kind !== 'verify' || c.ts < from || c.cancelled || !c.verdict) continue
      const id = baseAgentId(c.agentId)
      const s = by.get(id) ?? { ms: [], unclear: 0 }
      s.ms.push(c.durationMs)
      if (c.verdict === 'unverified') s.unclear++
      by.set(id, s)
    }
  return new Map([...by].map(([id, s]) => [id, { count: s.ms.length, medianMs: median(s.ms) ?? 0, unclear: s.unclear }]))
}

/**
 * Verificador que no sirve: la mitad o más de sus revisiones acabaron sin veredicto (p. ej. Aider con un modelo
 * retirado, que responde con un error). Basta una: no se le vuelve a dar si hay otro.
 */
export function unreliableVerifier(s: VerifierStats | undefined): boolean {
  return !!s && s.unclear > 0 && s.unclear / s.count >= 0.5
}

/** Mínimo de verificaciones para fiarse de su tiempo, y cuánto más rápido tiene que ser uno para preferirlo. */
export const VERIFIER_MIN_SAMPLES = 3
export const VERIFIER_FASTER = 1.5

/**
 * Compara dos verificadores igual de válidos: < 0 si conviene `a`. Solo decide con datos de los dos: el que da menos
 * veces «sin veredicto» y, si no, el claramente más rápido (VERIFIER_FASTER veces). 0 si no hay datos o se parecen.
 */
export function compareVerifiers(a: VerifierStats | undefined, b: VerifierStats | undefined): number {
  if (!a || !b || a.count < VERIFIER_MIN_SAMPLES || b.count < VERIFIER_MIN_SAMPLES) return 0
  const ua = a.unclear / a.count
  const ub = b.unclear / b.count
  if (Math.abs(ua - ub) >= 0.2) return ua - ub
  if (a.medianMs * VERIFIER_FASTER <= b.medianMs) return -1
  if (b.medianMs * VERIFIER_FASTER <= a.medianMs) return 1
  return 0
}

/** Diferencia máxima (puntos de % a la primera o de % fallidas) para considerar que dos agentes rinden igual. */
export const PEER_QUALITY_GAP = 15
/**
 * Cuánta más cuota libre (puntos de %) hace falta para cambiar de agente, y cuántas veces más lento puede ser el otro.
 * 1.300.0 («que reparta siempre y cuando no haga la tarea más lenta» y «que mire qué agente tiene menos cuota»):
 * basta con 15 puntos más de cuota (antes 25) y el otro no puede tardar más de 1,25 veces (antes 2: ya no se acepta
 * hacerla más lenta; el margen es solo el ruido de las medianas).
 */
export const PEER_QUOTA_GAP = 15
export const PEER_SLOWER = 1.25

interface PeerInput {
  pct: number | null
  stats: QualityStats | undefined
}

/**
 * Con calidad parecida, al que tiene más cuota: el compañero que en ese tipo de tarea tiene al menos 3 verificadas
 * (igual que el elegido), un % a la primera a menos de PEER_QUALITY_GAP puntos y no más fallidas, no tarda más de
 * PEER_SLOWER veces lo que el elegido (si el elegido es mucho más rápido, se queda) y tiene al menos PEER_QUOTA_GAP
 * puntos más de cuota libre. El de más cuota de los que cumplen; null si ninguno.
 */
export function freerPeerChoice(from: PeerInput, peers: Array<PeerInput & { id: string }>): { id: string; pct: number } | null {
  const mine = from.stats
  if (from.pct == null || !mine || mine.verified < 3 || mine.firstPassPct == null) return null
  let best: { id: string; pct: number } | null = null
  for (const p of peers) {
    const s = p.stats
    if (p.pct == null || p.pct < from.pct + PEER_QUOTA_GAP || !s || s.verified < 3 || s.firstPassPct == null) continue
    if (s.firstPassPct < mine.firstPassPct - PEER_QUALITY_GAP || (s.failedPct ?? 0) > (mine.failedPct ?? 0) + PEER_QUALITY_GAP) continue
    if (mine.medianMs != null && s.medianMs != null && s.medianMs > mine.medianMs * PEER_SLOWER) continue
    if (!best || p.pct > best.pct) best = { id: p.id, pct: p.pct }
  }
  return best
}

/** Consejo de la tarjeta de puntuación: qué hacer con este agente según sus cifras. */
export type ScoreTip = 'few' | 'fails' | 'fixes' | 'reliable' | 'ok'

/**
 * Puntuación de 0 a 100 de un agente para las tarjetas de «Cómo rinde cada agente» (idea de OpenCognit, 7 dic 2026):
 * pesa lo que pasó la verificación a la primera (50 %), lo que te sirvió (30 %) y lo que no falló (20 %); sin una de
 * esas cifras, se reparte entre las que hay. null si no hay ninguna.
 */
export function agentScore(st: QualityStats): { score: number | null; grade: 'A' | 'B' | 'C' | 'D' | null; tip: ScoreTip } {
  const parts: Array<[number, number]> = []
  if (st.firstPassPct != null) parts.push([st.firstPassPct, 0.5])
  if (st.likedPct != null) parts.push([st.likedPct, 0.3])
  if (st.failedPct != null) parts.push([100 - st.failedPct, 0.2])
  const weight = parts.reduce((n, [, w]) => n + w, 0)
  const score = weight ? Math.round(parts.reduce((n, [v, w]) => n + v * w, 0) / weight) : null
  const grade = score == null ? null : score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D'
  const tip: ScoreTip =
    st.tasks < QUALITY_MIN_TASKS ? 'few' : (st.failedPct ?? 0) >= 30 ? 'fails' : (st.fixedPct ?? 0) >= 40 ? 'fixes' : (score ?? 0) >= 85 ? 'reliable' : 'ok'
  return { score, grade, tip }
}

/** Un compañero para freePeerChoice: su cuota, su calidad en ese tipo de tarea y si está trabajando ahora. */
export interface BusyPeerInput extends PeerInput {
  busy: boolean
}

/**
 * El elegido está ocupado: la tarea no espera si hay un compañero LIBRE que rinde igual en ese tipo de tarea (las mismas
 * reglas que freerPeerChoice: 3 verificadas cada uno, a menos de PEER_QUALITY_GAP puntos, no más fallidas y no más de
 * PEER_SLOWER veces más lento) y al que no le queda menos cuota que al elegido (así no se gasta la más escasa). De los
 * que cumplen, el de más cuota; null si ninguno o si el elegido está libre.
 */
export function freePeerChoice(from: BusyPeerInput, peers: Array<BusyPeerInput & { id: string }>): { id: string; pct: number } | null {
  const mine = from.stats
  if (!from.busy || from.pct == null || !mine || mine.verified < 3 || mine.firstPassPct == null) return null
  let best: { id: string; pct: number } | null = null
  for (const p of peers) {
    const s = p.stats
    if (p.busy || p.pct == null || p.pct < from.pct || !s || s.verified < 3 || s.firstPassPct == null) continue
    if (s.firstPassPct < mine.firstPassPct - PEER_QUALITY_GAP || (s.failedPct ?? 0) > (mine.failedPct ?? 0) + PEER_QUALITY_GAP) continue
    if (mine.medianMs != null && s.medianMs != null && s.medianMs > mine.medianMs * PEER_SLOWER) continue
    if (!best || p.pct > best.pct) best = { id: p.id, pct: p.pct }
  }
  return best
}
