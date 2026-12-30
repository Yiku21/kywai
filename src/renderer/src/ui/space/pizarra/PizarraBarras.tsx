// Las barras de desplazamiento de la pizarra: un pulgar que se arrastra para mover la vista.
import { useRef } from 'react'
import { t } from '@/lib/i18n'
import type { GeoBarra } from './pizarraBarrasGeo'
import s from './PizarraView.module.css'

interface Props {
  h: GeoBarra | null
  v: GeoBarra | null
  /** Mueve la vista tantos píxeles de pantalla. */
  alMover: (dx: number, dy: number) => void
}

export function PizarraBarras({ h, v, alMover }: Props) {
  const arrastre = useRef<{ eje: 'h' | 'v'; ultimo: number; escala: number } | null>(null)
  const empezar = (e: React.PointerEvent, eje: 'h' | 'v', g: GeoBarra): void => {
    e.stopPropagation()
    e.preventDefault()
    arrastre.current = { eje, ultimo: eje === 'h' ? e.clientX : e.clientY, escala: g.escala }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const mover = (e: React.PointerEvent): void => {
    const a = arrastre.current
    if (!a) return
    const p = a.eje === 'h' ? e.clientX : e.clientY
    const delta = (p - a.ultimo) * a.escala
    a.ultimo = p
    // Arrastrar el pulgar hacia la derecha o abajo lleva la vista hacia allí: el lienzo se desplaza al revés.
    if (a.eje === 'h') alMover(-delta, 0)
    else alMover(0, -delta)
  }
  const soltar = (): void => {
    arrastre.current = null
  }
  return (
    <>
      {h && (
        <div className={s.barraH} onPointerDown={(e) => e.stopPropagation()}>
          <div className={s.pulgar} style={{ left: h.inicio, width: h.largo }} role="scrollbar" aria-orientation="horizontal" aria-label={t('Desplazamiento horizontal')} onPointerDown={(e) => empezar(e, 'h', h)} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
        </div>
      )}
      {v && (
        <div className={s.barraV} onPointerDown={(e) => e.stopPropagation()}>
          <div className={s.pulgar} style={{ top: v.inicio, height: v.largo }} role="scrollbar" aria-orientation="vertical" aria-label={t('Desplazamiento vertical')} onPointerDown={(e) => empezar(e, 'v', v)} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
        </div>
      )}
    </>
  )
}
