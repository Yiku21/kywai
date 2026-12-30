import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from './util'
import u from './ui.module.css'
import s from './ResizableWin.module.css'

/**
 * Ventanas que se agrandan (25 nov 2026, pedido por el equipo): Ajustes y las demás ventanas largas se estiran desde
 * cualquier borde o esquina, se maximizan con un botón (o con doble clic en el título) y recuerdan su tamaño en este
 * dispositivo. Doble clic en una esquina las devuelve a su tamaño normal. Nunca quedan más pequeñas que su tamaño de
 * siempre ni se salen de la ventana de kywai. En pantallas estrechas (móvil) no hacen nada: ahí ya ocupan todo.
 *
 * Uso: `const rz = useResizableWin('ajustes')`; la ventana lleva `ref={rz.ref}` y `style={rz.style}`, `{rz.grips}` va en el
 * fondo oscuro (hermano de la ventana) y `<MaxButton rz={rz} />` junto a la ✕.
 */

type Dir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const DIRS: Dir[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

/** Por debajo de este ancho de pantalla las ventanas ya van a pantalla completa y no se estiran. */
export const NARROW_PX = 700
const KEY = 'kywai.ventana.'

/** w y h = 0 con max: se maximizó desde el tamaño de siempre y al restaurar vuelve a él. */
type Saved = { w: number; h: number; max?: boolean }
type Box = { left: number; top: number; width: number; height: number }

export interface ResizableWin {
  /** Para la ventana (la tarjeta, no el fondo oscuro). */
  ref: (el: HTMLElement | null) => void
  /** false en pantallas estrechas: no hay asas ni botón de maximizar. */
  enabled: boolean
  maximized: boolean
  /** Tamaño elegido (o maximizado); undefined = el tamaño de siempre. */
  style: CSSProperties | undefined
  toggleMax: () => void
  reset: () => void
  /** Asas de los bordes y esquinas: van dentro del fondo oscuro, junto a la ventana. */
  grips: ReactNode
}

export function readSaved(id: string): Saved | null {
  try {
    const raw = localStorage.getItem(KEY + id)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Saved>
    if (typeof v.w !== 'number' || typeof v.h !== 'number') return null
    if (v.max ? v.w < 0 || v.h < 0 : !(v.w > 0) || !(v.h > 0)) return null
    return { w: Math.round(v.w), h: Math.round(v.h), ...(v.max ? { max: true } : {}) }
  } catch {
    return null
  }
}

function writeSaved(id: string, v: Saved | null): void {
  try {
    if (v) localStorage.setItem(KEY + id, JSON.stringify(v))
    else localStorage.removeItem(KEY + id)
  } catch {
    /* sin almacenamiento (ventana privada): el tamaño dura hasta cerrar */
  }
}

function isNarrow(): boolean {
  return typeof window !== 'undefined' && window.innerWidth <= NARROW_PX
}

/** Hueco que deja el fondo oscuro para la ventana (su tamaño menos su relleno). */
function availOf(el: HTMLElement | null): { w: number; h: number } {
  const host = el?.parentElement
  if (!host) return { w: window.innerWidth - 40, h: window.innerHeight - 40 }
  const cs = getComputedStyle(host)
  const px = (v: string): number => parseFloat(v) || 0
  return {
    w: Math.max(200, host.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight)),
    h: Math.max(160, host.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom))
  }
}

/** Límites del tamaño: entre el tamaño de siempre y todo el hueco disponible. */
export function clampSize(w: number, h: number, min: { w: number; h: number }, avail: { w: number; h: number }): { w: number; h: number } {
  const lim = (v: number, lo: number, hi: number): number => Math.round(Math.max(Math.min(lo, hi), Math.min(v, hi)))
  return { w: lim(w, min.w, avail.w), h: lim(h, min.h, avail.h) }
}

/**
 * Cuánto crece la ventana por cada píxel que se mueve el ratón: si está centrada crece por los dos lados (×2), así el
 * borde que arrastras sigue al ratón; si está pegada arriba (Buscar, Historial), crece solo por abajo (×1).
 */
export function growFactor(winStart: number, winSize: number, hostStart: number, hostSize: number): 1 | 2 {
  const winMid = winStart + winSize / 2
  const hostMid = hostStart + hostSize / 2
  return Math.abs(winMid - hostMid) < 3 ? 2 : 1
}

export function useResizableWin(id: string): ResizableWin {
  // La ventana puede aparecer más tarde que el componente (Novedades, Archivos del servidor): se sigue con un estado.
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [saved, setSaved] = useState<Saved | null>(() => readSaved(id))
  const [narrow, setNarrow] = useState(isNarrow)
  const [avail, setAvail] = useState<{ w: number; h: number } | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [dragging, setDragging] = useState<Dir | null>(null)
  const drag = useRef<{ dir: Dir; x: number; y: number; w: number; h: number; kx: number; ky: number; min: { w: number; h: number } } | null>(null)
  const savedRef = useRef(saved)
  savedRef.current = saved
  const enabled = !narrow

  // Hueco disponible y sitio de la ventana: al abrir, al cambiar el tamaño de kywai y cuando la ventana cambia.
  const measure = useCallback(() => {
    setNarrow(isNarrow())
    if (!el) return
    setAvail((a) => {
      const n = availOf(el)
      return a && a.w === n.w && a.h === n.h ? a : n
    })
    // offset* y no getBoundingClientRect: no cambian con la animación de entrada (escala) de la ventana.
    const nb = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
    setBox((b) => (b && b.left === nb.left && b.top === nb.top && b.width === nb.width && b.height === nb.height ? b : nb))
  }, [el])

  useLayoutEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(measure) : null
    if (ro && el) ro.observe(el)
    return () => {
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [measure, el])

  // Tras pintar el tamaño nuevo, la ventana puede moverse (está centrada): se vuelven a colocar las asas.
  useEffect(() => {
    measure()
  }, [saved, measure])

  const toggleMax = useCallback(() => {
    const cur = savedRef.current
    // Al restaurar vuelve al último tamaño elegido o, si nunca se estiró, a su tamaño de siempre.
    const next: Saved | null = cur?.max ? (cur.w > 0 ? { w: cur.w, h: cur.h } : null) : { w: cur?.w ?? 0, h: cur?.h ?? 0, max: true }
    setSaved(next)
    writeSaved(id, next)
  }, [id])

  const reset = useCallback(() => {
    setSaved(null)
    writeSaved(id, null)
  }, [id])

  const onDown = (dir: Dir) => (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const host = el?.parentElement
    if (!el || !host) return
    e.preventDefault()
    const r = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
    // El tamaño de siempre (sin lo elegido) es el mínimo: se mide quitando un momento el tamaño puesto.
    const keep = el.style.cssText
    el.style.width = ''
    el.style.height = ''
    el.style.maxWidth = ''
    el.style.maxHeight = ''
    el.style.flex = ''
    const nat = { width: el.offsetWidth, height: el.offsetHeight }
    el.style.cssText = keep
    const cs = getComputedStyle(host)
    const pl = parseFloat(cs.paddingLeft) || 0
    const pt = parseFloat(cs.paddingTop) || 0
    const pr = parseFloat(cs.paddingRight) || 0
    const pb = parseFloat(cs.paddingBottom) || 0
    drag.current = {
      dir,
      x: e.clientX,
      y: e.clientY,
      w: r.width,
      h: r.height,
      kx: growFactor(r.left, r.width, pl, host.clientWidth - pl - pr),
      ky: growFactor(r.top, r.height, pt, host.clientHeight - pt - pb),
      min: { w: Math.min(nat.width, r.width), h: Math.min(nat.height, r.height) }
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(dir)
    document.documentElement.dataset.resizing = dir
  }

  const onMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    if (!d) return
    const sx = d.dir.includes('e') ? 1 : d.dir.includes('w') ? -1 : 0
    const sy = d.dir.includes('s') ? 1 : d.dir.includes('n') ? -1 : 0
    const a = availOf(el)
    const next = clampSize(d.w + sx * (e.clientX - d.x) * d.kx, d.h + sy * (e.clientY - d.y) * d.ky, d.min, a)
    setSaved({ w: next.w, h: next.h })
  }

  const onUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (!drag.current) return
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    setDragging(null)
    delete document.documentElement.dataset.resizing
    const cur = savedRef.current
    writeSaved(id, cur && !cur.max ? { w: cur.w, h: cur.h } : cur)
  }

  useEffect(
    () => () => {
      delete document.documentElement.dataset.resizing
    },
    []
  )

  let style: CSSProperties | undefined
  if (enabled && saved && avail) {
    const w = saved.max ? avail.w : Math.min(saved.w, avail.w)
    const h = saved.max ? avail.h : Math.min(saved.h, avail.h)
    style = { width: w, height: h, maxWidth: '100%', maxHeight: 'none', flex: 'none' }
  }

  const grips =
    enabled && box ? (
      <div className={s.grips} style={{ left: box.left, top: box.top, width: box.width, height: box.height }} data-resize-grips="">
        {DIRS.map((dir) => (
          <div
            key={dir}
            className={cx(s.grip, s[dir])}
            onPointerDown={onDown(dir)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onDoubleClick={dir.length === 2 ? reset : undefined}
            aria-hidden="true"
          />
        ))}
        {dragging && saved && (
          <span className={s.size} aria-hidden="true">
            {Math.round(box.width)} × {Math.round(box.height)}
          </span>
        )}
      </div>
    ) : null

  return { ref: setEl, enabled, maximized: enabled && !!saved?.max, style, toggleMax, reset, grips }
}

/** Botón Maximizar / Restaurar, junto a la ✕ de la ventana. */
export function MaxButton({ rz, className }: { rz: ResizableWin; className?: string }): ReactNode {
  if (!rz.enabled) return null
  const label = rz.maximized ? t('Restaurar tamaño') : t('Maximizar')
  return (
    <button type="button" className={cx(u.iconBtn, s.max, className)} aria-label={label} title={label} aria-pressed={rz.maximized} onClick={rz.toggleMax}>
      {rz.maximized ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
    </button>
  )
}

/** Doble clic en la cabecera (no en sus botones ni campos): maximiza o restaura. */
export function titleDoubleClick(rz: ResizableWin) {
  return (e: { target: EventTarget | null }): void => {
    if (!rz.enabled) return
    const el = e.target as HTMLElement | null
    if (el?.closest('button, a, input, textarea, select, [role="tab"]')) return
    rz.toggleMax()
  }
}
