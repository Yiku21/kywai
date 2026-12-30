import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { t } from '@/lib/i18n'
import { clampPreviewWidth, PREVIEW_MIN } from './previewWidth'
import s from './PreviewResizer.module.css'

interface Props {
  /** Ancho elegido a mano, o null si es el automático. */
  width: number | null
  /** Mientras se arrastra (para quitar la animación del reparto) y al soltar (para guardarlo). */
  onResize: (width: number | null, done: boolean) => void
}

/**
 * Divisor entre el chat y la vista previa (el panel va justo detrás en el DOM). Se arrastra para dar más o menos ancho
 * al archivo; doble clic (o Inicio) vuelve al ancho automático; con el teclado, flechas izquierda/derecha.
 */
export function PreviewResizer({ width, onResize }: Props) {
  const drag = useRef<{ x: number; w: number; avail: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  /** Ancho actual del panel y el sitio de chat + panel (la rejilla menos sus márgenes y el hueco). */
  const measure = (el: HTMLElement): { w: number; avail: number } | null => {
    const panel = el.nextElementSibling
    const box = el.parentElement
    if (!panel || !box) return null
    const cs = getComputedStyle(box)
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.columnGap || '0')
    return Number.isFinite(avail) ? { w: panel.getBoundingClientRect().width, avail } : null
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const m = measure(e.currentTarget)
    if (!m) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, ...m }
    setDragging(true)
  }

  // Arrastrar hacia la izquierda agranda el archivo.
  const move = (e: PointerEvent<HTMLDivElement>, d: NonNullable<typeof drag.current>, done: boolean): void =>
    onResize(clampPreviewWidth(d.w - (e.clientX - d.x), d.avail), done)

  const end = (e: PointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    if (!d) return
    drag.current = null
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // Un clic sin mover no cambia nada (si no, un clic fijaría el ancho automático como manual).
    if (e.type === 'pointercancel' || Math.abs(e.clientX - d.x) < 3) onResize(width, true)
    else move(e, d, true)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Home') {
      e.preventDefault()
      onResize(null, true)
      return
    }
    const step = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0
    const m = step ? measure(e.currentTarget) : null
    if (!m) return
    e.preventDefault()
    onResize(clampPreviewWidth(m.w + step, m.avail), true)
  }

  return (
    <div
      className={s.handle}
      data-dragging={dragging || undefined}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Vista previa')}
      aria-valuemin={PREVIEW_MIN}
      aria-valuenow={width ?? undefined}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => drag.current && move(e, drag.current, false)}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => onResize(null, true)}
      onKeyDown={onKeyDown}
    />
  )
}
