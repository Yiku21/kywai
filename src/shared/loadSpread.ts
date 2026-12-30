// Repartir la carga entre agentes (v1.48.0): cuando varias tareas iguales e independientes (analizar 10 vídeos, revisar 8
// webs, hacer 10 reels…) caen casi todas en el mismo agente, se reparten entre los que pueden hacerlas, con más peso a
// quien tiene más cuota libre. Así se acaba antes (cada uno lleva su parte a la vez) y no se agota la cuota de uno solo.
// Aquí está lo puro; el orquestador lo llama al validar un plan y al lanzar los vídeos de una tanda.

/** Lo que hace falta saber de un agente para repartirle trabajo. */
export interface SpreadAgent {
  id: string
  /** Puede ejecutar comandos y leer archivos (los de solo texto no sirven para repartir trabajo de archivos). */
  terminal: boolean
  /** Modelo local: lento y de una tarea a la vez, no se le reparte. */
  local: boolean
  /** Tiene el navegador de kywai (para las tareas que lo necesitan). */
  browser: boolean
  /** Cuota que le queda (0–100); null si no se sabe; `unlimited` si no tiene tope. */
  pct: number | null
  unlimited?: boolean
  /** Tareas a la vez que admite (él y sus copias). */
  slots: number
  /** Tareas suyas en marcha ahora mismo (de otras peticiones). */
  busy: number
}

/** Una tarea que se puede mover de agente. */
export interface SpreadItem {
  key: string
  /** Agente que le puso el coordinador (o el que le tocaría). */
  agentId: string
  /** Pide terminal (da archivos o ejecuta cosas). Por defecto, sí. */
  terminal?: boolean
  needsBrowser?: boolean
  /** No se mueve: el usuario nombró al agente, retoma su sesión, etc. */
  fixed?: boolean
}

export interface SpreadThresholds {
  /** Con la cuota igual o por debajo de esto, el agente descansa (no se le reparte nada si hay otros). */
  alert: number
  warn: number
}

export interface SpreadMove {
  key: string
  from: string
  to: string
}

/** Desde cuántas tareas iguales e independientes se mira el reparto. */
export const SPREAD_MIN_SIBLINGS = 3

/** Cuota que se supone cuando no se mide aquí: saludable (a la par de una suscripción holgada, sin penalizar). */
const UNKNOWN_PCT = 80

/** Cuánto «cabe» en un agente: su cuota libre, menos si ya está trabajando en otra cosa. */
export function agentWeight(a: SpreadAgent, th: SpreadThresholds): number {
  if (a.local) return 0
  const pct = a.unlimited ? 100 : (a.pct ?? UNKNOWN_PCT)
  if (!a.unlimited && a.pct != null && a.pct <= th.alert) return 0
  // Al borde de la advertencia solo se le da lo justo.
  const base = !a.unlimited && a.pct != null && a.pct <= th.warn ? Math.max(pct, 5) / 2 : pct
  return Math.max(base, 5) / (1 + a.busy)
}

/**
 * Los grupos de tareas «hermanas»: sin dependencias entre ellas, con las mismas dependencias, el mismo tipo de entrega y
 * la misma dificultad (la misma forma de trabajo repetida para cosas distintas). Solo los grupos de
 * {@link SPREAD_MIN_SIBLINGS} o más.
 */
export function siblingGroups(tasks: { key: string; dependsOn: string[]; deliverable: string; difficulty: string; continues?: boolean }[]): string[][] {
  const groups = new Map<string, string[]>()
  const keys = new Set(tasks.map((t) => t.key))
  for (const t of tasks) {
    if (t.continues) continue
    // Una tarea de la que depende otra del mismo grupo no es hermana de ella.
    const sig = `${[...t.dependsOn].sort().join(',')}|${t.deliverable}|${t.difficulty}`
    groups.set(sig, [...(groups.get(sig) ?? []), t.key])
  }
  return [...groups.values()].filter((g) => g.length >= SPREAD_MIN_SIBLINGS && g.every((k) => keys.has(k)))
}

/** Cuota que se supone a un agente cuya cuota kywai no mide (la misma que en el reparto): cuota saludable. */
export const UNKNOWN_QUOTA_PCT = UNKNOWN_PCT

export interface LookRankOptions<T> {
  /** Tareas hechas recientemente (p. ej. últimas 24 h): entre libres con cuota sana, va primero quien lleva menos. */
  recentOf?: (a: T) => number
  /** Agentes con cuota baja (<= aviso): pasan detrás de los que tienen cuota sana aunque lleven menos tareas. */
  lowQuota?: (a: T) => boolean
}

/**
 * Orden de la consulta rápida («mirar»): primero los agentes que no están trabajando, luego los que tienen cuota sana,
 * después quien lleva menos tareas recientes (si se pasa `recentOf`), luego el de más cuota libre y, a igualdad, el
 * orden de antes (Claude, Codex, Gemini). Antes el orden era fijo y Claude salía siempre primero.
 */
export function rankLookCandidates<T extends { id: string }>(
  cands: T[],
  isBusy: (id: string) => boolean,
  pctOf: (a: T) => number,
  opts: LookRankOptions<T> = {}
): T[] {
  const recent = opts.recentOf
  const low = opts.lowQuota
  return cands
    .map((a, i) => ({ a, i }))
    .sort(
      (x, y) =>
        (isBusy(x.a.id) ? 1 : 0) - (isBusy(y.a.id) ? 1 : 0) ||
        (low ? (low(x.a) ? 1 : 0) - (low(y.a) ? 1 : 0) : 0) ||
        (recent ? recent(x.a) - recent(y.a) : 0) ||
        pctOf(y.a) - pctOf(x.a) ||
        x.i - y.i
    )
    .map((x) => x.a)
}

/**
 * Las piezas independientes que NO son hermanas: encargos distintos que no se necesitan entre sí (sin dependencias, no
 * «continúan» nada y no están ya en un grupo de hermanas). Solo si son 2 o más; si no, [].
 */
export function independentPieces(tasks: { key: string; dependsOn: string[]; continues?: boolean }[], exclude: Set<string> = new Set()): string[] {
  const out = tasks.filter((t) => !t.continues && t.dependsOn.length === 0 && !exclude.has(t.key)).map((t) => t.key)
  return out.length >= 2 ? out : []
}

/**
 * Reparte las tareas entre los agentes que pueden con ellas. Solo se mueve lo que sobra: cada agente se queda con
 * lo suyo hasta su parte justa (según su cuota libre) y el resto pasa a quien tiene hueco. Lo elegido por el
 * coordinador por especialidad no se toca mientras no sobrecargue a nadie.
 */
export function spreadLoad(items: SpreadItem[], agents: SpreadAgent[], th: SpreadThresholds): SpreadMove[] {
  const n = items.length
  if (n < 2) return []
  const weight = new Map(agents.map((a) => [a.id, agentWeight(a, th)]))
  const able = (a: SpreadAgent, it: SpreadItem): boolean => (weight.get(a.id) ?? 0) > 0 && (it.terminal === false || a.terminal) && (!it.needsBrowser || a.browser)
  const pool = agents.filter((a) => (weight.get(a.id) ?? 0) > 0 && (a.terminal || items.every((i) => i.terminal === false)))
  const total = pool.reduce((s, a) => s + (weight.get(a.id) ?? 0), 0)
  if (pool.length < 2 || total <= 0) return []
  // Lo que le toca a cada uno: su parte del total, redondeada hacia arriba (y como mucho lo que admite a la vez, salvo que sobre).
  const max = new Map(pool.map((a) => [a.id, Math.max(1, Math.ceil((n * (weight.get(a.id) ?? 0)) / total))]))
  const current = new Map<string, string>(items.map((i) => [i.key, i.agentId]))
  const count = (id: string): number => [...current.values()].filter((x) => x === id).length
  const moves: SpreadMove[] = []
  // Los que están en un agente que descansa (o local) salen primero; luego los que sobran en el que se pasa de su parte.
  const surplus = (): SpreadItem[] => {
    const out: SpreadItem[] = []
    const ids = new Set(items.map((i) => current.get(i.key)!))
    for (const id of ids) {
      const mine = items.filter((i) => current.get(i.key) === id)
      const cap = max.get(id) ?? 0
      const movable = mine.filter((i) => !i.fixed)
      const fixedCount = mine.length - movable.length
      const excess = Math.max(0, mine.length - Math.max(cap, fixedCount))
      // Se quedan los primeros (los que el coordinador puso antes) y se mueven los últimos.
      out.push(...movable.slice(movable.length - Math.min(excess, movable.length)))
    }
    return out
  }
  for (const it of surplus()) {
    const from = current.get(it.key)!
    const targets = pool
      .filter((a) => a.id !== from && able(a, it) && count(a.id) < (max.get(a.id) ?? 0))
      .sort((a, b) => count(a.id) / (weight.get(a.id) ?? 1) - count(b.id) / (weight.get(b.id) ?? 1))
    const to = targets[0]
    if (!to) continue
    current.set(it.key, to.id)
    moves.push({ key: it.key, from, to: to.id })
  }
  return moves
}
