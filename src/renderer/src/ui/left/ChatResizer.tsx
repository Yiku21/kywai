import { useRef, useState } from 'react'
import { PanelRightOpen, PanelsTopLeft } from 'lucide-react'
import { useData } from '@/store/cowork'
import { useWorkspace } from './WorkspacePanel'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { t } from '@/lib/i18n'
import { CHAT_MIN, clampChatWidth, dragOutcome, type DragOutcome } from './chatWidth'
import s from './ChatResizer.module.css'

interface Props {
  /** El panel del chat: su ancho actual. El sitio disponible es el del contenedor de chat + espacio (su abuelo). */
  panel: RefObject<HTMLElement | null>
  /** Ancho elegido a mano, o null si es el automático. */
  width: number | null
  /** Mientras se arrastra (para quitar la animación del reparto) y al soltar (para guardarlo). */
  onResize: (width: number | null, done: boolean) => void
  /** Al soltar el borde casi en un extremo: cerrar el espacio 3D o el chat del todo. */
  onClose: (side: 'space' | 'chat') => void
}

/**
 * Borde derecho del chat: se arrastra para darle más o menos ancho. Doble clic (o Inicio) vuelve al ancho automático.
 * Llevado casi hasta la derecha cierra el espacio 3D (y lo para); casi hasta la izquierda deja solo el 3D.
 * Con el teclado: flechas izquierda/derecha, Fin cierra el espacio 3D.
 */
export function ChatResizer({ panel, width, onResize, onClose }: Props) {
  const drag = useRef<{ x: number; w: number; avail: number; before: number | null } | null>(null)
  // Mientras se arrastra hasta un extremo: aviso de lo que pasará al soltar.
  const [snap, setSnap] = useState<DragOutcome>(null)
  const [dragging, setDragging] = useState(false)

  const measure = (): { w: number; avail: number } | null => {
    const el = panel.current
    const box = el?.parentElement?.parentElement
    if (!el || !box) return null
    const cs = getComputedStyle(box)
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.columnGap || '0')
    if (!Number.isFinite(avail)) return null
    return { w: el.getBoundingClientRect().width, avail }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const m = measure()
    if (!m) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, ...m, before: width }
    setDragging(true)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    // La perla de la raya sigue al ratón (styles/motion.css, data-grip).
    followGrip(e)
    const d = drag.current
    if (!d) return
    const raw = d.w + e.clientX - d.x
    setSnap(dragOutcome(raw, d.avail))
    onResize(clampChatWidth(raw, d.avail), false)
  }

  const end = (e: PointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    if (!d) return
    drag.current = null
    setSnap(null)
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    // Un clic sin mover no cambia nada (si no, un clic fijaría el ancho automático como manual).
    if (Math.abs(e.clientX - d.x) < 3) {
      onResize(d.before, true)
      return
    }
    const raw = d.w + e.clientX - d.x
    const outcome = e.type === 'pointercancel' ? null : dragOutcome(raw, d.avail)
    if (outcome) {
      // El ancho que tenía antes de arrastrar se conserva para cuando vuelva a abrirse.
      onResize(d.before, true)
      onClose(outcome === 'hide-space' ? 'space' : 'chat')
      return
    }
    onResize(clampChatWidth(raw, d.avail), true)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Home') {
      e.preventDefault()
      onResize(null, true)
      return
    }
    if (e.key === 'End') {
      e.preventDefault()
      onClose('space')
      return
    }
    const step = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0
    if (!step) return
    const m = measure()
    if (!m) return
    e.preventDefault()
    onResize(clampChatWidth(m.w + step, m.avail), true)
  }

  return (
    <div
      className={s.handle}
      data-snap={snap ?? undefined}
      data-grip=""
      data-dragging={dragging || undefined}
      role="separator"
      aria-orientation="vertical"
      aria-label={t('Ancho del chat')}
      aria-valuemin={CHAT_MIN}
      aria-valuenow={width ?? undefined}
      tabIndex={0}
      title={t('Arrastra para cambiar el ancho del chat (hasta el borde: cierra ese lado) · doble clic: ancho automático')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => onResize(null, true)}
      onKeyDown={onKeyDown}
    >
      {snap && (
        <span className={s.snap} role="status">
          {snap === 'hide-space' ? t('Suelta para ocultar el espacio 3D (se para)') : t('Suelta para dejar solo el espacio 3D')}
        </span>
      )}
    </div>
  )
}

/** Coloca la perla de un borde que se arrastra a la altura del ratón. */
export function followGrip(e: PointerEvent<HTMLElement>): void {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--grip-y', `${Math.round(e.clientY - r.top)}px`)
}

/** Con el espacio 3D cerrado: pestaña en el borde derecho del chat para volver a abrirlo. */
export function SpaceReopen({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      className={s.reopen}
      data-tour="espacio-abrir"
      onClick={onOpen}
      title={t('Mostrar el espacio 3D (está parado mientras no se ve)')}
      aria-label={t('Mostrar el espacio 3D')}
    >
      <PanelRightOpen size={15} aria-hidden="true" />
      <span className={s.reopenLabel}>{t('Espacio digital')}</span>
    </button>
  )
}

/**
 * Pestañas del borde derecho del chat (15 dic 2026): «Espacio de trabajo» y «Espacio digital» van juntas, una
 * encima de otra, para elegir qué ver. Cada una sale solo mientras lo suyo está cerrado.
 * Se ve uno u otro (19 dic 2026): abrir el Espacio de trabajo con el Espacio digital desplegado lo recoge, y abrir
 * el Espacio digital cierra el de trabajo.
 */
export function EdgeTabs({ space, onOpenSpace, onOpenWorkspace }: { space: boolean; onOpenSpace: () => void; onOpenWorkspace?: () => void }) {
  const wsOpen = useWorkspace((w) => w.open)
  const setWsOpen = useWorkspace((w) => w.setOpen)
  const running = useData((d) => Object.values(d.tasks).filter((x) => x.status === 'running').length)
  if (wsOpen && !space) return null
  return (
    <div className={s.edgeTabs}>
      {!wsOpen && (
        <button
          type="button"
          className={s.reopen}
          // Sin «título que viaja»: esta pestaña no es la fila de una lista, y el rótulo cruzaba por encima del texto del panel.
          data-no-shared=""
          onClick={() => {
            setWsOpen(true)
            onOpenWorkspace?.()
          }}
          title={t('Panel')}
          aria-label={running ? `${t('Panel')}, ${running} ${running === 1 ? t('tarea en curso') : t('tareas en curso')}` : t('Panel')}
        >
          <PanelsTopLeft size={15} aria-hidden="true" />
          <span className={s.reopenLabel}>{t('Panel')}</span>
          {running > 0 && (
            <span className={s.reopenBadge} aria-hidden="true">
              {running}
            </span>
          )}
        </button>
      )}
      {space && <SpaceReopen onOpen={onOpenSpace} />}
    </div>
  )
}
