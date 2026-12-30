// Detalles finos de interfaz (18 dic 2026, el equipo, por el vídeo «10 consejos de UI/UX»): confirmar con un pulso, ampliar
// el mismo elemento, tirar más allá del borde y que vuelva. Todo respeta el modo tranquilo y «Reducir movimiento»
// (lib/motion.ts): sin desplazamientos, como mucho un fundido.

import { calm, reducedMotion, SPRING } from './motion'

/**
 * Pulso de «hecho» (consejo 1): el botón late una vez y suelta un aro verde (--live) que se abre y se apaga
 * (styles/motion.css, [data-pulse-ok]). Para guardar, copiar, enviar… cuando sale bien.
 */
export function pulseOk(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement) || reducedMotion()) return
  el.removeAttribute('data-pulse-ok')
  void el.offsetWidth // reinicia la animación si ya estaba latiendo
  el.setAttribute('data-pulse-ok', '')
  window.setTimeout(() => el.removeAttribute('data-pulse-ok'), PULSE_MS)
}

export const PULSE_MS = 700

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } }

/** Si este navegador sabe pasar de un estado a otro con una transición de vista (y se puede mover algo). */
export function canMorph(): boolean {
  return typeof document !== 'undefined' && typeof (document as ViewTransitionDoc).startViewTransition === 'function' && !calm()
}

/**
 * Ampliar el mismo elemento (consejo 2): lo que pulsas crece hasta su vista grande (y al cerrar vuelve a su sitio)
 * en vez de desaparecer y salir otro. `from` es el elemento pequeño; `update` cambia el estado (con flushSync si es
 * React) y pinta el grande, que debe llevar `view-transition-name: <name>` (styles/motion.css le da el muelle).
 * Sin transiciones de vista (o en modo tranquilo) solo hace `update`.
 */
export function morph(from: Element | null | undefined, name: string, update: () => void): void {
  if (!canMorph() || !(from instanceof HTMLElement)) {
    update()
    return
  }
  from.style.setProperty('view-transition-name', name)
  try {
    ;(document as ViewTransitionDoc).startViewTransition!(() => {
      from.style.removeProperty('view-transition-name')
      update()
    })
  } catch {
    from.style.removeProperty('view-transition-name')
    update()
  }
}

/**
 * El camino de vuelta de `morph`: el grande (con `view-transition-name: <name>`) se encoge hasta `to`, el pequeño.
 * `update` lo cierra.
 */
export function morphBack(to: () => Element | null | undefined, name: string, update: () => void): void {
  if (!canMorph()) {
    update()
    return
  }
  try {
    const vt = (document as ViewTransitionDoc).startViewTransition!(() => {
      update()
      const el = to()
      if (el instanceof HTMLElement) el.style.setProperty('view-transition-name', name)
    })
    void vt.finished.finally(() => {
      const el = to()
      if (el instanceof HTMLElement) el.style.removeProperty('view-transition-name')
    })
  } catch {
    update()
  }
}

/**
 * Cuánto se ve que se estira al tirar `pull` px más allá del borde de algo de `size` px (consejo 4, la curva de las
 * listas del iPhone): al principio casi lo mismo y cada vez menos; nunca pasa de `size * 0.55`.
 */
export function rubber(pull: number, size: number, c = 0.55): number {
  if (pull <= 0 || size <= 0) return 0
  return (1 - 1 / ((pull * c) / size + 1)) * size
}

/** En el Mac y en el iPhone el sistema ya estira las listas al llegar al borde: no hace falta hacerlo dos veces. */
export function nativeRubberBand(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /Mac|iPhone|iPad|iPod/.test(ua) || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Lo que estira y suelta una lista concreta (una por contenedor). */
export interface RubberBand {
  /** Un paso de rueda: true si lo ha usado para estirar (está en el borde o ya estirado). */
  wheel(deltaY: number): boolean
  /** Si ahora mismo está estirada. */
  pulled(): boolean
  stop(): void
}

/** Estira el contenido (`content`) de `scroller` al empujar más allá de su borde y lo suelta con muelle. */
export function rubberBand(scroller: HTMLElement, content: HTMLElement | HTMLElement[]): RubberBand {
  const parts = Array.isArray(content) ? content : [content]
  const set = (v: string): void => {
    for (const el of parts) el.style.transform = v
  }
  let pull = 0 // px de gesto acumulados más allá del borde (+ arriba, − abajo)
  let timer = 0
  const paint = (): void => {
    const d = Math.sign(pull) * rubber(Math.abs(pull), scroller.clientHeight || 600, 0.35)
    set(d ? `translateY(${d.toFixed(1)}px)` : '')
  }
  let backs: Animation[] = []
  const release = (): void => {
    if (!pull) return
    const from = parts[0]?.style.transform
    pull = 0
    set('')
    if (from) backs = parts.filter((el) => typeof el.animate === 'function').map((el) => el.animate([{ transform: from }, { transform: 'none' }], { duration: SPRING.ms, easing: SPRING.easing }))
  }
  return {
    wheel(deltaY) {
      const atTop = scroller.scrollTop <= 0
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
      if (!pull && !(atTop && deltaY < 0) && !(atBottom && deltaY > 0)) return false
      for (const a of backs) a.cancel()
      backs = []
      const next = pull - deltaY
      // Si el gesto vuelve hacia dentro, primero se recoge lo estirado y luego ya desplaza.
      pull = (pull > 0 && next < 0) || (pull < 0 && next > 0) ? 0 : next
      paint()
      window.clearTimeout(timer)
      timer = window.setTimeout(release, 110)
      return true
    },
    pulled: () => pull !== 0,
    stop() {
      window.clearTimeout(timer)
      for (const a of backs) a.cancel()
      pull = 0
      set('')
    }
  }
}

/** Si la rueda sirve para estirar: vertical, en píxeles, sin Ctrl (zoom) y fuera del modo tranquilo. */
export function rubberWheel(e: WheelEvent): boolean {
  return !e.ctrlKey && !calm() && e.deltaMode === 0 && Math.abs(e.deltaY) > Math.abs(e.deltaX)
}

/**
 * Tirar más allá del borde (consejo 4) en una lista concreta. Devuelve la función que lo quita. (Para toda la app lo
 * hace startDetalles, en lib/detallesGlobales.ts.)
 */
export function attachRubberBand(scroller: HTMLElement, content: HTMLElement): () => void {
  if (nativeRubberBand()) return () => undefined
  const band = rubberBand(scroller, content)
  const onWheel = (e: WheelEvent): void => {
    if (rubberWheel(e)) band.wheel(e.deltaY)
  }
  scroller.addEventListener('wheel', onWheel, { passive: true })
  return () => {
    scroller.removeEventListener('wheel', onWheel)
    band.stop()
  }
}

/**
 * Descubrir con máscara (consejo 5): una imagen que acaba de cargar se descubre de arriba abajo con un borde suave
 * (styles/motion.css) en vez de solo fundirse. El <img> lleva `data-reveal` (sin pintar hasta que carga) y esto en su `ref`.
 */
export function revealImage(img: HTMLImageElement | null): void {
  if (!img || img.dataset.revealed !== undefined) return
  const go = (): void => {
    img.dataset.revealed = ''
  }
  if (img.complete) img.dataset.revealed = 'ya' // ya estaba (caché) o no se pudo cargar: sin animación
  else {
    img.addEventListener('load', go, { once: true })
    img.addEventListener('error', () => (img.dataset.revealed = 'ya'), { once: true })
  }
}
