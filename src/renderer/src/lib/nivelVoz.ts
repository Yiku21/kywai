// El nivel de la voz (0…1) para dibujarlo: lo normal al hablar da para ver movimiento y un grito no se sale.

/** De nivel medido a fuerza del dibujo: por debajo de `RUIDO`, nada; el resto, más sensible a lo flojo. */
const RUIDO = 0.02

export function fuerzaVoz(nivel: number): number {
  if (!Number.isFinite(nivel)) return 0
  const v = Math.min(1, Math.max(0, (nivel - RUIDO) / (1 - RUIDO)))
  return v ** 0.75
}

/** Sube deprisa y baja despacio, como el brillo de una voz: sin saltos aunque el nivel llegue a trozos. */
export function sigueNivel(actual: number, meta: number, dt: number): number {
  const s = meta > actual ? 0.06 : 0.14
  return actual + (meta - actual) * (1 - Math.exp(-Math.max(0, dt) / s))
}
