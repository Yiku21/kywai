// El minimapa de la pizarra (como «Zoom y navegación» de Miro): toda la pizarra en pequeño, con un recuadro
// de lo que se ve ahora. Pulsar o arrastrar dentro del mapa mueve la vista a ese sitio.
import { useRef } from 'react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import s from './PizarraView.module.css'

const ANCHO = 200
const ALTO = 130

interface Vista { x: number; y: number; zoom: number }

/** Caja del mundo que muestra el minimapa: los objetos y lo que se ve ahora, con un poco de margen. */
interface Rect { x: number; y: number; w: number; h: number }

export function cajaMinimapa(items: Rect[], vista: Vista, ancho: number, alto: number): { x: number; y: number; w: number; h: number; k: number } {
  const vx = -vista.x / vista.zoom
  const vy = -vista.y / vista.zoom
  const vw = ancho / vista.zoom
  const vh = alto / vista.zoom
  let x1 = vx
  let y1 = vy
  let x2 = vx + vw
  let y2 = vy + vh
  for (const r of items) {
    x1 = Math.min(x1, r.x, r.x + r.w)
    y1 = Math.min(y1, r.y, r.y + r.h)
    x2 = Math.max(x2, r.x, r.x + r.w)
    y2 = Math.max(y2, r.y, r.y + r.h)
  }
  const m = Math.max(x2 - x1, y2 - y1) * 0.04
  const w = x2 - x1 + m * 2
  const h = y2 - y1 + m * 2
  const k = Math.min(ANCHO / w, ALTO / h)
  return { x: x1 - m - (ANCHO / k - w) / 2, y: y1 - m - (ALTO / k - h) / 2, w, h, k }
}

function colorDe(it: PizarraItem): string {
  const c = it.data.color
  if (typeof c === 'string' && c.startsWith('#')) return c
  if (it.kind === 'stickyNote') return '#ffd02f'
  return '#9aa4b2'
}

export function PizarraMinimapa({ items, marcos, vista, ancho, alto, alIr }: {
  items: PizarraItem[]
  marcos: Array<Rect & { id: string }>
  vista: Vista
  ancho: number
  alto: number
  /** Centra la vista en este punto del mundo. */
  alIr: (x: number, y: number) => void
}): React.JSX.Element {
  const ref = useRef<SVGSVGElement>(null)
  const caja = cajaMinimapa([...items, ...marcos], vista, ancho, alto)
  const ir = (e: React.PointerEvent): void => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    alIr(caja.x + (e.clientX - r.left) / caja.k, caja.y + (e.clientY - r.top) / caja.k)
  }
  const px = (x: number): number => (x - caja.x) * caja.k
  const py = (y: number): number => (y - caja.y) * caja.k
  return (
    <div className={s.minimapa} role="region" aria-label={t('Minimapa')}>
      <svg
        ref={ref}
        width={ANCHO}
        height={ALTO}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ir(e) }}
        onPointerMove={(e) => { if (e.buttons & 1) ir(e) }}
      >
        {marcos.map((m) => (
          <rect key={m.id} x={px(m.x)} y={py(m.y)} width={m.w * caja.k} height={m.h * caja.k} fill="var(--bg)" stroke="#9aa4b2" strokeWidth={0.6} rx={1} />
        ))}
        {items.map((it) => (
          <rect
            key={it.id}
            x={px(it.x)}
            y={py(it.y)}
            width={Math.max(1.5, it.w * caja.k)}
            height={Math.max(1.5, it.h * caja.k)}
            fill={colorDe(it)}
            rx={1}
          />
        ))}
        <rect
          className={s.minimapaVista}
          x={px(-vista.x / vista.zoom)}
          y={py(-vista.y / vista.zoom)}
          width={(ancho / vista.zoom) * caja.k}
          height={(alto / vista.zoom) * caja.k}
        />
      </svg>
    </div>
  )
}
