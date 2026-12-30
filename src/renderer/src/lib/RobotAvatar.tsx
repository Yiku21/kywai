import type { AgentConfig } from '@shared/types'
import type { LookState } from '@shared/agentLook'
import { t } from '@/lib/i18n'
import { lookImage } from './agentLook'
import { PlushAvatar } from './PlushAvatar'

interface Props {
  agent: Pick<AgentConfig, 'avatar' | 'provider' | 'isSubagent' | 'color' | 'name'> & Partial<Pick<AgentConfig, 'id' | 'look' | 'figure'>>
  /** Expresión del aspecto propio, si lo tiene (sin indicar, la de reposo). */
  state?: LookState
  size?: number
  /** Atenúa el avatar (agente no disponible). */
  dim?: boolean
  className?: string
}

/** Avatar de cada agente (chat, paneles, leyendas): su aspecto propio de «Crea tu agente» o, si no tiene, su peluche. */
export function RobotAvatar({ agent, size = 32, dim, className, state }: Props) {
  const img = lookImage(agent, state)
  // En listas y fichas pequeñas se queda tranquilo (no gasta mientras no cambie nada).
  if (!img) return <PlushAvatar agent={agent} pose={state} size={size} dim={dim} className={className} calm={size < 40} />
  return (
    <img
      className={className}
      src={img}
      width={size}
      height={size}
      alt={t('Robot {name}', { name: agent.name })}
      draggable={false}
      style={{ objectFit: 'contain', flex: 'none', opacity: dim ? 0.45 : 1, filter: dim ? 'grayscale(0.7)' : undefined }}
    />
  )
}
