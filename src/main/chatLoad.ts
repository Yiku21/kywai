// Cómo se reparte el trabajo entre los agentes de un chat y sus hilos (22 dic 2026):
// - «Cuando lleva más de media hora, dárselo a otro agente […] bifurcar las tareas para diferentes agentes. Así usas las
//   cuotas de todos»: lo nuevo no va a quien ya lleva media hora de trabajo ni a quien está ocupado si otro libre encaja.
// - «Que sea la tarea que más concierne a cada gente»: solo cambia de manos si el otro encaja (casi) igual según su ficha.
// - «Si una tarea es de suma importancia para que otra funcione, no se la des a la gente más lento»: fastForBlocker.
// Las otras reglas de reparto piden 3 tareas verificadas de los dos agentes, y quien no recibe trabajo nunca las junta.
import type { QualityStats } from '@shared/agentQuality'
import { PEER_QUALITY_GAP, PEER_SLOWER } from '@shared/agentQuality'
import type { AgentId, Task } from '@shared/types'

/** Trabajo de un agente a partir del cual lo nuevo va a otro. */
export const SHIFT_MS = 30 * 60_000
/** Solo cuenta el trabajo reciente: lo que dura la ventana de cuota de las suscripciones. */
export const LOAD_WINDOW_MS = 5 * 3_600_000
/** Con esta cuota libre (en %) un agente puede recibir trabajo aunque al otro le quede más. */
const ENOUGH_QUOTA = 30
/** Cuánto menos puede encajar el otro según su ficha: una coincidencia a medias. */
const FIT_GAP = 1

/** Lo que ha trabajado un agente hace poco en este chat y sus hilos. */
export interface Work {
  tasks: number
  ms: number
}
export type ChatLoad = Map<AgentId, Work>

export interface LoadPeer {
  id: AgentId
  /** Cuota libre, en %. */
  pct: number
  /** Cuánto encaja con el encargo según su ficha. */
  fit: number
  stats: QualityStats | undefined
  /** Está con otra tarea. */
  busy?: boolean
  /** Modelo local o abierto: siempre es el lento del equipo. */
  slow?: boolean
}

/** Suma lo trabajado por agente. `ownerOf` lleva lo de un becario a su jefe. */
export function loadOf(tasks: Task[], ownerOf: (t: Task) => AgentId, now = Date.now()): ChatLoad {
  const out: ChatLoad = new Map()
  for (const t of tasks) {
    if (t.status === 'cancelled' || t.createdAt < now - LOAD_WINDOW_MS) continue
    const id = ownerOf(t)
    const was = out.get(id) ?? { tasks: 0, ms: 0 }
    const end = t.finishedAt ?? (t.status === 'running' ? now : t.startedAt)
    out.set(id, { tasks: was.tasks + 1, ms: was.ms + (t.startedAt && end ? Math.max(0, end - t.startedAt) : 0) })
  }
  return out
}

export const minutesOf = (load: ChatLoad, id: AgentId): number => Math.round((load.get(id)?.ms ?? 0) / 60_000)

/** ¿Lleva ya más de media hora de trabajo? */
export const longShift = (id: AgentId, load: ChatLoad): boolean => (load.get(id)?.ms ?? 0) > SHIFT_MS

/** Se sabe que el otro hace peor este tipo de tarea. */
function knownWorse(from: QualityStats | undefined, to: QualityStats | undefined): boolean {
  if (!to) return false
  if ((to.failedPct ?? 0) > (from?.failedPct ?? 0) + PEER_QUALITY_GAP) return true
  return from?.firstPassPct != null && to.firstPassPct != null && to.firstPassPct < from.firstPassPct - PEER_QUALITY_GAP
}

const knownSlower = (from: QualityStats | undefined, to: QualityStats | undefined): boolean =>
  from?.medianMs != null && to?.medianMs != null && to.medianMs > from.medianMs * PEER_SLOWER

/** Puede quedarse la tarea: está libre, le va, tiene cuota y no se sabe que la haga peor. */
const suits = (from: LoadPeer, p: LoadPeer): boolean =>
  !p.busy && p.fit > 0 && p.fit >= from.fit - FIT_GAP && (p.pct >= from.pct || p.pct >= ENOUGH_QUOTA) && !knownWorse(from.stats, p.stats)

/** A quién pasar una tarea nueva si `from` lleva más de media hora o está ocupado. null si nadie libre la hace igual de bien. */
export function restedChoice(from: LoadPeer, peers: LoadPeer[], load: ChatLoad): AgentId | null {
  const mine = load.get(from.id)?.ms ?? 0
  if (!from.busy && !longShift(from.id, load)) return null
  const good = peers.filter((p) => suits(from, p) && !p.slow && !knownSlower(from.stats, p.stats) && (from.busy ? !longShift(p.id, load) : (load.get(p.id)?.ms ?? 0) < mine))
  good.sort((a, b) => b.fit - a.fit || (load.get(a.id)?.ms ?? 0) - (load.get(b.id)?.ms ?? 0) || b.pct - a.pct)
  return good[0]?.id ?? null
}

/**
 * Una tarea que otras esperan, en manos de un agente lento: a uno más rápido que la haga igual de bien. Es lento un modelo
 * local, o quien en este tipo de tarea tarda claramente más que el otro según lo medido.
 */
export function fastForBlocker(from: LoadPeer, peers: LoadPeer[]): AgentId | null {
  const faster = peers.filter((p) => !p.slow && suits(from, p) && (from.slow || knownSlower(p.stats, from.stats)))
  const time = (p: LoadPeer): number => p.stats?.medianMs ?? Infinity
  faster.sort((a, b) => (time(a) === time(b) ? 0 : time(a) - time(b)) || b.fit - a.fit || b.pct - a.pct)
  return faster[0]?.id ?? null
}

/** Reglas de reparto para quien coordina. */
export const SHARE_RULES = [
  '- A CADA UNO LO SUYO, ENTRE VARIOS: cuando el plan lleve varias tareas, repártelas desde el principio entre agentes distintos, cada tarea al que más le corresponde según su ficha, para usar la cuota de todos y no solo la de uno. Quien lleve más de media hora de trabajo («Reparto reciente») o esté ocupado no recibe lo nuevo si otro libre también vale; continuar lo suyo sí es para él.',
  '- LO QUE FRENA A LAS DEMÁS, A UNO RÁPIDO: una tarea de la que dependen otras las tiene a todas esperando. Dásela a un agente rápido (mira los tiempos de su ficha) y libre que la haga bien, nunca al más lento ni a un modelo local, y hazla pequeña: solo lo que las demás necesitan para empezar.'
]

/** Para quien coordina: cómo va el reparto y qué hacer con ello. Vacío si aún no hay nada que contar. */
export function loadLines(load: ChatLoad, nameOf: (id: AgentId) => string): string[] {
  const list = [...load.entries()].sort((a, b) => b[1].ms - a[1].ms || b[1].tasks - a[1].tasks)
  if (list.reduce((n, [, w]) => n + w.tasks, 0) < 2) return []
  const long = list.filter(([id]) => longShift(id, load)).map(([id]) => nameOf(id))
  return [
    '',
    '## Reparto reciente (este chat y sus hilos)',
    `${list.map(([id, w]) => `${nameOf(id)}: ${w.tasks} ${w.tasks === 1 ? 'tarea' : 'tareas'}, ${minutesOf(load, id)} min`).join(' · ')}.`,
    ...(long.length ? [`Más de media hora de trabajo: ${long.join(', ')}. Lo nuevo que no sea continuar algo suyo, a otro agente libre que encaje. Si solo uno sirve, di en una frase por qué.`] : []),
    'Si el usuario pregunta por qué va todo al mismo agente, contesta con estos números y el motivo real (continuaba su propio trabajo, los demás estaban ocupados o sin cuota); no digas que no lo sabes ni le pidas que reparta él.'
  ]
}
