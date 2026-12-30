// «/explorar [N] encargo»: el mismo encargo difícil lo hacen 2 o 3 agentes distintos a la vez, cada uno en su propia
// copia aislada de la carpeta (nadie pisa a nadie ni la carpeta del proyecto). kywai pasa las pruebas en cada copia
// y solo integra la del ganador: el que pasa las pruebas con el veredicto «cumple»; a igualdad, el cambio más pequeño.
// Las demás copias se tiran. Idea de agent-mcts (natsu0529/agent-mcts, MIT: ramas en worktrees puntuadas por las
// pruebas); reimplementada aquí con las copias aisladas y la verificación que kywai ya tenía.
import type { AgentConfig, ProviderKind, TaskTests, VerificationStatus } from '@shared/types'

export interface ExploreRequest {
  task: string
  /** Cuántos intentos a la vez (2–3; por defecto 3). */
  size: number
}

const SIZE_RE = /^(\d)\s*(?:agentes|intentos|ramas|agents|tries|branches)?(?=\s|$)/i

/** «/explorar [3] encargo» (también «/explora» y «/explore»). null si no es la orden. */
export function parseExploreRequest(text: string): ExploreRequest | null {
  const m = /^\/(?:explorar|explora|explore)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let rest = m[1].trim()
  let size = 3
  const s = SIZE_RE.exec(rest)
  if (s) {
    size = Math.min(3, Math.max(2, Number(s[1])))
    rest = rest.slice(s[0].length).trim()
  }
  return { task: rest.slice(0, 20_000), size }
}

/** Los que intentan: de programas distintos primero (cada uno se equivoca de otra forma), luego el resto. */
export function pickExplorers<T extends Pick<AgentConfig, 'id' | 'name' | 'provider'>>(agents: T[], size: number): T[] {
  const seen = new Set<ProviderKind>()
  const first: T[] = []
  const rest: T[] = []
  for (const a of agents) {
    if (!seen.has(a.provider)) {
      seen.add(a.provider)
      first.push(a)
    } else rest.push(a)
  }
  return [...first, ...rest].slice(0, size)
}

/** Lo que dejó cada intento al terminar. */
export interface ExploreCandidate {
  taskId: string
  agentName: string
  /** Terminó (aunque el verificador pusiera pegas). */
  done: boolean
  verdict?: VerificationStatus
  tests?: TaskTests['status']
  /** Líneas cambiadas (añadidas + quitadas); 0 si no cambió nada. */
  lines: number
}

/**
 * Puntos de un intento: primero las pruebas, luego el veredicto. Sin cambios no puede ganar, y con el veredicto en
 * contra o las pruebas en rojo tampoco: ser el menos malo no basta para entrar en el proyecto. Las pruebas en rojo solo
 * se perdonan si quien verificó lo dio por bueno (ya fallaban antes de empezar).
 */
function score(c: ExploreCandidate): number {
  if (!c.done || c.lines === 0) return -1
  if (c.verdict === 'failed' || (c.tests === 'failed' && c.verdict !== 'passed')) return -1
  const tests = c.tests === 'passed' ? 4 : c.tests === 'none' || c.tests === undefined ? 2 : 0
  const verdict = c.verdict === 'passed' ? 2 : 1
  return tests + verdict
}

/** El ganador, o null si ninguno vale (no terminaron, no cambiaron nada o no pasaron la comprobación). */
export function pickWinner(cands: ExploreCandidate[]): ExploreCandidate | null {
  let best: ExploreCandidate | null = null
  for (const c of cands) {
    const s = score(c)
    if (s < 0) continue
    if (!best || s > score(best) || (s === score(best) && c.lines < best.lines)) best = c
  }
  return best
}

/** Una línea por intento para el resumen del chat. */
export function candidateLine(c: ExploreCandidate, winner: boolean, t: (s: string, v?: Record<string, string | number>) => string): string {
  const tests = c.tests === 'passed' ? t('pruebas en verde') : c.tests === 'failed' ? t('pruebas en rojo') : t('sin pruebas')
  const verdict = c.verdict === 'passed' ? t('cumple') : c.verdict === 'failed' ? t('con fallos') : t('sin verificar')
  const state = !c.done ? t('no terminó') : c.lines === 0 ? t('no cambió nada') : `${tests}, ${verdict}, ${t('{n} líneas', { n: c.lines })}`
  return `${winner ? '🏆' : '·'} ${c.agentName}: ${state}`
}
