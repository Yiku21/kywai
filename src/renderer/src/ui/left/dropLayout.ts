// Los adjuntos como gotas: cada archivo es una gota dentro de la burbuja junto al cuadro de escribir. Su área es
// proporcional a lo que pesa, así que se ve lo cargado que va el mensaje sin leer ningún número. Aquí va la parte de
// cálculo (sin React), para poder probarla.

/** Lo más que puede pesar un adjunto (el motor salta los que pasan de aquí; ver MAX_ATTACHMENT_BYTES en projects.ts). */
export const MAX_ATTACHMENT_BYTES = 500 * 1024 * 1024
/** Lo que llena la burbuja entera: un mensaje que pasa de aquí ya tarda en enviarse (sobre todo a kywai Cloud). */
export const DROPS_CAPACITY = 100 * 1024 * 1024
/** Los colores de las gotas del logo, por turno. */
export const DROP_COLORS = ['#207EFE', '#FE7C13', '#08BA7D']

export interface Drop {
  key: string
  x: number
  y: number
  r: number
  color: string
  /** Pesa más de lo que admite el motor: no se enviará. */
  tooBig: boolean
}

export interface DropsLayout {
  drops: Drop[]
  /** De 0 a 1 (o más): cuánto de la burbuja ocupa lo adjuntado. */
  fill: number
}

/**
 * Coloca las gotas dentro de un círculo de radio `R` (centro en 0,0): caen hacia abajo, no se salen y se apartan unas
 * de otras dejando que se toquen un poco (así se «funden» con el filtro líquido). Siempre da lo mismo para lo mismo.
 */
export function layoutDrops(items: { key: string; bytes: number | null }[], R: number): DropsLayout {
  const total = items.reduce((a, i) => a + Math.min(i.bytes ?? 0, MAX_ATTACHMENT_BYTES), 0)
  const fill = total / DROPS_CAPACITY
  // Cuando no cabe todo, las gotas se encogen juntas (la burbuja ya se ve llena).
  const squeeze = fill > 0.9 ? Math.sqrt(0.9 / fill) : 1
  const minR = Math.max(2.5, R * 0.22)
  const drops: Drop[] = items.map((it, i) => {
    const bytes = it.bytes ?? 0
    const r = Math.max(minR, R * 0.95 * Math.sqrt(Math.min(bytes, DROPS_CAPACITY) / DROPS_CAPACITY) * squeeze)
    // Punto de partida: repartidas de izquierda a derecha, arriba (como si acabaran de caer).
    const n = items.length
    const x = n === 1 ? 0 : (i / (n - 1) - 0.5) * R * 0.9
    const big = bytes > MAX_ATTACHMENT_BYTES
    return { key: it.key, x, y: -R * 0.3 + (r / R) * R * 0.6, r: big ? R * 0.8 : Math.min(r, R * 0.92), color: DROP_COLORS[i % DROP_COLORS.length], tooBig: big }
  })
  for (let step = 0; step < 80; step++) {
    // Gravedad suave.
    for (const d of drops) d.y += R * 0.04
    // Que no se pisen demasiado (se dejan tocar un 15 %).
    for (let a = 0; a < drops.length; a++)
      for (let b = a + 1; b < drops.length; b++) {
        const p = drops[a]
        const q = drops[b]
        let dx = q.x - p.x
        let dy = q.y - p.y
        let dist = Math.hypot(dx, dy)
        if (dist < 1e-6) {
          dx = 1
          dy = 0
          dist = 1
        }
        const want = (p.r + q.r) * 0.85
        if (dist >= want) continue
        const push = (want - dist) / 2
        const ux = dx / dist
        const uy = dy / dist
        p.x -= ux * push
        p.y -= uy * push
        q.x += ux * push
        q.y += uy * push
      }
    // Dentro de la burbuja.
    for (const d of drops) {
      const room = Math.max(0, R - d.r)
      const dist = Math.hypot(d.x, d.y)
      if (dist > room) {
        d.x = (d.x / dist) * room
        d.y = (d.y / dist) * room
      }
    }
  }
  for (const d of drops) {
    d.x = Math.round(d.x * 10) / 10
    d.y = Math.round(d.y * 10) / 10
    d.r = Math.round(d.r * 10) / 10
  }
  return { drops, fill }
}

/** «12 MB», «850 KB»… para el texto de ayuda (la burbuja no enseña números). */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
