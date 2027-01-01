// El recorrido de la luz del haz (ui/common/HazDeTrabajo.tsx): da la vuelta al borde a la misma velocidad en los cuatro
// lados, sea la caja ancha o estrecha. Parte pura, sin React.

/** Lo que avanza la luz, en píxeles por segundo: despacio, para que acompañe sin distraer. */
export const HAZ_PX_S = 130
export const HAZ_MIN_MS = 7_000
export const HAZ_MAX_MS = 16_000

export interface Recorrido {
  keyframes: { transform: string; offset: number }[]
  ms: number
}

export function recorridoHaz(ancho: number, alto: number): Recorrido {
  const w = Math.max(1, Math.round(ancho))
  const h = Math.max(1, Math.round(alto))
  const total = 2 * (w + h)
  const punto = (x: number, y: number, recorrido: number) => ({ transform: `translate(${x}px, ${y}px)`, offset: recorrido / total })
  return {
    keyframes: [punto(0, 0, 0), punto(w, 0, w), punto(w, h, w + h), punto(0, h, 2 * w + h), punto(0, 0, total)],
    ms: Math.round(Math.min(HAZ_MAX_MS, Math.max(HAZ_MIN_MS, (total / HAZ_PX_S) * 1000)))
  }
}
