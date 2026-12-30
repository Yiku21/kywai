// Piezas visuales de la lista de pizarras (kywai Colab, en la app y en la web): la portada abstracta de cada pizarra y
// la pequeña escena viva de la portada (notas que se colocan solas y dos cursores que pasean; nada sigue al ratón y con
// movimiento reducido se queda quieta). Solo decoración: lectores de pantalla no la ven.
import { useMemo } from 'react'
import { portadaDe } from './pizarraPortada'
import p from './PizarrasPanel.module.css'

const TONOS = ['var(--vitrina-cobre)', 'var(--vitrina-arena)', 'var(--vitrina-grafito)']

export function PortadaPizarra({ id }: { id: string }) {
  const { notas, flecha } = useMemo(() => portadaDe(id), [id])
  const [x1, y1, cx, cy, x2, y2] = flecha
  return (
    <span className={p.portada} aria-hidden="true">
      <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice">
        <path d={`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`} className={p.portadaFlecha} />
        {notas.map((n, i) => (
          <rect key={i} x={n.x} y={n.y} width={n.w} height={n.h} rx={3} fill={TONOS[n.tono]} transform={`rotate(${n.giro} ${n.x + n.w / 2} ${n.y + n.h / 2})`} className={p.portadaNota} />
        ))}
      </svg>
    </span>
  )
}

export function EscenaViva() {
  return (
    <div className={p.escena} aria-hidden="true">
      <svg viewBox="0 0 360 240">
        <defs>
          <pattern id="vitrina-puntos" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.1" className={p.escenaPunto} />
          </pattern>
        </defs>
        <rect x="0" y="0" width="360" height="240" rx="18" fill="url(#vitrina-puntos)" />
        <rect x="18" y="20" width="150" height="112" rx="10" className={p.escenaMarco} />
        <text x="30" y="40" className={p.escenaRotulo}>Ideas</text>
        <g className={p.escenaNotas}>
          <rect x="30" y="52" width="58" height="52" rx="4" fill="var(--vitrina-cobre)" />
          <rect x="98" y="52" width="58" height="52" rx="4" fill="var(--vitrina-arena)" />
          <rect x="200" y="36" width="64" height="58" rx="4" fill="var(--vitrina-arena)" className={p.escenaNotaNueva} />
          <rect x="230" y="140" width="96" height="62" rx="10" className={p.escenaForma} />
          <rect x="44" y="160" width="120" height="44" rx="22" className={p.escenaForma} />
        </g>
        <g className={p.escenaLineas}>
          <line x1="40" y1="66" x2="78" y2="66" />
          <line x1="40" y1="76" x2="70" y2="76" />
          <line x1="108" y1="66" x2="146" y2="66" />
          <line x1="108" y1="76" x2="136" y2="76" />
          <line x1="248" y1="166" x2="308" y2="166" />
          <line x1="248" y1="178" x2="290" y2="178" />
        </g>
        <path d="M164 182 C 200 182, 200 171, 230 171" className={p.escenaFlecha} />
        <path d="M232 94 C 236 118, 270 120, 276 140" className={p.escenaFlecha} />
        <g className={p.escenaCursorA}>
          <path d="M0 0 L0 16 L4.5 12 L8 19 L10.5 18 L7 11 L13 11 Z" fill="var(--vitrina-cobre)" />
          <rect x="12" y="16" width="38" height="16" rx="8" fill="var(--vitrina-cobre)" />
          <text x="31" y="27.5" textAnchor="middle" className={p.escenaNombre}>Ana</text>
        </g>
        <g className={p.escenaCursorB}>
          <path d="M0 0 L0 16 L4.5 12 L8 19 L10.5 18 L7 11 L13 11 Z" fill="var(--vitrina-agente)" />
          <rect x="12" y="16" width="52" height="16" rx="8" fill="var(--vitrina-agente)" />
          <text x="38" y="27.5" textAnchor="middle" className={p.escenaNombre}>kywai</text>
        </g>
      </svg>
    </div>
  )
}
