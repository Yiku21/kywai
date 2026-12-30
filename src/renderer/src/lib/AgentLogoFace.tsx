import type { AgentConfig } from '@shared/types'
import { agentLogoOf } from './agentLogo'
import { RobotAvatar } from './RobotAvatar'

/**
 * La cara de un agente en el asistente de configuración: su logo oficial sobre una placa blanca
 * (como «Añadir un agente»). Un agente a medida sin logo sigue con su personaje.
 */
export function AgentLogoFace({ agent, size }: { agent: AgentConfig; size: number }) {
  // Un especialista (Sofi Redes, Vale Textos…) no es su motor: lleva su propio peluche, no el logo de kywai o de Claude.
  const logo = agent.specialty ? null : agentLogoOf(agent)
  if (!logo) return <RobotAvatar agent={agent} size={size} />
  const img = Math.round(size * 0.62)
  return (
    <span
      aria-hidden="true"
      style={{
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: '#fff',
        border: '1px solid rgba(0, 0, 0, 0.08)',
        boxShadow: '0 3px 10px rgba(0, 0, 0, 0.18)',
        colorScheme: 'light'
      }}
    >
      <img src={logo} alt="" width={img} height={img} style={{ width: img, height: img, objectFit: 'contain' }} />
    </span>
  )
}
