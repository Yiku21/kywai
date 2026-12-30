import { useCallback } from 'react'
import type { AgentActivity, AgentConfig, AgentId, ProviderKind } from '@shared/types'
import { SUBAGENT_COLOR } from '@shared/defaults'
import { useCowork, useData } from '@/store/cowork'
import { t } from '@/lib/i18n'

/** Datos mínimos que necesita <RobotAvatar>. */
export type RobotAgent = Pick<AgentConfig, 'avatar' | 'provider' | 'isSubagent' | 'color' | 'name'> & Partial<Pick<AgentConfig, 'id' | 'look'>>

/** Cómo se presenta un agente (o un autor que ya no existe). */
export interface AgentLook {
  id: string
  name: string
  color: string
  initial: string
  /** Está en el slice visible (se puede seleccionar en el espacio). */
  present: boolean
  config?: AgentConfig
  /** Para <RobotAvatar agent={look.robot} />. */
  robot: RobotAgent
  /** Es el coordinador: se presenta como «kywai / <agente>» y con la cotorra de kywai en vez de su avatar. */
  coordinator?: boolean
}

/** Nombre del coordinador en todas partes (chat, ficha, 3D, 2D, listas): «kywai / Hermes». */
export function coordinatorName(name: string): string {
  return `kywai / ${name}`
}

/** El agente que coordina ahora (el primero del orden de planificación), o undefined. */
export function useCoordinatorId(): string | undefined {
  return useCowork((s) => s.config.plannerOrder?.[0])
}

export const ACTIVITY_LABEL: Record<AgentActivity, string> = {
  idle: t('Disponible'),
  thinking: t('Pensando'),
  working: t('Trabajando'),
  waiting: t('Esperando'),
  error: 'Error',
  offline: t('No disponible')
}

export const PROVIDER_LABEL: Record<ProviderKind, string> = {
  claude: 'Anthropic · Claude Code',
  codex: 'OpenAI · Codex CLI',
  gemini: 'Google · Gemini CLI',
  qwen: 'Qwen Code',
  ollama: t('Ollama · local'),
  lmstudio: 'LM Studio · local',
  colibri: 'Colibri · local',
  kywai: t('kywai · modelo propio'),
  hermes: 'Nous Research · Hermes Agent',
  muse: 'Meta · Muse Code',
  cli: t('Agente conectado · tu suscripción')
}

const FALLBACK_COLOR = '#38d6ff'

function initialOf(name: string): string {
  return (name.trim().charAt(0) || '?').toUpperCase()
}

function becario(id: string, name: string): AgentLook {
  return {
    id,
    name,
    color: SUBAGENT_COLOR,
    initial: initialOf(name),
    present: false,
    robot: { name, color: SUBAGENT_COLOR, provider: 'claude', isSubagent: true }
  }
}

export function lookupAgent(
  id: string | null | undefined,
  slice: Record<AgentId, AgentConfig>,
  configAgents: AgentConfig[],
  coordinatorId?: string
): AgentLook {
  if (!id) return becario('', 'Agente')
  const inSlice = slice[id]
  const cfg = inSlice ?? configAgents.find((a) => a.id === id)
  if (cfg) {
    const color = cfg.color || (cfg.isSubagent ? SUBAGENT_COLOR : FALLBACK_COLOR)
    const name = cfg.name || t('Agente')
    const coordinator = !!coordinatorId && coordinatorId === id && !cfg.isSubagent
    return {
      id,
      name: coordinator ? coordinatorName(name) : name,
      color,
      initial: initialOf(name),
      present: !!inSlice,
      config: cfg,
      robot: cfg.color && cfg.name ? cfg : { ...cfg, color, name },
      ...(coordinator ? { coordinator } : {})
    }
  }
  // Autor que ya no existe: los agentes configurados siempre están en config, así que es un
  // sub-agente ("becario") que ya se retiró.
  return becario(id, 'Becario')
}

/** Función estable de búsqueda de agentes sobre el slice visible + configuración. */
export function useAgentLookup(): (id: string | null | undefined) => AgentLook {
  const agents = useData((d) => d.agents)
  const configAgents = useCowork((s) => s.config.agents)
  const coordinatorId = useCoordinatorId()
  return useCallback((id: string | null | undefined) => lookupAgent(id, agents, configAgents, coordinatorId), [agents, configAgents, coordinatorId])
}

/** Extremo de una transferencia: agente, núcleo del proyecto o el usuario. */
export function endpointLook(id: string, lookup: (id: string) => AgentLook): AgentLook | { id: string; name: string; color: string; special: 'core' | 'user' } {
  if (id === 'core') return { id, name: t('Proyecto'), color: FALLBACK_COLOR, special: 'core' }
  if (id === 'user') return { id, name: t('Tú'), color: '#a3b0c6', special: 'user' }
  return lookup(id)
}

/** Etiqueta del modelo usado en una tarea. */
export function modelLabelFor(model: string | undefined, cfg: AgentConfig | undefined): string | undefined {
  if (!cfg) return model || undefined
  if (!model) return cfg.modelLabel || undefined
  if (model === cfg.model) return cfg.modelLabel || model
  if (model === cfg.lightModel) return cfg.lightModelLabel || model
  if (model === cfg.strongModel) return cfg.strongModelLabel || model
  return model
}
