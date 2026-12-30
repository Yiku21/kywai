import { RobotAvatar } from '@/lib/RobotAvatar'
import { useAgentSkin } from '@/scene/agentSkin'
import { PlushAvatar } from '@/lib/PlushAvatar'
import { isHermesRobot } from '@/lib/plush'
import type { AgentLook, RobotAgent } from './agents'
import { agentVars, cx } from './util'
import s from './AgentBits.module.css'

/** La cotorra de kywai en reposo, con el aspecto elegido. Hermes conserva su robot al coordinar con el aspecto Peluche. */
export function CoordinatorBird({ size = 32, dim, agent }: { size?: number; dim?: boolean; agent?: RobotAgent }) {
  const skin = useAgentSkin((st) => st.skin)
  if (skin === 'peluche' && agent && isHermesRobot(agent)) return <RobotAvatar agent={agent} size={size} dim={dim} />
  return (
    <span data-coordinator="" style={{ display: 'inline-flex', flex: 'none', width: size, height: size }}>
      <PlushAvatar pick={{ key: 'cotorra' }} agent={{ name: 'kywai' }} size={size} dim={dim} calm={size < 40} />
    </span>
  )
}

/**
 * Robot del agente (decorativo: el nombre siempre aparece al lado). El coordinador lleva la cotorra de kywai, y también
 * un agente que trabaja en una orden de kywai (`kywai`: «/arreglar», «/seguridad»…).
 */
export function AgentAvatar({ look, size = 32, dim, className, kywai }: { look: AgentLook; size?: number; dim?: boolean; className?: string; kywai?: boolean }) {
  // Trabajan juntos (orden de kywai): la cotorra y, pegado abajo a la derecha, el robot del agente (sin fondo). Solo, un avatar.
  const together = kywai && !look.coordinator
  const mini = Math.round(size * 0.7)
  return (
    <span className={cx(s.avatar, together && s.together, className)} aria-hidden="true" style={{ width: size, height: size }}>
      {look.coordinator || kywai ? <CoordinatorBird agent={look.coordinator ? look.robot : undefined} size={size} dim={dim} /> : <RobotAvatar agent={look.robot} size={size} dim={dim} />}
      {together && (
        <span className={s.partner} data-partner="" style={{ width: mini, height: mini }}>
          <RobotAvatar agent={look.robot} size={mini} dim={dim} />
        </span>
      )}
    </span>
  )
}

/** Píldora tintada con el robot (o un punto) y el nombre del agente. */
export function AgentPill({
  look,
  size = 'md',
  robot = true,
  className
}: {
  look: AgentLook
  size?: 'sm' | 'md'
  robot?: boolean
  className?: string
}) {
  return (
    <span className={cx(s.pill, size === 'sm' && s.sm, className)} style={agentVars(look.color)}>
      {robot ? (
        <span className={s.pillRobot} aria-hidden="true">
          {look.coordinator ? <CoordinatorBird agent={look.robot} size={size === 'sm' ? 16 : 18} /> : <RobotAvatar agent={look.robot} size={size === 'sm' ? 16 : 18} />}
        </span>
      ) : (
        <span className={s.dot} aria-hidden="true" />
      )}
      <span className={s.pillName}>{look.name}</span>
    </span>
  )
}
