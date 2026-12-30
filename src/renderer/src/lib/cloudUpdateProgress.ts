import type { PendingUpdate } from '@shared/types'

/**
 * La barra de «Actualizar ahora» en kywai Cloud (1.30.30). El equipo pidió (24 nov 2026) ver cuánto falta en vez de solo
 * «se actualiza en un par de minutos».
 *
 * Los pasos son los reales: el servidor los deja en el aviso de la carpeta de datos (ver cloudBusy.ts) y la app los mira
 * cada 3 s tras pulsar el botón. Dentro de cada paso la barra avanza con el tiempo que suele tardar. Desde el 26 nov 2026
 * (medido en el servidor: espera 3-17 s, parada 1-2 s, arranque 3 s) una actualización dura unos 10-25 s: el servidor ya
 * no copia los datos del espacio (la copia de seguridad es la de cada noche) y atiende el botón cada pocos segundos.
 * Se estima 1 minuto en total (15 + 10 + 35 s, a propósito por encima de lo medido, que son 10-25 s: El equipo pidió ver «1 minuto», 26 nov 2026). Antes los números eran de 150 + 45 + 45 s y la barra decía «Unos 4 min» para algo que tardaba segundos.
 *   0. Pedido: hasta que el vigilante del servidor lo atiende (unos segundos).
 *   1. Guardando tus datos: la app prepara el cierre.
 *   2. Reiniciando: se para la app (tiene hasta 2 min para guardar, casi siempre segundos) y arranca la versión nueva. Al
 *      volver, la página se recarga sola.
 */
export const UPDATE_STEPS = [
  { label: 'Pedido enviado', from: 3, to: 25, seconds: 15 },
  { label: 'Guardando tus datos', from: 25, to: 65, seconds: 10 },
  { label: 'Reiniciando', from: 65, to: 95, seconds: 35 }
] as const

export interface UpdateProgress {
  step: number
  pct: number
  /** Segundos que faltan según lo que suele tardar (nunca menos de 5 mientras no haya terminado). */
  secondsLeft: number
}

export function cloudUpdateProgress(p: PendingUpdate | null | undefined, now: number): UpdateProgress | null {
  if (!p?.pending || !p.cloud || typeof p.pedido !== 'number') return null
  const step = p.paso === 'reiniciando' ? 2 : p.paso === 'copiando' ? 1 : 0
  const since = step === 0 ? p.pedido : (p.pasoDesde ?? now)
  const info = UPDATE_STEPS[step]
  const elapsed = Math.max(0, (now - since) / 1000)
  // Avanza deprisa al principio y frena al acercarse al final del paso: nunca se pasa ni se queda clavada.
  const share = 1 - Math.exp(-elapsed / (info.seconds / 2))
  const pct = info.from + (info.to - info.from) * share
  const later = UPDATE_STEPS.slice(step + 1).reduce((sum, st) => sum + st.seconds, 0)
  const secondsLeft = Math.max(5, Math.round(Math.max(0, info.seconds - elapsed) + later))
  return { step, pct: Math.round(pct * 10) / 10, secondsLeft }
}

/**
 * La barra sale nada más pulsar (1.30.48): si el proceso de la app aún no ha apuntado cuándo se pidió, vale la hora del
 * clic. Lo que diga el proceso manda, porque también lo sabe tras recargar la página.
 */
export function withAskedAt(p: PendingUpdate, askedAt: number | null | undefined): PendingUpdate {
  if (typeof p.pedido === 'number' || typeof askedAt !== 'number') return p
  return { ...p, pedido: askedAt }
}
