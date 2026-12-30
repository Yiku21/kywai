import { mascotLabel, type MascotMood } from '@/lib/mascot'
import { useAgentSkin } from '@/scene/agentSkin'
import { PlushAvatar } from '@/lib/PlushAvatar'
import { useCowork } from '@/store/cowork'
import { isHermesRobot } from '@/lib/plush'
import type { RobotAgent } from './agents'
import { cx } from './util'
import s from './MascotSticker.module.css'

/** Pose del peluche de la cotorra para cada emoción (lib/plush.ts, plushMood). */
const COTORRA_POSE: Record<MascotMood, string> = {
  saluda: 'contento',
  reposo: 'reposo',
  escucha: 'reposo',
  asoma: 'reposo',
  piensa: 'piensa',
  pulgar: 'contento',
  coordina: 'trabaja',
  revisa: 'trabaja',
  entrega: 'celebra',
  celebra: 'celebra',
  'te-necesita': 'te-necesita',
  duerme: 'duerme',
  'lo-siento': 'cansado'
}

/** Pegatina de la cotorra de kywai; al cambiar de estado salta un poco (salvo con efectos reducidos). */
export function MascotSticker({ mood, size = 48, className, agent }: { agent?: RobotAgent; mood: MascotMood; size?: number; className?: string }) {
  const reduced = useCowork((st) => st.reducedEffects)
  const skin = useAgentSkin((st) => st.skin)
  const label = mascotLabel(mood)
  // La misma expresión se anima sobre el robot de Hermes cuando él firma el mensaje.
  const hermes = skin === 'peluche' && agent && isHermesRobot(agent) ? agent : undefined
  return (
    <span key={`peluche-${mood}`} className={cx(s.sticker, s.figure, !reduced && s.pop, className)} style={{ width: size, height: size }} title={hermes ? `${hermes.name} · ${label}` : label} data-mood={mood} data-style="peluche">
      <PlushAvatar
        pick={hermes ? undefined : { key: 'cotorra' }}
        agent={hermes ?? { name: 'kywai' }}
        pose={COTORRA_POSE[mood]}
        size={size}
        calm={reduced}
      />
    </span>
  )
}
