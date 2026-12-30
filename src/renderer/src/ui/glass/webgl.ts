// ¿Puede este equipo dibujar con WebGL? Lo piden el fondo y el orbe de cristal: sin WebGL se quedan en su alternativa
// (un degradado fijo con los colores de kywai o las gotas del logo de siempre). Se mira una sola vez.
let cached: boolean | undefined

export function canWebGL(): boolean {
  if (cached !== undefined) return cached
  try {
    const c = document.createElement('canvas')
    cached = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    cached = false
  }
  return cached
}

/** El usuario pidió menos movimiento en su sistema. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
