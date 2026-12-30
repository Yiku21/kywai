// Dirección de las imágenes y del modelo 3D de «Crea tu agente» (shared/agentLook.ts): en la app de escritorio del
// servidor por cowork://look/…, en un cliente o el navegador por /api/agent-look/….
import type { AgentConfig } from '@shared/types'
import { availableState, LOOK_MODEL_FILE, lookFile, type LookState } from '@shared/agentLook'
import { isWeb } from './api'

type WithLook = Partial<Pick<AgentConfig, 'id' | 'look'>>

function url(agentId: string, file: string, version: number): string {
  const base = isWeb ? '/api/agent-look' : 'cowork://look'
  return `${base}/${encodeURIComponent(agentId)}/${file}?v=${version}`
}

/** La imagen del agente con esa expresión (o la más parecida que tenga), o null si no tiene aspecto propio. */
// Desde la 1.26.4 el peluche es el aspecto de todos y no se personaliza (24 nov 2026): los aspectos hechos con
// «Crea tu agente» se quedan guardados, pero ya no se enseñan en ningún sitio.
const LOOKS_SHOWN = false

export function lookImage(agent: WithLook, state: LookState = 'reposo'): string | null {
  if (!LOOKS_SHOWN || !agent.id || !agent.look?.states?.length) return null
  return url(agent.id, lookFile(availableState(agent.look, state)), agent.look.version)
}

/** El modelo 3D del aspecto, o null si no lo tiene. */
export function lookModel(agent: WithLook): string | null {
  if (!LOOKS_SHOWN || !agent.id || !agent.look?.model3d) return null
  return url(agent.id, LOOK_MODEL_FILE, agent.look.version)
}
