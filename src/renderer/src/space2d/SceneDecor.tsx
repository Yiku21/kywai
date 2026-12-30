// Decorados dibujados con código de las escenas ilustradas del espacio 2D: «Mesa de ideas» (un tablero de papel visto
// desde arriba), «Aldea» (un prado con una casita-taller para cada agente) y «Tren nocturno» (un vagón con un
// compartimento por agente y el paisaje pasando por la ventana). Los agentes, las líneas y los sobres se colocan igual
// que en «Flujo» (flow.ts); aquí solo va lo que se ve detrás. Sin imágenes: SVG y CSS, ligero y a cualquier tamaño.
import type { CSSProperties } from 'react'
import type { Scene2D } from './sceneChoice'
import s from './Space2D.module.css'

/** Número pseudoaleatorio estable (para que el decorado no cambie en cada pintado). */
function rnd(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function Mesa({ w, h }: { w: number; h: number }) {
  const px = w * 0.035
  const py = h * 0.05
  const swatches = ['#2f4d9c', '#c9613e', '#7f9a4e', '#e2c79c']
  const sw = Math.min(w, h) * 0.07
  return (
    <svg className={s.backdrop} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <pattern id="s2-wood" width="220" height="40" patternUnits="userSpaceOnUse">
          <rect width="220" height="40" fill="#a8774d" />
          <path d="M0 12 C60 6 120 18 220 10 M0 30 C80 26 150 36 220 28" stroke="#93653f" strokeWidth="2" fill="none" opacity="0.5" />
        </pattern>
        <filter id="s2-paper-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#3b2412" floodOpacity="0.35" />
        </filter>
      </defs>
      <rect width={w} height={h} fill="url(#s2-wood)" />
      {/* Muestras de color asomando por debajo del papel, arriba a la izquierda. */}
      {swatches.map((c, i) => (
        <rect key={c} x={px + i * sw * 0.55} y={py - sw * 0.6 + i * 4} width={sw * 0.6} height={sw * 2.2} rx="4" fill={c} transform={`rotate(${-18 + i * 9} ${px + i * sw * 0.55} ${py})`} />
      ))}
      {/* El papel grande del proyecto, con los bordes un poco irregulares. */}
      <path
        filter="url(#s2-paper-shadow)"
        fill="#f3ead8"
        d={`M ${px} ${py + 6} L ${w * 0.4} ${py} L ${w - px} ${py + 8} L ${w - px - 4} ${h * 0.55} L ${w - px + 2} ${h - py} L ${w * 0.55} ${h - py + 5} L ${px + 3} ${h - py} L ${px - 2} ${h * 0.45} Z`}
      />
      {/* Manchas suaves de papel y garabatos a lápiz. */}
      {Array.from({ length: 6 }, (_, i) => (
        <circle key={i} cx={px + rnd(i) * (w - 2 * px)} cy={py + rnd(i + 9) * (h - 2 * py)} r={Math.min(w, h) * (0.05 + rnd(i + 3) * 0.06)} fill="#e9dcc2" opacity="0.5" />
      ))}
      <path d={`M ${w * 0.08} ${h * 0.88} q 30 -18 60 0 t 60 0`} stroke="#9b8a72" strokeWidth="1.5" fill="none" opacity="0.5" />
      <path d={`M ${w * 0.84} ${h * 0.86} l 22 -26 l 14 16 l 18 -30`} stroke="#9b8a72" strokeWidth="1.5" fill="none" opacity="0.45" />
      {/* Taza de café arriba a la derecha y un clip. */}
      <g transform={`translate(${w - px - sw * 1.4} ${py + sw * 1.3})`} opacity="0.95">
        <circle r={sw * 0.95} fill="#e9e3da" />
        <circle r={sw * 0.72} fill="#6b4024" />
        <path d={`M ${-sw * 0.3} 0 q ${sw * 0.3} ${-sw * 0.3} ${sw * 0.6} 0 q ${-sw * 0.3} ${sw * 0.3} ${-sw * 0.6} 0`} fill="#c99b6d" />
      </g>
      <rect x={w * 0.36} y={py - 14} width={sw * 0.9} height={sw * 0.5} rx="3" fill="#a88b46" />
      {/* Lápiz abajo a la izquierda. */}
      <g transform={`translate(${px + 10} ${h - py - 6}) rotate(-28)`}>
        <rect width={sw * 3} height="9" rx="2" fill="#e3b341" />
        <polygon points={`${sw * 3},0 ${sw * 3 + 16},4.5 ${sw * 3},9`} fill="#e8cfa4" />
      </g>
    </svg>
  )
}

function Aldea({ w, h }: { w: number; h: number }) {
  const trees = Array.from({ length: 14 }, (_, i) => {
    // Árboles por los bordes (arriba y abajo) para dejar el centro libre a las casitas.
    const top = i % 2 === 0
    return { x: rnd(i) * w, y: top ? rnd(i + 20) * h * 0.08 : h - rnd(i + 20) * h * 0.06, r: Math.min(w, h) * (0.04 + rnd(i + 40) * 0.035) }
  })
  return (
    <svg className={s.backdrop} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <radialGradient id="s2-meadow" cx="50%" cy="45%" r="75%">
          <stop offset="0%" stopColor="#d9efb9" />
          <stop offset="100%" stopColor="#a9d48a" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#s2-meadow)" />
      {/* Matas de hierba y flores. */}
      {Array.from({ length: 46 }, (_, i) => {
        const x = rnd(i + 60) * w
        const y = rnd(i + 110) * h
        return i % 3 === 0 ? (
          <circle key={i} cx={x} cy={y} r="3" fill={['#fff7e6', '#ffd65c', '#f2a7c4'][Math.floor(i / 3) % 3]} opacity="0.9" />
        ) : (
          <path key={i} d={`M ${x} ${y} l 3 -9 l 3 9 l 3 -7 l 2 7`} stroke="#7fb65a" strokeWidth="2" fill="none" strokeLinejoin="round" />
        )
      })}
      {/* Un arroyo que cruza por abajo. */}
      <path d={`M -20 ${h * 0.93} C ${w * 0.25} ${h * 0.85} ${w * 0.45} ${h * 1.02} ${w * 0.7} ${h * 0.92} S ${w * 0.95} ${h * 0.9} ${w + 20} ${h * 0.95}`} stroke="#8fd0e8" strokeWidth="14" fill="none" opacity="0.7" strokeLinecap="round" />
      {trees.map((t, i) => (
        <g key={i} transform={`translate(${t.x} ${t.y})`}>
          <ellipse cy={t.r * 0.9} rx={t.r * 0.9} ry={t.r * 0.28} fill="#5e8f3e" opacity="0.35" />
          <rect x={-t.r * 0.12} y={t.r * 0.2} width={t.r * 0.24} height={t.r * 0.7} fill="#8a5a35" />
          <circle cy={-t.r * 0.1} r={t.r * 0.75} fill="#5da343" />
          <circle cx={-t.r * 0.45} cy={t.r * 0.15} r={t.r * 0.5} fill="#4f9238" />
          <circle cx={t.r * 0.45} cy={t.r * 0.18} r={t.r * 0.52} fill="#68b24c" />
        </g>
      ))}
    </svg>
  )
}

/** Montañas del paisaje que pasa por las ventanas del tren (como imagen de fondo que se repite y se desplaza). */
const HILLS = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><path d="M0 140 L60 90 L110 120 L170 60 L230 115 L290 80 L350 125 L400 140 V200 H0 Z" fill="#3f7f6a"/><path d="M0 165 L50 135 L120 160 L190 128 L260 158 L330 132 L400 165 V200 H0 Z" fill="#2a5a4c"/><path d="M0 185 Q100 170 200 186 T400 185 V200 H0 Z" fill="#1c3b34"/></svg>'
)}")`

function Tren({ w, h }: { w: number; h: number }) {
  const lamps = Math.max(3, Math.round(w / 260))
  return (
    <div className={s.backdrop} aria-hidden="true">
      <div className={s.trainWall} style={{ '--s2-hills': HILLS } as CSSProperties}>
        {Array.from({ length: lamps }, (_, i) => (
          <span key={i} className={s.trainLamp} style={{ left: `${((i + 0.5) / lamps) * 100}%` }} />
        ))}
      </div>
      <span className={s.trainFloor} style={{ height: Math.max(24, h * 0.07) }} />
    </div>
  )
}

/** Fondo de una escena ilustrada; null en «Flujo» y «Tema», que tienen el suyo. */
export function SceneBackdrop({ scene, w, h }: { scene: Scene2D; w: number; h: number }) {
  if (scene === 'mesa') return <Mesa w={w} h={h} />
  if (scene === 'aldea') return <Aldea w={w} h={h} />
  if (scene === 'tren') return <Tren w={w} h={h} />
  return null
}

/**
 * Lo que va detrás de cada agente en su puesto: en la Aldea, su casita-taller (con el tejado de su color); en el Tren, la
 * ventana de su compartimento con el paisaje pasando. En la Mesa y en Flujo basta con el puesto (papel o plataforma).
 * Con `art` (la ilustración del puesto que haya en assets/espacio2d/escenas/<escena>/), se usa esa en las tres escenas.
 */
export function Booth({ scene, color, on, art }: { scene: Scene2D; color: string; on?: boolean; art?: string }) {
  if (art) {
    // Ilustración del puesto (assets/espacio2d/escenas/<escena>/puesto.webp). En el Tren, su ventana es transparente y
    // por detrás sigue pasando el paisaje.
    return (
      <span className={s.booth} data-on={on || undefined} data-art={scene} aria-hidden="true" style={{ '--s2-hills': HILLS } as CSSProperties}>
        {scene === 'tren' && <span className={s.trainWindow} data-art />}
        <img className={s.boothImg} src={art} alt="" draggable={false} />
      </span>
    )
  }
  if (scene === 'aldea') {
    return (
      <svg className={s.booth} viewBox="0 0 140 120" aria-hidden="true" data-on={on || undefined}>
        <rect x="18" y="44" width="104" height="70" rx="4" fill="#f4ead6" stroke="#c9b48e" strokeWidth="2" />
        <rect x="18" y="98" width="104" height="16" fill="#d9c7a3" />
        <path d="M6 50 L70 8 L134 50 Z" fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M6 50 L70 8 L134 50" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="3" />
        <rect x="96" y="14" width="12" height="20" fill="#b9a07a" />
        <path d="M44 114 V72 Q70 52 96 72 V114 Z" fill="#5a3b26" />
        <path d="M48 114 V74 Q70 58 92 74 V114 Z" className={s.boothLight} />
        <rect x="24" y="60" width="14" height="14" rx="2" fill="#9fd3ef" stroke="#c9b48e" strokeWidth="2" />
        <rect x="102" y="60" width="14" height="14" rx="2" fill="#9fd3ef" stroke="#c9b48e" strokeWidth="2" />
      </svg>
    )
  }
  if (scene === 'tren') {
    return (
      <span className={s.booth} data-on={on || undefined} aria-hidden="true" style={{ '--s2-hills': HILLS } as CSSProperties}>
        <span className={s.trainWindow} />
        <span className={s.trainSeat} />
      </span>
    )
  }
  return null
}
