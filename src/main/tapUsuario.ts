// «/manual yo»: lo que TÚ haces en el navegador de kywai, para grabarlo (manualYo.ts). El navegador (browser.ts)
// avisa aquí de tus clics ANTES de que lleguen a la página (así la
// captura enseña dónde vas a pulsar), y de lo que escribes, las teclas y las direcciones que abres con la barra.
// Los clics, el texto y las teclas de los agentes NO pasan por aquí: solo los tuyos.
import type { BrowserModifier } from '@shared/browser'

export interface UserInputTap {
  /** Vas a pulsar en (x, y), en px CSS de la pestaña. El clic espera a que acabe (como mucho unos segundos). */
  pointer(x: number, y: number): Promise<void>
  /** Escribiste texto (ya llegó a la página). */
  text(t: string): void
  /** Pulsaste una tecla especial (Intro, Tab, Esc…; ya llegó a la página). */
  key(k: string, modifiers: BrowserModifier[]): void
  /** Abriste una dirección con la barra del navegador. */
  navigated(url: string): void
}

let tap: UserInputTap | null = null
/** Lo que espera como mucho un clic tuyo a que se haga su captura. */
export const TAP_MAX_MS = 4000

export function setUserInputTap(t: UserInputTap | null): void {
  tap = t
}

export function userInputTap(): UserInputTap | null {
  return tap
}

/** Avisa de un clic y espera a su captura, sin colgar nunca el clic (como mucho TAP_MAX_MS). */
export async function tapPointer(x: number, y: number): Promise<void> {
  const t = tap
  if (!t) return
  await Promise.race([t.pointer(x, y).catch(() => undefined), new Promise<void>((r) => setTimeout(r, TAP_MAX_MS))])
}

/** Avisos que no esperan (texto, teclas, direcciones): un fallo aquí nunca rompe lo que haces en la página. */
export function tapSafe(fn: (t: UserInputTap) => void): void {
  const t = tap
  if (!t) return
  try {
    fn(t)
  } catch {
    /* grabar no puede romper el navegador */
  }
}
