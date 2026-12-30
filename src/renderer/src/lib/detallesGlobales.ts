// Los detalles finos de lib/detalles.ts en TODA la interfaz, sin tocar cada componente (18 dic 2026: «para todos
// los casos que apliquen, no solo para uno en concreto»). Se arranca una vez en start.tsx:
//
// - Iconos que cambian: cuando dentro de un botón un icono se cambia por otro (copiar → ✓, cargando → ✓, play →
//   pausa…), el viejo se va encogiendo y desenfocándose y el nuevo llega igual pero al revés. Si el nuevo es un ✓, el
//   botón late con el aro verde de «hecho».
// - Estirar al llegar al borde: cualquier lista que se desplaza con la rueda se estira un poco al pasarse y vuelve
//   (salvo en Mac e iPhone, que ya lo hacen, y en editores, terminales y el 3D).
// - Imágenes que se descubren con máscara la primera vez que se ven (no iconos ni avatares).
// - Ventanas que crecen desde lo que pulsaste para abrirlas.

import { nativeRubberBand, pulseOk, rubberBand, rubberWheel, type RubberBand } from './detalles'
import { calm, reducedMotion } from './motion'

const ICON = 'lucide'
const CHECKS = ['lucide-check', 'lucide-check-check', 'lucide-circle-check', 'lucide-circle-check-big', 'lucide-check-circle', 'lucide-badge-check']
/** Donde un ✓ es «elegido» (no «hecho»): ahí no late. */
const SELECTION = '[role^="menuitem"], [role="option"], [role="radio"], [role="checkbox"], [role="switch"], [role="tab"], [aria-pressed], [aria-selected]'

const isIcon = (n: Node): n is SVGElement => n instanceof SVGElement && n.classList.contains(ICON)
export const isCheckIcon = (el: Element): boolean => CHECKS.some((c) => el.classList.contains(c))

/** El nombre del icono de lucide (su clase lucide-xxx). */
function iconName(el: Element): string {
  for (const c of el.classList) if (c.startsWith('lucide-')) return c
  return ''
}

/** Un icono se cambió por otro en el mismo sitio: se cruzan (el viejo como copia inerte encima, que se va). */
export function crossIcons(added: SVGElement, removed: SVGElement): void {
  if (reducedMotion() || typeof added.animate !== 'function') return
  if (calm()) {
    added.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' })
    return
  }
  const from = { opacity: 0, transform: 'scale(0.3)', filter: 'blur(4px)' }
  const to = { opacity: 1, transform: 'none', filter: 'blur(0)' }
  added.animate([from, to], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  const r = added.getBoundingClientRect()
  if (!r.width || !r.height) return
  const ghost = removed.cloneNode(true) as SVGElement
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    pointerEvents: 'none',
    zIndex: '2147483000',
    color: getComputedStyle(added).color,
    animation: 'none'
  })
  document.body.appendChild(ghost)
  ghost.animate([to, from], { duration: 150, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.then(
    () => ghost.remove(),
    () => ghost.remove()
  )
}

/** Los cambios de iconos dentro de botones (una tanda de cambios del DOM). */
export function handleIconSwaps(records: MutationRecord[]): void {
  const byParent = new Map<Node, { added?: SVGElement; removed?: SVGElement }>()
  for (const rec of records) {
    if (rec.type !== 'childList') continue
    const entry = byParent.get(rec.target) ?? {}
    for (const n of rec.addedNodes) if (isIcon(n)) entry.added = n
    for (const n of rec.removedNodes) if (isIcon(n)) entry.removed = n
    if (entry.added || entry.removed) byParent.set(rec.target, entry)
  }
  for (const { added, removed } of byParent.values()) {
    if (!added || !removed || !added.isConnected || iconName(added) === iconName(removed)) continue
    if (added.closest('.kw-swap, [data-no-swap]')) continue // IconSwap ya lo hace a mano
    const btn = added.closest('button, [role="button"], a[href]')
    if (!btn) continue
    crossIcons(added, removed)
    if (isCheckIcon(added) && !isCheckIcon(removed) && !btn.matches(SELECTION)) pulseOk(btn)
  }
}

// ---------- Estirar al llegar al borde ----------

const NO_RUBBER = 'textarea, input, select, [contenteditable="true"], canvas, .xterm, .monaco-editor, .cm-editor, [role="slider"], [data-no-rubber]'
const bands = new WeakMap<HTMLElement, { first: HTMLElement; count: number; band: RubberBand }>()

function scrollsY(el: Element): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) return false
  const o = getComputedStyle(el).overflowY
  return o === 'auto' || o === 'scroll' || o === 'overlay'
}

function canGo(el: Element, dy: number): boolean {
  return dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1
}

/** Un paso de rueda en cualquier parte: si la lista de debajo ya no puede ir más allá, se estira. */
export function onWheelAnywhere(e: WheelEvent): void {
  if (!rubberWheel(e) || !(e.target instanceof Element) || e.target.closest(NO_RUBBER)) return
  let inner: HTMLElement | null = null
  let outerCanGo = false
  for (let el: Element | null = e.target; el && el !== document.documentElement; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || !scrollsY(el)) continue
    if (!inner) inner = el
    else if (canGo(el, e.deltaY)) outerCanGo = true
  }
  if (!inner) return
  // Se mueven sus bloques de dentro (hasta 300; más sería una lista enorme sin virtualizar).
  const n = inner.childElementCount
  if (!n || n > 300) return
  const first = inner.firstElementChild as HTMLElement
  let held = bands.get(inner)
  if (held && (held.first !== first || held.count !== n)) {
    held.band.stop()
    held = undefined
  }
  // Si fuera hay otra lista que aún puede desplazarse, el gesto es suyo (salvo que esta ya estuviera estirada).
  if (outerCanGo && !held?.band.pulled()) return
  if (!held) {
    if (canGo(inner, e.deltaY)) return
    // Lo que va fijo o absoluto (botones flotantes) se queda; si algo ya se mueve con transform propio (listas
    // virtuales, animaciones), esa lista no se toca.
    const parts: HTMLElement[] = []
    for (const c of inner.children) {
      if (!(c instanceof HTMLElement)) continue
      const cs = getComputedStyle(c)
      if (cs.position === 'absolute' || cs.position === 'fixed') continue
      if (cs.transform !== 'none') return
      parts.push(c)
    }
    if (!parts.length) return
    held = { first, count: n, band: rubberBand(inner, parts) }
    bands.set(inner, held)
  }
  const band = held.band
  band.wheel(e.deltaY)
}

// ---------- Imágenes que se descubren ----------

const seen = new Set<string>()

/** Una imagen acaba de cargar: se descubre con máscara si es grande y es la primera vez que se ve en esta sesión. */
export function onImageLoad(img: HTMLImageElement): void {
  if (img.hasAttribute('data-reveal') || img.dataset.revealed !== undefined || img.closest('[data-no-reveal]')) return
  const src = img.currentSrc || img.src
  if (!src || seen.has(src)) return
  seen.add(src)
  if (img.clientWidth < 96 || img.clientHeight < 64) return
  img.dataset.revealed = ''
}

// ---------- Ventanas que crecen desde lo que pulsaste ----------

let lastDown = { x: 0, y: 0, at: Number.NEGATIVE_INFINITY }

/** Dónde y cuándo fue el último clic (lo apunta startDetalles). */
export function noteClick(x: number, y: number, at = performance.now()): void {
  lastDown = { x, y, at }
}

/** Una ventana recién puesta: si la abrió un clic de hace un momento, crece desde ese punto. */
export function growFromClick(dialog: HTMLElement, now = performance.now()): void {
  if (!(now - lastDown.at <= 700) || dialog.closest('[data-instant]') || dialog.dataset.ghost !== undefined) return
  const r = dialog.getBoundingClientRect()
  if (!r.width || !r.height) return
  const x = Math.min(Math.max(lastDown.x - r.left, 0), r.width)
  const y = Math.min(Math.max(lastDown.y - r.top, 0), r.height)
  dialog.style.transformOrigin = `${x.toFixed(0)}px ${y.toFixed(0)}px`
  dialog.dataset.fromClick = ''
}

let started = false

/** Arranca los detalles finos en toda la interfaz (una sola vez). */
export function startDetalles(): void {
  if (started || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  started = true
  new MutationObserver((records) => {
    handleIconSwaps(records)
    for (const rec of records)
      for (const n of rec.addedNodes) {
        if (!(n instanceof HTMLElement)) continue
        const sel = '[role="dialog"][aria-modal="true"]'
        const d = n.matches(sel) ? n : n.querySelector<HTMLElement>(sel)
        if (d) growFromClick(d)
      }
  }).observe(document.body, { childList: true, subtree: true })
  window.addEventListener(
    'pointerdown',
    (e) => {
      noteClick(e.clientX, e.clientY)
    },
    true
  )
  if (!nativeRubberBand()) document.addEventListener('wheel', onWheelAnywhere, { passive: true, capture: true })
  document.addEventListener(
    'load',
    (e) => {
      if (e.target instanceof HTMLImageElement) onImageLoad(e.target)
    },
    true
  )
}
