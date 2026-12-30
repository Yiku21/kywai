import { Fragment } from 'react'
import { cx } from './util'
import s from './SeDibuja.module.css'

/** Lo que va a salir: así el dibujo ya se parece a la ventana que llega. */
export type Forma = 'lista' | 'tarjetas' | 'documento' | 'pizarra' | 'web'

const caja = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`
const raya = (x: number, y: number, w: number): string => `M${x},${y}h${w}`

/** Trazos en un lienzo de 480×270, en el orden en que se dibujan. */
const FORMAS: Record<Forma, string[]> = {
  lista: [0, 1, 2, 3, 4].flatMap((i) => [caja(8, 8 + i * 53, 36, 36, 10), raya(60, 19 + i * 53, [230, 180, 260, 200, 150][i]), raya(60, 35 + i * 53, [380, 330, 400, 290, 350][i])]),
  tarjetas: [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const [x, y] = [4 + (i % 3) * 160, 8 + Math.floor(i / 3) * 132]
    return [caja(x, y, 152, 120, 12), caja(x + 14, y + 14, 28, 28, 8), raya(x + 14, y + 66, 96), raya(x + 14, y + 86, 122)]
  }),
  documento: [caja(110, 4, 260, 262, 12), raya(138, 44, 130), ...[0, 1, 2].map((i) => raya(138, 76 + i * 20, [204, 190, 150][i])), caja(138, 138, 204, 62, 8), raya(138, 222, 204), raya(138, 242, 120)],
  pizarra: [caja(20, 26, 120, 84, 10), 'M140,68C190,68 180,140 236,140', caja(236, 100, 104, 80, 10), 'M340,140C390,140 370,66 416,66', 'M464,66a24,24 0 1 1 -48,0a24,24 0 1 1 48,0', caja(56, 178, 96, 66, 10), 'M152,211C200,211 190,164 236,164'],
  web: [caja(8, 6, 464, 258, 12), raya(8, 40, 464), caja(150, 14, 180, 18, 9), caja(32, 62, 250, 92, 10), raya(306, 74, 130), raya(306, 96, 142), raya(306, 118, 100), ...[0, 1, 2].map((i) => caja(32 + i * 142, 174, 132, 66, 10))]
}

/**
 * Carga de una ventana o un panel entero (24 dic 2026): el contorno de lo que va a salir se traza con un reflejo del
 * color de acento, para no mirar un hueco vacío. Es la misma idea que la pantalla de actualizar (src-tauri/cargando).
 * Aparece tras un instante, así que lo que carga enseguida no parpadea. Para un botón o una línea, `LoaderCircle`.
 */
export function SeDibuja({ forma = 'lista', label, className }: { forma?: Forma; label: string; className?: string }) {
  return (
    <div className={cx(s.caja, className)} role="status">
      <svg className={s.dibujo} viewBox="0 0 480 270" aria-hidden="true">
        {FORMAS[forma].map((d, i, todos) => {
          const style = { animationDelay: `${((i / todos.length) * 1.1).toFixed(2)}s` }
          return (
            <Fragment key={d}>
              <path d={d} pathLength={1} style={style} />
              <path d={d} pathLength={1} className={s.brillo} style={style} />
            </Fragment>
          )
        })}
      </svg>
      <span>{label}</span>
    </div>
  )
}
