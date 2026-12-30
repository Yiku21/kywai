// El objeto de un agente (aspecto «Objetos», lib/objetos.ts) en el chat, las fichas, las listas y el espacio 2D. Lo
// dibuja open-bot-avatar en un lienzo: mira al puntero, parpadea y pone la cara de lo que hace el agente. En listas
// (`calm`) es un dibujo quieto, que no gasta nada.
import { useEffect, useRef, useState } from 'react'
import { mountAvatar, type AvatarMaterial, type MountedAvatar } from 'open-bot-avatar/dom'
import { fluffy } from 'open-bot-avatar/materials/fluffy'
import { glass } from 'open-bot-avatar/materials/glass'
import type { AgentConfig } from '@shared/types'
import { t } from '@/lib/i18n'
import { OBJETOS, COORDINATOR_COLOR, objetoColor, objetoEyeColor, objetoFor, objetoState, useObjetoAcabado, type ObjetoAcabado } from './objetos'

type Who = Pick<AgentConfig, 'name'> & Partial<Pick<AgentConfig, 'id' | 'color' | 'avatar' | 'provider' | 'isSubagent' | 'specialty' | 'figure'>>

const MATERIAL: Record<ObjetoAcabado, AvatarMaterial> = { liso: 'flat', afelpado: fluffy, cristal: glass }

interface Props {
  agent?: Who
  /** Peluche concreto (la cotorra coordinadora es «cotorra»): elige el objeto de ese peluche. */
  pick?: { key: string; tint?: string }
  pose?: string
  size?: number | string
  dim?: boolean
  className?: string
  /** Quieto: un solo dibujo, sin moverse (listas largas). */
  calm?: boolean
  /** Se puede tocar: se pone contento un momento. */
  pokeable?: boolean
  /** Acabado a enseñar en lugar del elegido (vista previa de Ajustes). */
  acabado?: ObjetoAcabado
  /** Objeto a enseñar en lugar del suyo (vista previa de «Aspecto de …»). */
  objeto?: string
  /** Color a enseñar en lugar del suyo (vista previa). */
  color?: string
}

export function ObjectAvatar({ agent, pick, pose, size = 32, dim, className, calm, pokeable, acabado, objeto, color: colorIn }: Props) {
  const host = useRef<HTMLSpanElement>(null)
  const avatar = useRef<MountedAvatar | null>(null)
  const chosen = useObjetoAcabado((st) => st.acabado)
  const [poke, setPoke] = useState(false)
  const who = agent ?? { name: 'kywai' }
  const definition = (objeto && OBJETOS[objeto]) || objetoFor(who, pick?.key)
  const color = colorIn || (pick?.key === 'cotorra' ? COORDINATOR_COLOR : pick?.tint || objetoColor(who))
  const { state, mood } = objetoState(poke ? 'contento' : pose)
  const options = {
    definition,
    color,
    eyeColor: objetoEyeColor(color),
    state,
    mood,
    material: MATERIAL[acabado ?? (pick ? undefined : who.figure?.objetoAcabado) ?? chosen],
    followPointer: !calm,
    still: !!calm,
    label: ''
  }
  useEffect(() => {
    if (!host.current) return
    avatar.current = mountAvatar(host.current, options)
    return () => {
      avatar.current?.destroy()
      avatar.current = null
    }
    // Se monta una vez; los cambios van por update (abajo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    avatar.current?.update(options)
  })
  useEffect(() => {
    if (!poke) return
    const id = window.setTimeout(() => setPoke(false), 1100)
    return () => window.clearTimeout(id)
  }, [poke])
  const px = typeof size === 'number' ? `${size}px` : size
  return (
    <span
      ref={host}
      className={className}
      role="img"
      aria-label={t('Robot {name}', { name: who.name })}
      data-objeto={definition.id}
      onClick={pokeable ? () => setPoke(true) : undefined}
      style={{
        display: 'inline-block',
        flex: 'none',
        width: px,
        height: px,
        aspectRatio: '1',
        opacity: dim ? 0.45 : 1,
        filter: dim ? 'grayscale(0.7)' : undefined,
        cursor: pokeable ? 'pointer' : undefined
      }}
    />
  )
}
