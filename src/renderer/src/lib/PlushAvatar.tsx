// El peluche de un agente en el chat, las fichas, las listas y el espacio 2D (aspecto «Peluche», lib/plush.ts). Son
// dos capas del mismo dibujo (el adorno de arriba se balancea aparte) y los ojos en SVG encima: miran al puntero cuando
// está cerca, parpadean, cambian de cara con lo que hace el agente y, donde se puede tocar, reaccionan (contento; a los
// tres toques, corazones). Todo es CSS y un único escuchador del puntero para toda la ventana: no gasta en reposo.
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { AgentConfig } from '@shared/types'
import type { FigureTexture } from '@shared/agentFigure'
import { figureTextureBoxFilter } from './figureTexture'
import { createLookBoxCache } from './plushLook'
import { t } from '@/lib/i18n'
import { PLUSH, PLUSH_BLUSH, plushEyeColor, plushEyes, plushFor, plushImage, plushMood, type PlushPick } from './plush'
import s from './PlushAvatar.module.css'
import { useAgentSkin } from '@/scene/agentSkin'
import { ObjectAvatar } from './ObjectAvatar'

// —— Puntero: un solo escuchador para todas las caras; cada una mira solo si el puntero está cerca ——
let watchers = 0
let px = -1e5
let py = -1e5
let raf = 0
const boxes = createLookBoxCache(() => [...document.querySelectorAll<HTMLElement>('[data-plush-look]')])
function applyLook(): void {
  raf = 0
  // Las posiciones salen de la caché (lib/plushLook.ts): leerlas en cada fotograma obligaba al navegador a recalcular
  // todo el layout hasta 240 veces por segundo y dejaba la interfaz a tirones. Y solo se escribe lo que cambia.
  for (const { el, left, top, width, height } of boxes.get()) {
    if (!el.isConnected) continue
    const dx = px - (left + width / 2)
    const dy = py - (top + height * 0.6)
    const fall = Math.max(0, 1 - Math.hypot(dx, dy) / Math.max(160, width * 4))
    const lx = Math.max(-1, Math.min(1, (dx / (width * 0.8)) * fall)).toFixed(3)
    const ly = Math.max(-1, Math.min(1, (dy / (height * 0.8)) * fall)).toFixed(3)
    const key = `${lx} ${ly}`
    if (lastLook.get(el) === key) continue
    lastLook.set(el, key)
    el.style.setProperty('--plush-lx', lx)
    el.style.setProperty('--plush-ly', ly)
  }
}
const lastLook = new WeakMap<HTMLElement, string>()
const onMove = (e: PointerEvent): void => {
  px = e.clientX
  py = e.clientY
  if (!raf) raf = requestAnimationFrame(applyLook)
}
const onShift = (): void => boxes.invalidate()
const onOut = (e: PointerEvent): void => {
  if (e.relatedTarget) return
  px = py = -1e5
  if (!raf) raf = requestAnimationFrame(applyLook)
}
function watchPointer(): () => void {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {}
  if (watchers++ === 0) {
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerout', onOut)
    window.addEventListener('scroll', onShift, { passive: true, capture: true })
    window.addEventListener('resize', onShift, { passive: true })
  }
  return () => {
    if (--watchers) return
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerout', onOut)
    window.removeEventListener('scroll', onShift, { capture: true })
    window.removeEventListener('resize', onShift)
  }
}

type Who = Pick<AgentConfig, 'name'> & Partial<Pick<AgentConfig, 'id' | 'color' | 'avatar' | 'provider' | 'isSubagent' | 'figure' | 'specialty'>>

interface Props {
  /** El agente (su peluche sale de plushFor) o, con `pick`, uno concreto (la cotorra coordinadora es «cotorra»). */
  agent?: Who
  pick?: PlushPick
  /** Pose: reposo, trabaja, piensa, te-necesita, celebra, error, cansado, duerme… */
  pose?: string
  size?: number | string
  dim?: boolean
  className?: string
  /** Se puede tocar (fichas y espacio 2D): contento, y a los tres toques seguidos, corazones. */
  pokeable?: boolean
  /** Quieto: sin respirar ni balancearse (listas largas). Los ojos siguen parpadeando y mirando. */
  calm?: boolean
  /** Sin los detalles de alrededor («…», «!», «zzz»): el espacio 2D ya pone los suyos. */
  noFx?: boolean
  /** Acabado encima del peluche (galaxia, neón…). Sin indicar, el que el agente tenga elegido en su ficha. */
  finish?: FigureTexture
}

const BIG = 44

/**
 * Con el aspecto «Objetos» (Ajustes → General), el mismo sitio enseña el objeto del agente (lib/ObjectAvatar.tsx) en
 * lugar del peluche: así el chat, las fichas, las listas y el 2D cambian todos a la vez.
 */
export function PlushAvatar(props: Props) {
  const skin = useAgentSkin((st) => st.skin)
  if (skin === 'objetos') {
    const { agent, pick, pose, size, dim, className, pokeable, calm } = props
    return <ObjectAvatar agent={agent} pick={pick} pose={pose} size={size} dim={dim} className={className} pokeable={pokeable} calm={calm} />
  }
  return <PlushFelt {...props} />
}

/** El peluche, sea cual sea el aspecto elegido (la vista previa de Ajustes). */
export function PlushFelt({ agent, pick, pose, size = 32, dim, className, pokeable, calm, noFx, finish }: Props) {
  const id = useId().replace(/:/g, '')
  const p = pick ?? plushFor(agent ?? { name: '?' })
  const geo = PLUSH[p.key] ?? PLUSH.base1
  const [poke, setPoke] = useState<'' | 'contento' | 'carino'>('')
  const pokes = useRef<number[]>([])
  const timer = useRef(0)
  useEffect(() => {
    const stop = watchPointer()
    return () => {
      stop()
      window.clearTimeout(timer.current)
    }
  }, [])
  const mood = plushMood(poke || pose)
  const box = typeof size === 'number' ? size : 120
  const big = box >= BIG
  const src = plushImage(p.key, box * (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1))
  const eye = plushEyeColor(p.key)
  const [x0, y0, x1, y1] = geo.v
  // El acabado va en el pelo del peluche; el visor se queda como está (encima, sin acabado) para que se vea la cara.
  const filter = figureTextureBoxFilter(finish ?? (pick ? undefined : agent?.figure?.texture), agent?.color ?? '#5b7fe5', box)
  const onPoke = (): void => {
    const now = performance.now()
    pokes.current = pokes.current.filter((v) => now - v < 1800).concat(now)
    const love = pokes.current.length >= 3
    if (love) pokes.current = []
    setPoke(love ? 'carino' : 'contento')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPoke(''), love ? 1800 : 1100)
  }
  const layer = (clip: string, extra?: string): CSSProperties => ({
    backgroundImage: src ? `url("${src}")` : undefined,
    clipPath: clip,
    ...(p.tint && src ? { ['--plush-tint' as string]: p.tint, ['--plush-img' as string]: `url("${src}")` } : {}),
    ...(extra ? { transformOrigin: extra } : {})
  })
  const eyes = (lx: number, ly: number, open: number) =>
    plushEyes(geo, mood.face, lx, ly, open).map((e, i) =>
      e.fill ? <path key={i} d={e.d} fill={e.color ?? eye} /> : <path key={i} d={e.d} fill="none" stroke={e.color ?? eye} strokeWidth={e.w} strokeLinecap="round" strokeLinejoin="round" />
    )
  return (
    <span
      className={[s.plush, s[mood.move], calm && s.calm, dim && s.dim, pokeable && s.pokeable, className].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      data-plush-look={mood.still ? undefined : ''}
      role="img"
      aria-label={t('Robot {name}', { name: agent?.name ?? 'kywai' })}
      onClick={pokeable ? onPoke : undefined}
    >
      <span className={s.body}>
        <span className={s.art} style={filter ? { filter } : undefined}>
          <span className={[s.layer, s.top, p.tint && s.tinted].filter(Boolean).join(' ')} style={layer(`inset(0 0 ${(100 - geo.top - 3).toFixed(1)}% 0)`, `50% ${geo.top + 2}%`)} />
          <span className={[s.layer, p.tint && s.tinted].filter(Boolean).join(' ')} style={layer(`inset(${geo.top}% 0 0 0)`)} />
        </span>
        {filter && (
          <span
            className={[s.layer, p.tint && s.tinted].filter(Boolean).join(' ')}
            style={layer(`inset(${y0}% ${(100 - x1).toFixed(1)}% ${(100 - y1).toFixed(1)}% ${x0}% round ${((y1 - y0) * 0.32).toFixed(1)}%)`)}
          />
        )}
        <svg className={s.face} viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <clipPath id={`v${id}`}>
              <rect x={x0 + 1.5} y={y0 + 1.5} width={x1 - x0 - 3} height={y1 - y0 - 3} rx={(y1 - y0) * 0.32} />
            </clipPath>
            {big && (
              // Los ojos al pensar son horizontales. Su caja tiene altura cero y anularía el filtro.
              <filter id={`g${id}`} filterUnits="userSpaceOnUse" x={x0} y={y0} width={x1 - x0} height={y1 - y0}>
                <feGaussianBlur stdDeviation="1.2" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            )}
          </defs>
          <g clipPath={`url(#v${id})`}>
            {(['l', 'r'] as const).map((side) => (
              <ellipse
                key={side}
                className={s.blush}
                cx={(x0 + x1) / 2 + (side === 'l' ? -1 : 1) * (x1 - x0) * 0.33}
                cy={y1 - (y1 - y0) * 0.22}
                rx={(x1 - x0) * 0.08}
                ry={(y1 - y0) * 0.08}
                fill={PLUSH_BLUSH}
                opacity={mood.face === 'heart' || mood.face === 'happy' ? 0.6 : 0.28}
              />
            ))}
            <g className={s.gaze} filter={big ? `url(#g${id})` : undefined}>
              <g className={mood.face === 'open' || mood.face === 'wide' ? s.blink : undefined}>{eyes(0, 0, 1)}</g>
            </g>
          </g>
        </svg>
      </span>
      {big && !noFx && mood.fx && <Fx kind={mood.fx} em={box * 0.22} />}
    </span>
  )
}

function Fx({ kind, em }: { kind: NonNullable<ReturnType<typeof plushMood>['fx']>; em: number }) {
  return <span style={{ position: 'absolute', inset: 0, fontSize: em, pointerEvents: 'none' }}>{fxBody(kind)}</span>
}

function fxBody(kind: NonNullable<ReturnType<typeof plushMood>['fx']>) {
  switch (kind) {
    case 'think':
      return (
        <span className={s.fxThink} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )
    case 'bang':
      return (
        <span className={s.fxBang} aria-hidden="true">
          !
        </span>
      )
    case 'zzz':
      return (
        <span className={s.fxZzz} aria-hidden="true">
          <i>z</i>
          <i>z</i>
          <i>z</i>
        </span>
      )
    case 'hearts':
      return (
        <span className={s.fxHearts} aria-hidden="true">
          <i>♥</i>
          <i>♥</i>
          <i>♥</i>
        </span>
      )
    default:
      return (
        <span className={s.fxBurst} aria-hidden="true">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <i key={a} style={{ ['--a' as string]: `${a}deg` }} />
          ))}
        </span>
      )
  }
}
