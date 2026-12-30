import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject
} from 'react'
import { createPortal } from 'react-dom'
import { useEscape } from './hooks'
import { cx } from './util'
import s from './Popover.module.css'

export interface PopoverProps {
  open: boolean
  onClose: () => void
  /** Elemento al que se ancla (sus clics no cuentan como "fuera"). */
  anchorRef: RefObject<HTMLElement | null>
  align?: 'start' | 'end'
  /** 'below' (por defecto) abre debajo; 'above', encima; 'right', a la derecha (desde la barra lateral). */
  side?: 'below' | 'above' | 'right'
  role?: 'dialog' | 'menu'
  ariaLabel?: string
  id?: string
  className?: string
  /** 'container' enfoca el popover; 'first' el primer control; 'none' no mueve el foco. */
  initialFocus?: 'container' | 'first' | 'none'
  onKeyDown?: (e: ReactKeyboardEvent<HTMLDivElement>) => void
  children: ReactNode
}

/** Popover flotante en un portal (no lo recortan overflow ni contextos de apilamiento).
 *  Se cierra con clic fuera o Escape. Admite popovers anidados. */
export function Popover(props: PopoverProps) {
  if (!props.open) return null
  return createPortal(<PopoverSurface {...props} />, document.body)
}

/** Elige de qué lado del ancla se abre un menú vertical y cuánto puede crecer: el pedido si cabe entero, y si no, el lado
 *  con más sitio. Nunca deja pasar el alto de la ventana (el menú hace scroll por dentro). */
export function placeVertical(
  side: 'below' | 'above',
  anchorTop: number,
  anchorBottom: number,
  contentHeight: number,
  viewportHeight: number
): { side: 'below' | 'above'; maxHeight: number } {
  const below = Math.max(0, viewportHeight - (anchorBottom + 8) - 8)
  const above = Math.max(0, anchorTop - 8 - 8)
  const wanted = side === 'above' ? above : below
  const other = side === 'above' ? below : above
  const eff: 'below' | 'above' = contentHeight > wanted && other > wanted ? (side === 'above' ? 'below' : 'above') : side
  return { side: eff, maxHeight: eff === 'above' ? above : below }
}

const FOCUSABLE =
  '[role^="menuitem"]:not([disabled]), button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

function PopoverSurface({
  onClose,
  anchorRef,
  align = 'start',
  side = 'below',
  role = 'dialog',
  ariaLabel,
  id,
  className,
  initialFocus = 'container',
  onKeyDown,
  children
}: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const inside = useRef(false)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  const [style, setStyle] = useState<CSSProperties>({ top: 0, left: 0, visibility: 'hidden' })

  // Posición fija junto al ancla, ajustada al viewport.
  useLayoutEffect(() => {
    const place = (e?: Event): void => {
      const el = ref.current
      const a = anchorRef.current
      if (!el || !a) return
      if (e?.type === 'scroll' && e.target instanceof Node && el.contains(e.target)) return
      const r = a.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      const w = el.offsetWidth
      if (side === 'right') {
        // A la derecha del ancla, alineado con su parte de arriba y metido en la ventana (el de abajo crece hacia arriba).
        const h = el.offsetHeight
        const maxHeight = vh - 16
        const top = Math.round(Math.max(8, Math.min(r.top, vh - Math.min(h, maxHeight) - 8)))
        const left = Math.round(Math.min(r.right + 10, Math.max(8, vw - w - 8)))
        setStyle((prev) => (prev.top === top && prev.left === left && prev.maxHeight === maxHeight ? prev : { top, left, maxHeight }))
        return
      }
      // Si no cabe del lado pedido y del otro hay más sitio, se abre por el otro lado (por ejemplo el menú de «Detener»,
      // pegado al borde de abajo, se abre hacia arriba en vez de quedar cortado por la ventana).
      const { side: eff, maxHeight } = placeVertical(side, r.top, r.bottom, el.scrollHeight + 2, vh)
      // Al abrir encima, el borde inferior queda unido al ancla aunque crezca el contenido.
      const edge = Math.round(eff === 'above' ? Math.max(8, Math.min(vh - 8, r.top - 8)) : r.bottom + 8)
      const next: CSSProperties = {
        ...(eff === 'above' ? { bottom: vh - edge, maxHeight } : { top: edge, maxHeight }),
        ...(align === 'end'
          ? { right: Math.round(Math.min(Math.max(8, vw - r.right), Math.max(8, vw - w - 8))) }
          : { left: Math.round(Math.min(Math.max(8, r.left), Math.max(8, vw - w - 8))) })
      }
      setStyle((prev) =>
        prev.top === next.top && prev.bottom === next.bottom && prev.left === next.left && prev.right === next.right && prev.maxHeight === next.maxHeight
          ? prev
          : next
      )
    }
    place()
    const ro = new ResizeObserver(() => place())
    if (ref.current) ro.observe(ref.current)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchorRef, align, side])

  // Clic fuera. Los eventos de React atraviesan portales, así que un pointerdown dentro de un
  // popover anidado también marca `inside` en este.
  useEffect(() => {
    const onDown = (e: PointerEvent): void => {
      if (inside.current) {
        inside.current = false
        return
      }
      const t = e.target as Node | null
      if (t && anchorRef.current?.contains(t)) return
      if (t && ref.current?.contains(t)) return
      closeRef.current()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [anchorRef])

  // Foco inicial y devolución del foco al ancla al cerrar.
  useEffect(() => {
    const node = ref.current
    if (node && initialFocus !== 'none') {
      const target = initialFocus === 'first' ? node.querySelector<HTMLElement>(FOCUSABLE) : null
      ;(target ?? node).focus({ preventScroll: true })
    }
    const anchor = anchorRef.current
    return () => {
      const active = document.activeElement
      if (!active || active === document.body || (node && node.contains(active))) {
        anchor?.focus({ preventScroll: true })
      }
    }
  }, [])

  useEscape(true, () => closeRef.current())

  return (
    <div
      ref={ref}
      id={id}
      role={role}
      aria-label={ariaLabel}
      tabIndex={-1}
      data-exit-motion=""
      data-glide=""
      data-popover=""
      className={cx(s.popover, className)}
      data-refract="self"
      style={style}
      onPointerDown={() => {
        inside.current = true
      }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  )
}

/** Navegación con flechas entre elementos de menú. */
export function menuKeyNav(e: ReactKeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])'))
  if (items.length === 0) return
  e.preventDefault()
  const i = items.indexOf(document.activeElement as HTMLElement)
  let next = 0
  if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length
  else if (e.key === 'ArrowUp') next = i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length
  else if (e.key === 'End') next = items.length - 1
  items[next].focus()
}
