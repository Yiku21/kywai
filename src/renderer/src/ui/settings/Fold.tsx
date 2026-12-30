import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cx } from '../common/util'
import s from './Fold.module.css'

/**
 * Contenido que se pliega y se despliega con animación (1 dic 2026, pedido por el equipo): al cerrar no desaparece de golpe,
 * se recoge; y mientras está cerrado no se monta (las pestañas pesadas no cargan lo que nadie ve).
 */
export function Collapse({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const [mounted, setMounted] = useState(open)
  const [settled, setSettled] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    setSettled(false)
    const timer = setTimeout(() => setMounted(false), 220)
    return () => clearTimeout(timer)
  }, [open])
  if (!mounted && !open) return null
  return (
    <div id={id} className={cx(s.collapse, !open && s.collapseOut)} onAnimationEnd={() => open && setSettled(true)}>
      <div className={cx(s.inner, settled && open && s.innerSettled)}>{children}</div>
    </div>
  )
}

/**
 * Un bloque plegable suelto: cabecera con icono, título y, en pequeño, cómo está (para no tener que abrirlo). Cada
 * uno se abre y se cierra por su cuenta; sirve para las pestañas con mucho contenido (Conectores, Multimedia…).
 */
export function Fold({
  title,
  icon,
  summary,
  defaultOpen = false,
  children
}: {
  title: string
  icon?: ReactNode
  summary?: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={cx(s.fold, open && s.foldOpen)}>
      <button type="button" className={s.head} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {icon && (
          <span className={s.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={s.title}>{title}</span>
        {summary && <span className={s.summary}>{summary}</span>}
        <ChevronDown size={16} aria-hidden="true" className={cx(s.chev, open && s.chevOpen)} />
      </button>
      <Collapse open={open}>
        <div className={s.body}>{children}</div>
      </Collapse>
    </div>
  )
}
