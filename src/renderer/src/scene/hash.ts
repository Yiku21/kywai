// Utilidades sin three que también usa lo que se carga al abrir la app (etiquetas, personalidad de los agentes).

/** Hash estable de un texto a [0, 1). Sirve para desfases por agente. */
export function hash01(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 100000) / 100000
}
