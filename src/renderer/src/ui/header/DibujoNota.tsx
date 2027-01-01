import { useId, type CSSProperties, type ReactNode } from 'react'
import {
  Bot,
  Brain,
  CalendarDays,
  Cloud,
  Code,
  Coins,
  Cpu,
  Eye,
  FileText,
  Gauge,
  Globe,
  MessageCircle,
  Mic,
  Plug,
  Repeat,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Watch,
  type LucideIcon
} from 'lucide-react'
import type { DibujoDeNota, PatchNote } from '@shared/patchNotes'
import { plushImage } from '@/lib/plush'
import { cx } from '../common/util'
import { temaDe, type TemaNota } from './temaNota'
import d from './DibujoNota.module.css'

/**
 * El dibujo de cada novedad (31 dic 2026, el equipo eligió la maqueta «Índice y vista»): grafito con líneas del color de acento.
 * Una nota puede traer el suyo (`dibujo`, en src/shared/patchNotes.ts); las demás llevan una medalla con el icono de su
 * tema. Todo va en un lienzo de 640 × 360 centrado que se recorta por los lados, así que sirve igual de grande que de
 * miniatura: lo importante cabe en los 360 del centro. Es decoración: lo que cuenta la novedad está en su texto.
 */

const ICONOS: Record<TemaNota, LucideIcon> = {
  seguridad: ShieldCheck,
  voz: Mic,
  pocket: Watch,
  movil: Smartphone,
  calendario: CalendarDays,
  rutinas: Repeat,
  memoria: Brain,
  codigo: Code,
  web: Globe,
  archivos: FileText,
  nube: Cloud,
  rapidez: Gauge,
  coste: Coins,
  apps: Plug,
  ver: Eye,
  modelos: Cpu,
  equipo: Bot,
  chat: MessageCircle,
  otro: Sparkles
}

/** El icono del tema de una nota, para la lista de cambios pequeños. */
export function IconoNota({ nota, size = 18 }: { nota: PatchNote; size?: number }) {
  const Icono = ICONOS[temaDe(nota)]
  return <Icono size={size} strokeWidth={1.7} aria-hidden="true" />
}

interface Pincel {
  /** Trazo o relleno con el metal del acento. */
  metal: string
  /** Relleno de las placas de grafito. */
  placa: string
  id: string
}

const Linea = ({ x, y, w, h = 5, clara = false }: { x: number; y: number; w: number; h?: number; clara?: boolean }) => (
  <rect x={x} y={y} width={w} height={h} rx={h / 2} className={clara ? d.lineaClara : d.linea} />
)

const PUNTOS_LEJOS = [
  [250, 120],
  [215, 225],
  [300, 268],
  [392, 255],
  [348, 62],
  [268, 196]
]
const PUNTOS_CERCA = [
  [425, 112, 10],
  [382, 128, 6],
  [442, 152, 7]
]

function Radar({ metal, id }: Pincel) {
  return (
    <>
      <radialGradient id={`${id}-haz`} gradientUnits="userSpaceOnUse" cx="320" cy="180" r="185">
        <stop offset="0" className={d.haz} stopOpacity=".55" />
        <stop offset="1" className={d.haz} stopOpacity=".06" />
      </radialGradient>
      {[232, 185, 140, 95, 50].map((r) => (
        <circle key={r} cx="320" cy="180" r={r} className={d.grabado} />
      ))}
      <path d="M320 -5V365M135 180H505" className={d.grabado} />
      <path d="M320 180L412.5 19.8A185 185 0 0 1 498.7 132.1Z" fill={`url(#${id}-haz)`} />
      <path d="M320 180L498.7 132.1" stroke={metal} strokeWidth="3" strokeLinecap="round" />
      <circle cx="320" cy="180" r="185" fill="none" stroke={metal} strokeWidth="2" />
      {PUNTOS_LEJOS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" className={d.punto} />
      ))}
      {PUNTOS_CERCA.map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={r + 8} className={d.halo} />
          <circle cx={x} cy={y} r={r} fill={metal} />
        </g>
      ))}
      <circle cx="320" cy="180" r="9" className={d.hueco} stroke={metal} strokeWidth="3" />
    </>
  )
}

function Ramas({ metal, placa }: Pincel) {
  return (
    <>
      <path
        d="M320 82C320 108 212 96 212 124M212 214C212 242 320 232 320 258M320 82C320 108 428 96 428 124M428 214C428 242 320 232 320 258"
        fill="none"
        stroke={metal}
        strokeWidth="2"
      />
      <path d="M320 82V124M320 214V258" className={d.trazo} />
      <rect x="186" y="36" width="268" height="46" rx="23" fill={placa} className={d.canto} />
      <circle cx="213" cy="58" r="7" className={d.trazo} />
      <path d="M218 63l6 6" className={d.trazo} />
      <Linea x={238} y={56} w={150} h={6} clara />
      {[212, 320, 428].map((x) => (
        <g key={x}>
          <rect x={x - 46} y="124" width="92" height="90" rx="12" fill={placa} className={d.canto} />
          <Linea x={x - 32} y={142} w={40} clara />
          <Linea x={x - 32} y={156} w={64} />
          <Linea x={x - 32} y={168} w={54} />
          <circle cx={x + 28} cy="196" r="10" fill={metal} />
          <path d={`M${x + 24} 196l3 3 5-6`} className={d.sobreMetal} />
        </g>
      ))}
      <rect x="200" y="258" width="240" height="72" rx="14" fill={placa} stroke={metal} strokeWidth="2" />
      <Linea x={220} y={276} w={120} h={7} clara />
      <Linea x={220} y={294} w={200} />
      <Linea x={220} y={308} w={160} />
    </>
  )
}

function Documentos({ metal, placa }: Pincel) {
  const ancho = (k: number): number => [136, 124, 132, 96][k % 4]
  return (
    <>
      <g transform="rotate(-17 320 420)">
        <rect x="236" y="56" width="168" height="226" rx="10" fill={placa} className={d.canto} />
        <text x="254" y="84" className={d.letra}>
          Word
        </text>
        {Array.from({ length: 9 }, (_, k) => (
          <Linea key={k} x={254} y={104 + k * 16} w={ancho(k) - 4} />
        ))}
      </g>
      <g transform="rotate(17 320 420)">
        <rect x="236" y="56" width="168" height="226" rx="10" fill={placa} className={d.canto} />
        {Array.from({ length: 24 }, (_, k) => (
          <rect key={k} x={254 + (k % 4) * 34} y={102 + Math.floor(k / 4) * 24} width="30" height="20" rx="3" className={d.celda} />
        ))}
      </g>
      <rect x="232" y="44" width="176" height="248" rx="11" fill={placa} className={d.cantoClaro} />
      <text x="252" y="76" className={d.letra}>
        PDF
      </text>
      {Array.from({ length: 10 }, (_, k) =>
        k === 4 || k === 5 ? (
          <rect key={k} x="246" y={92 + k * 18} width={k === 4 ? 148 : 112} height="16" rx="4" fill={metal} />
        ) : (
          <Linea key={k} x={252} y={97 + k * 18} w={ancho(k)} />
        )
      )}
    </>
  )
}

const AGENTES: ReadonlyArray<readonly [string, number, number, boolean]> = [
  ['claude', 196, 92, true],
  ['codex', 444, 92, false],
  ['gemini', 196, 268, false],
  ['hermes', 444, 268, true]
]

function Equipo({ metal, placa }: Pincel) {
  return (
    <>
      {AGENTES.map(([k, x, y, activo]) => (
        <path key={k} d={`M320 180L${x} ${y}`} stroke={activo ? metal : undefined} strokeWidth={activo ? 3 : undefined} className={activo ? undefined : d.espera} />
      ))}
      {AGENTES.map(([k, x, y, activo]) => (
        <circle key={k} cx={x} cy={y} r="48" fill={placa} stroke={activo ? metal : undefined} strokeWidth={activo ? 3 : undefined} className={activo ? undefined : d.canto} />
      ))}
      <circle cx="320" cy="180" r="82" className={d.grabado} />
      <circle cx="320" cy="180" r="70" className={d.hueco} stroke={metal} strokeWidth="3" />
      {AGENTES.map(([k, x, y]) => (
        <image key={k} href={plushImage(k)} x={x - 31} y={y - 31} width="62" height="62" />
      ))}
      <image href={plushImage('kywai')} x="274" y="134" width="92" height="92" />
    </>
  )
}

const SITIOS: ReadonlyArray<readonly [string, number, number]> = [
  ['Web', 104, 66],
  ['LinkedIn', 408, 66],
  ['Reddit', 70, 150],
  ['X', 442, 150],
  ['GitHub', 104, 234]
]

function Fuentes({ metal, placa }: Pincel) {
  return (
    <>
      {SITIOS.map(([nombre, x, y]) => (
        <g key={nombre}>
          <rect x={x} y={y} width="108" height="48" rx="14" fill={placa} className={d.canto} />
          <text x={x + 54} y={y + 30} textAnchor="middle" className={d.letraSuave}>
            {nombre}
          </text>
        </g>
      ))}
      <path d="M384 242l62 62" stroke={metal} strokeWidth="20" strokeLinecap="round" />
      <circle cx="318" cy="174" r="88" className={d.hueco} stroke={metal} strokeWidth="7" />
      <circle cx="318" cy="174" r="80" className={d.grabado} />
      <rect x="290" y="130" width="56" height="40" rx="11" fill={metal} />
      <path d="M312 140l16 10-16 10z" className={d.tintaMetal} />
      <text x="318" y="200" textAnchor="middle" className={d.letra}>
        YouTube
      </text>
    </>
  )
}

const DIBUJOS: Record<DibujoDeNota, (p: Pincel) => ReactNode> = {
  radar: Radar,
  ramas: Ramas,
  documentos: Documentos,
  equipo: Equipo,
  fuentes: Fuentes
}

function Medalla({ metal, placa, nota }: Pincel & { nota: PatchNote }) {
  const Icono = ICONOS[temaDe(nota)]
  return (
    <>
      {[236, 190, 148, 112].map((r) => (
        <circle key={r} cx="320" cy="180" r={r} className={d.grabado} />
      ))}
      <circle cx="320" cy="180" r="88" fill={placa} stroke={metal} strokeWidth="4" />
      <circle cx="320" cy="180" r="76" className={d.grabado} />
      <Icono x="280" y="140" width="80" height="80" size={80} strokeWidth={1.4} className={d.icono} />
    </>
  )
}

export function DibujoNota({ nota, className, style }: { nota: PatchNote; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/[^\w-]/g, '')
  const pincel: Pincel = { id, metal: `url(#${id}-metal)`, placa: `url(#${id}-placa)` }
  // Una nota de un servidor más nuevo puede traer un dibujo que esta versión no conoce: entonces, la medalla.
  const Dibujo = nota.dibujo ? DIBUJOS[nota.dibujo] : undefined
  return (
    <div className={cx(d.marco, className)} style={style} aria-hidden="true">
      <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" focusable="false">
        <defs>
          {/* En coordenadas del lienzo: con las de cada forma, una línea recta (sin alto o sin ancho) no se pintaría. */}
          <linearGradient id={`${id}-metal`} gradientUnits="userSpaceOnUse" x1="140" y1="20" x2="500" y2="340" spreadMethod="reflect">
            <stop offset="0" className={d.m1} />
            <stop offset=".4" className={d.m2} />
            <stop offset=".62" className={d.m3} />
            <stop offset="1" className={d.m4} />
          </linearGradient>
          <linearGradient id={`${id}-placa`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={d.p1} />
            <stop offset="1" className={d.p2} />
          </linearGradient>
        </defs>
        {Dibujo ? <Dibujo {...pincel} /> : <Medalla {...pincel} nota={nota} />}
      </svg>
    </div>
  )
}
