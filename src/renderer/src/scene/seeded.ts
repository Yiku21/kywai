// Números «al azar» que salen siempre iguales con la misma semilla (mulberry32): el decorado de cada tema se
// coloca igual cada vez que se abre. Lo usan varias piezas del espacio 3D (antes cada una tenía su copia).
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
