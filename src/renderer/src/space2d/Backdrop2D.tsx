// Decorados 2D dibujados con código (SVG), uno para la Ciudad digital y otro para la Oficina. Se usan mientras el tema no tenga su ilustración
// en assets/espacio2d/<carpeta>/fondo.webp. Lienzo de 1200×680: el horizonte va hacia el 60 % y la mitad de abajo
// queda libre para los agentes.
import { memo, type ReactNode } from 'react'
import type { Look } from './scenes'

const W = 1200
const H = 680

/** Números «al azar» que salen siempre iguales (el decorado no cambia al volver a pintarlo). */
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function stars(r: () => number, n: number, h: number, color: string): ReactNode[] {
  return Array.from({ length: n }, (_, i) => (
    <circle key={`s${i}`} cx={r() * W} cy={r() * h} r={[0.8, 1.2, 1.8][Math.floor(r() * 3)]} fill={color} opacity={0.35 + r() * 0.65} />
  ))
}

function skyline(r: () => number, base: number, fill: string, win: string, min: number, max: number, key: string): ReactNode[] {
  const out: ReactNode[] = []
  let x = -20
  for (let i = 0; x < W + 20; i++) {
    const w = 50 + r() * 70
    const h = min + r() * (max - min)
    out.push(<rect key={`${key}b${i}`} x={x} y={base - h} width={w - 6} height={h} fill={fill} />)
    for (let wy = base - h + 14; wy < base - 10; wy += 18)
      for (let wx = x + 8; wx < x + w - 16; wx += 14)
        if (r() < 0.32) out.push(<rect key={`${key}w${out.length}`} x={wx} y={wy} width={6} height={8} fill={win} opacity={0.35 + r() * 0.6} />)
    x += w
  }
  return out
}

function Sky({ look, id }: { look: Look; id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={look.sky[0]} />
        <stop offset="1" stopColor={look.sky[1]} />
      </linearGradient>
      <linearGradient id={`${id}ground`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={look.ground[1]} />
        <stop offset="1" stopColor={look.ground[0]} />
      </linearGradient>
      <radialGradient id={`${id}glow`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor={look.accent} stopOpacity="0.55" />
        <stop offset="1" stopColor={look.accent} stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

function Ciudad({ look, id }: Props) {
  const r = rng(21)
  return (
    <>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {stars(r, 50, 220, look.accent2)}
      <path d="M260 420 A340 300 0 0 1 940 420" fill="none" stroke={look.accent} strokeOpacity={0.35} strokeWidth={2} />
      <path d="M360 420 A240 240 0 0 1 840 420 M600 120 V420 M300 330 H900" fill="none" stroke={look.accent} strokeOpacity={0.18} strokeWidth={1.5} />
      {skyline(r, 430, look.sky[0], look.accent, 120, 260, 'f')}
      {skyline(r, 440, look.ground[1], look.accent2, 60, 160, 'n')}
      <rect x={0} y={440} width={W} height={H - 440} fill={`url(#${id}ground)`} />
      {Array.from({ length: 13 }, (_, i) => (
        <path key={`gx${i}`} d={`M${600 + (i - 6) * 70} 440 L${600 + (i - 6) * 260} 680`} stroke={look.accent} strokeOpacity={0.18} />
      ))}
      {[470, 520, 590, 680].map((y) => (
        <path key={`gy${y}`} d={`M0 ${y} H1200`} stroke={look.accent} strokeOpacity={0.14} />
      ))}
    </>
  )
}

function Oficina({ look, id }: Props) {
  const r = rng(30)
  const dark = look.sky[0].startsWith('#0')
  return (
    <>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {skyline(r, 400, dark ? '#141c34' : '#c3d6e6', dark ? '#ffcf6b' : '#ffffff', 80, 230, 'o')}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={`mar${i}`} x={i * 200 - 6} y={0} width={12} height={420} fill={dark ? '#262e44' : '#e9edf2'} />
      ))}
      <rect x={0} y={404} width={W} height={16} fill={dark ? '#262e44' : '#e9edf2'} />
      <rect x={0} y={420} width={W} height={H - 420} fill={`url(#${id}ground)`} />
      {[60, 1140].map((x) => (
        <g key={`planta${x}`} transform={`translate(${x},520)`}>
          <rect x={-22} y={0} width={44} height={50} rx={6} fill={dark ? '#3a4256' : '#ffffff'} />
          <ellipse cx={0} cy={-30} rx={40} ry={50} fill="#2f8f68" />
        </g>
      ))}
    </>
  )
}

interface Props {
  look: Look
  id: string
}

const BY_FAMILY: Record<Look['family'], (p: Props) => ReactNode> = {
  ciudad: Ciudad,
  oficina: Oficina
}

/** El decorado dibujado del tema (cubre el panel, recortando los lados si es estrecho). */
export const Backdrop2D = memo(function Backdrop2D({ look, night, className }: { look: Look; night: boolean; className?: string }) {
  const Draw = BY_FAMILY[look.family]
  const id = `bd-${look.family}-${night ? 'n' : 'd'}-`
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <Sky look={look} id={id} />
      <Draw look={look} id={id} />
    </svg>
  )
})
