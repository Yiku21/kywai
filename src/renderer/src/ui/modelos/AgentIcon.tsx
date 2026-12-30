import type { AgentConfig } from '@shared/types'
import { providerOfAgent } from '@shared/keyProviders'
import { agentLogo, agentLogoOf } from '@/lib/agentLogo'
import { RobotAvatar } from '@/lib/RobotAvatar'
import s from './Modelos.module.css'

/** `program`: la marca del programa, aunque trabaje con la clave de un proveedor. */
export function AgentIcon({ agent, size = 28, program = false }: { agent: AgentConfig; size?: number; program?: boolean }) {
  // Con clave de un proveedor (Groq, OpenRouter…) manda su marca, no la del programa que lo mueve.
  const p = program ? undefined : providerOfAgent(agent)
  const logo = p && p.id !== 'custom' ? (p.logo ? agentLogo(p.logo) : undefined) : agentLogoOf(agent)
  return (
    <span className={s.logo} aria-hidden="true" style={{ width: size + 8, height: size + 8 }}>
      {logo ? <img src={logo} alt="" width={size - 4} height={size - 4} /> : p && p.id !== 'custom' ? p.name[0] : <RobotAvatar agent={agent} size={size} />}
    </span>
  )
}
