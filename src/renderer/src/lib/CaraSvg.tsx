import type { CSSProperties } from 'react'

/**
 * Una cara (el SVG de blobatar) pintada como imagen, no metida como HTML: un SVG dentro de <img> no puede ejecutar
 * código ni tocar la página, así que aunque un día el SVG trajera algo raro no sería un XSS. La animación va dentro del
 * propio SVG (caraViva) y funciona igual en un <img>. Sustituye al HTML que se metía a mano en las caras.
 */
export function CaraSvg({ svg, className, style }: { svg: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={className} style={style} aria-hidden="true">
      <img src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} alt="" draggable={false} />
    </span>
  )
}
