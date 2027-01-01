import { useMemo, type CSSProperties } from 'react'
import { dotGrid, type DotPattern } from '@/lib/dotMatrix'
import { cx } from './util'
import s from './DotMatrix.module.css'

const DURATION: Record<DotPattern, number> = {
  spiral: 1.4,
  scan: 1.8,
  aviso: 2.8,
  sweep: 1.2,
  rain: 1.1,
  ring: 1.3,
  snake: 1.6,
  wave: 0.9,
  breathe: 2.6,
  logo: 2.4,
  check: 2.4
}

/**
 * Carga de puntos: una rejilla pequeña que se enciende con un dibujo (espiral, barrido, lluvia, ondas…). Toma el color
 * de `color` o, si no, de `--agent` y luego del verde del tema, así cada agente brilla con el suyo. Solo usa CSS (la
 * opacidad de cada punto), así que no pesa aunque haya muchas. Con `still`, con «reducir movimiento» del sistema
 * o en un equipo lento, queda quieta con la figura de su estado: una raya, un «!», unas barras…
 */
export function DotMatrix({
  pattern = 'spiral',
  size = 5,
  dot = 3,
  gap = 1.5,
  color,
  speed = 1,
  still = false,
  label,
  className
}: {
  pattern?: DotPattern
  /** Lado de la rejilla (puntos por fila). El logo tiene su propio tamaño. */
  size?: number
  /** Diámetro de cada punto y separación, en píxeles. */
  dot?: number
  gap?: number
  color?: string
  /** Más de 1 va más rápido. */
  speed?: number
  still?: boolean
  /** Si se da, se anuncia a los lectores de pantalla; si no, es decorativa. */
  label?: string
  className?: string
}) {
  const grid = useMemo(() => dotGrid(pattern, size), [pattern, size])
  const style = {
    '--dm-cols': grid.cols,
    '--dm-dot': `${dot}px`,
    '--dm-gap': `${gap}px`,
    '--dm-dur': `${(DURATION[pattern] / Math.max(0.1, speed)).toFixed(2)}s`,
    ...(color ? { '--dm-color': color } : null)
  } as CSSProperties
  return (
    <span
      className={cx(s.matrix, s[pattern], still && s.still, className)}
      style={style}
      data-pattern={pattern}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {grid.dots.map((d, i) => (
        <i key={i} className={d.on ? undefined : s.off} style={{ '--k': d.k, '--q': d.quiet } as CSSProperties} />
      ))}
    </span>
  )
}
