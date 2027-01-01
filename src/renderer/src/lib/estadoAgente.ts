// Qué está haciendo un agente, en el lenguaje de los puntos (DotMatrix): cada estado tiene su movimiento, el mismo en toda
// la interfaz, y el color sigue siendo el del agente. El movimiento lo dice; el texto de al lado lo confirma.

import { classifyActivity, type AgentPresence } from '@shared/livePresence'
import { avisosPendientes } from '@shared/inbox'
import type { InboxItem } from '@shared/types'
import type { DotPattern } from './dotMatrix'

export type EstadoAgente =
  | 'escucha' // te oye
  | 'trabaja' // piensa, escribe o ejecuta
  | 'busca' // lee archivos o mira en la web
  | 'decide' // está parado hasta que decidas tú
  | 'turno' // espera a otro agente
  | 'habla'

export const PUNTOS: Record<EstadoAgente, DotPattern> = {
  escucha: 'wave',
  trabaja: 'spiral',
  busca: 'scan',
  decide: 'aviso',
  turno: 'breathe',
  habla: 'ring'
}

/** «Buscando…», «Leyendo x» en el idioma en que lo escriba el motor. */
const BUSCA_RE = /^(buscando|leyendo|searching|reading|procurando|lendo|recherche|lecture|正在搜索|搜索|正在读取|读取|खोज|पढ़)/i

/** Si lo último que contó es buscar: leer archivos, mirar en la web o buscar en el proyecto. */
export function estaBuscando(actividad: string | null | undefined, archivo?: string | null): boolean {
  const kind = classifyActivity(actividad, archivo)
  return kind === 'web' || kind === 'read' || (kind === 'other' && BUSCA_RE.test((actividad ?? '').trim()))
}

export function estadoDeTarea(tarea: { lastActivity?: string; lastFile?: string } | undefined, decide: boolean): EstadoAgente {
  return decide ? 'decide' : estaBuscando(tarea?.lastActivity, tarea?.lastFile) ? 'busca' : 'trabaja'
}

export function estadoDePresencia(p: AgentPresence, decide: boolean): EstadoAgente {
  if (decide) return 'decide'
  if (p.state === 'waiting') return 'turno'
  return p.kind === 'web' || p.kind === 'read' || (p.kind === 'other' && estaBuscando(p.action)) ? 'busca' : 'trabaja'
}

/** Las tareas con un aviso abierto que espera tu respuesta (un permiso, una pregunta, una clave…). */
export function tareasQueEsperan(inbox: readonly InboxItem[]): Set<string> {
  return new Set(avisosPendientes(inbox).map((i) => i.taskId).filter((id): id is string => !!id))
}
