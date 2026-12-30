// Movimiento que hace que kywai «se sienta premium» (20 dic 2026, reel que trajo el equipo: «El movimiento hace que una
// interfaz se sienta premium», con cuatro técnicas; pidió aplicarlas en la web y en kywai donde lo merezcan). Igual que
// lib/transiciones.ts, se arranca una vez en start.tsx y funciona solo, sin tocar cada componente:
//
// 1. Fundido cruzado (crossfade): al cambiar de pestaña, lo viejo se desvanece mientras lo nuevo aparece; a mitad de
//    camino se ven los dos, así que el cambio no es un corte brusco. Vale para cualquier role="tablist" con su
//    role="tabpanel" (o data-crossfade) al lado.
// 2. Elemento compartido: al abrir algo de una lista que se sustituye por su detalle, su título viaja desde la tarjeta
//    hasta la cabecera (y al volver, de la cabecera a su fila), para que el ojo no pierda el hilo.
// 3. Ampliación tipo dock: en las barras de iconos (role="toolbar" o data-magnify) el icono bajo el ratón crece y sus
//    vecinos lo acompañan menos, según una campana (cuanto más cerca, más grande).
// 4. Desenfoque del entorno: en las listas de datos con data-focus-blur, al pasar el ratón por una fila las demás se
//    apagan y se desenfocan (solo CSS, en styles/motion.css).
//
// Para excluir algo: data-no-crossfade, data-no-shared, data-no-magnify. Con «Reducir movimiento» no se mueve nada;
// en modo tranquilo («Reducir efectos») solo queda el fundido, que no desplaza nada.

import { calm, reducedMotion, springEasing, springMs } from './motion'

const SOFT = { k: 220, c: 26 }
const animates = (el: Element): el is HTMLElement => el instanceof HTMLElement && typeof el.animate === 'function'
const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

// ---------- 1. Fundido cruzado (pestañas) ----------

const TABLIST = '[role="tablist"], [data-sweep]'
const PANEL = '[role="tabpanel"], [data-crossfade]'
const SELECT_ATTRS = ['aria-selected', 'aria-current', 'aria-pressed']
const TABLEISH = /^(TABLE|THEAD|TBODY|TFOOT|TR|COLGROUP|SELECT|OPTGROUP)$/
export const FADE_OUT_MS = 200
export const FADE_IN_MS = 240
const MAX_GHOST = 1500

/** El panel que enseña lo de la pestaña `tab`: el de aria-controls o el role="tabpanel" más cercano a su fila. */
export function panelFor(tab: HTMLElement): HTMLElement | null {
  const id = tab.getAttribute('aria-controls')
  const byId = id ? document.getElementById(id) : null
  if (byId) return byId
  const list = tab.closest<HTMLElement>(TABLIST)
  let up: HTMLElement | null = list?.parentElement ?? null
  for (let i = 0; up && i < 4; i++, up = up.parentElement) {
    for (const p of up.querySelectorAll<HTMLElement>(PANEL)) if (!p.contains(list) && !list?.contains(p)) return p
  }
  return null
}

/** Dónde mirar los cambios de una pestaña: su panel o, si la vista no marca ninguno, la ventana o sección que la
 *  contiene (sin contar la propia fila de pestañas). */
export function scopeFor(tab: HTMLElement): HTMLElement | null {
  return panelFor(tab) ?? tab.closest<HTMLElement>(TABLIST)?.parentElement?.closest<HTMLElement>('[role="dialog"], section, main, [data-crossfade-scope]') ?? null
}

let lastSwitch: { panel: HTMLElement; at: number } | null = null

/** Las pestañas que acaban de encenderse en esta tanda de cambios. */
function switchedTabs(records: MutationRecord[]): HTMLElement[] {
  const on: HTMLElement[] = []
  for (const rec of records) {
    if (rec.type !== 'attributes' || !rec.attributeName || !SELECT_ATTRS.includes(rec.attributeName)) continue
    const el = rec.target
    if (!(el instanceof HTMLElement) || !el.parentElement?.closest(TABLIST)) continue
    const val = el.getAttribute(rec.attributeName)
    const isOn = (v: string | null): boolean => v !== null && v !== 'false' && (rec.attributeName === 'aria-current' || v === 'true')
    if (!isOn(rec.oldValue) && isOn(val)) on.push(el)
  }
  return on
}

/** Copia inerte de lo que se fue, encima de donde estaba, para que se desvanezca mientras lo nuevo aparece. */
export function crossfade(target: HTMLElement, removed: Element[], added: Element[]): HTMLElement | null {
  if (reducedMotion() || TABLEISH.test(target.tagName) || target.closest('[data-no-crossfade]')) return null
  const easeIn = 'cubic-bezier(0.2, 0, 0, 1)'
  for (const n of added) {
    if (animates(n) && !n.hasAttribute('data-xfade-ghost')) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN_MS, easing: easeIn, fill: 'backwards' })
  }
  const old = removed.filter((n): n is HTMLElement => n instanceof HTMLElement && !n.hasAttribute('data-xfade-ghost'))
  // Una vista enorme no se copia (sería más lento que el propio cambio): entonces solo aparece lo nuevo.
  const size = old.reduce((acc, n) => acc + 1 + n.getElementsByTagName('*').length, 0)
  if (!old.length || size > MAX_GHOST || typeof target.animate !== 'function') return null
  const cs = getComputedStyle(target)
  const padL = parseFloat(cs.paddingLeft) || 0
  const padR = parseFloat(cs.paddingRight) || 0
  const padT = parseFloat(cs.paddingTop) || 0
  const ghost = document.createElement('div')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('inert', '')
  ghost.dataset.xfadeGhost = ''
  for (const n of old) {
    const c = n.cloneNode(true) as HTMLElement
    for (const x of [c, ...c.querySelectorAll<HTMLElement>('[id], [data-stagger], [data-reflow], [data-badge]')]) {
      x.removeAttribute('id')
      x.removeAttribute('data-stagger')
      x.removeAttribute('data-reflow')
      x.removeAttribute('data-badge')
    }
    ghost.appendChild(c)
  }
  const prevPos = target.style.position
  if (cs.position === 'static') target.style.position = 'relative'
  Object.assign(ghost.style, {
    position: 'absolute',
    left: `${padL}px`,
    top: `${padT}px`,
    width: `${Math.max(0, target.clientWidth - padL - padR)}px`,
    maxHeight: `${Math.max(0, target.clientHeight - padT)}px`,
    overflow: 'hidden',
    margin: '0',
    pointerEvents: 'none',
    zIndex: '1'
  })
  target.appendChild(ghost)
  const end = (): void => {
    ghost.remove()
    target.style.position = prevPos
  }
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_OUT_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.then(end, end)
  return ghost
}

function handleCrossfades(records: MutationRecord[], now = performance.now()): void {
  const panels = new Set<HTMLElement>()
  for (const tab of switchedTabs(records)) {
    const p = scopeFor(tab)
    if (p) panels.add(p)
  }
  if (!panels.size && lastSwitch && now - lastSwitch.at < 150 && lastSwitch.panel.isConnected) panels.add(lastSwitch.panel)
  if (!panels.size) return
  for (const p of panels) lastSwitch = { panel: p, at: now }
  // Por cada sitio donde se cambió contenido dentro del panel: lo que se fue y lo que llegó.
  const swaps = new Map<HTMLElement, { removed: Element[]; added: Element[] }>()
  for (const rec of records) {
    if (rec.type !== 'childList' || !(rec.target instanceof HTMLElement)) continue
    const t = rec.target
    if (t.closest('[data-xfade-ghost], [data-ghost]') || t.closest(TABLIST)) continue
    const inPanel = [...panels].some((p) => p.contains(t) || [...rec.addedNodes].some((n) => n.contains(p)))
    if (!inPanel) continue
    const s = swaps.get(t) ?? { removed: [], added: [] }
    for (const n of rec.removedNodes) if (n instanceof Element && !n.isConnected) s.removed.push(n)
    for (const n of rec.addedNodes) if (n instanceof Element && n.isConnected) s.added.push(n)
    swaps.set(t, s)
  }
  // Solo el sitio más alto de cada cambio (lo de dentro ya va con él).
  const targets = [...swaps.keys()]
  for (const [t, s] of swaps) {
    if (!s.removed.length || !s.added.length) continue
    if (targets.some((o) => o !== t && o.contains(t) && swaps.get(o)?.removed.length)) continue
    crossfade(t, s.removed, s.added)
  }
}

// ---------- 2. Elemento compartido (el título viaja) ----------

interface Title {
  text: string
  rect: DOMRect
  font: number
  el: Element
}
const SOURCE = 'button, a[href], [role="button"], [role="option"], [role="link"], [role="row"], [role="gridcell"], li'
const HEADINGS = 'h1, h2, h3, h4, [role="heading"], [data-shared-title]'
const NO_SHARED = '[data-no-shared], input, textarea, select, [contenteditable="true"], canvas, .xterm'
export const SHARED_WINDOW_MS = 700
let pending: { at: number; titles: Title[]; source: Element } | null = null

/** Elementos con texto propio (sin hijos con más texto), cortos: lo que puede ser un título. */
function leafTitles(root: Element, max = 4): Element[] {
  const out: Element[] = []
  const walk = (el: Element): void => {
    if (out.length >= max) return
    const kids = [...el.children].filter((c) => norm(c.textContent))
    if (!kids.length) {
      const txt = norm(el.textContent)
      if (txt.length >= 2 && txt.length <= 80) out.push(el)
      return
    }
    for (const k of kids) walk(k)
  }
  walk(root)
  return out
}

function measure(el: Element): Title | null {
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  return { text: norm(el.textContent), rect, font: parseFloat(getComputedStyle(el).fontSize) || rect.height, el }
}

/** Antes del clic: apunta dónde están los títulos de lo pulsado (ida) y las cabeceras de su vista (vuelta). */
export function snapshotShared(target: EventTarget | null, now = performance.now()): void {
  pending = null
  if (calm() || !(target instanceof Element) || target.closest(NO_SHARED)) return
  const source = target.closest(SOURCE)
  if (!source) return
  const titles: Title[] = []
  for (const el of leafTitles(source)) {
    const m = measure(el)
    if (m) titles.push(m)
  }
  const view = source.closest('[role="dialog"], section, main, aside') ?? document.body
  for (const h of [...view.querySelectorAll(HEADINGS)].slice(0, 6)) {
    const m = measure(h)
    if (m && m.text.length >= 2 && m.text.length <= 80) titles.push(m)
  }
  if (titles.length) pending = { at: now, titles, source }
}

/** Lleva `el` desde donde estaba el título `from` hasta su sitio (FLIP). */
export function flyTitle(el: HTMLElement, from: Title): Animation | null {
  if (typeof el.animate !== 'function' || getComputedStyle(el).display === 'inline') return null
  const to = el.getBoundingClientRect()
  if (!to.width || !to.height) return null
  const dx = from.rect.left - to.left
  const dy = from.rect.top - to.top
  const font = parseFloat(getComputedStyle(el).fontSize) || to.height
  const s = Math.min(3, Math.max(0.33, from.font / font))
  if (Math.abs(dx) < 4 && Math.abs(dy) < 4 && Math.abs(s - 1) < 0.05) return null
  return el.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }], {
    duration: springMs(SOFT.k, SOFT.c),
    easing: springEasing(SOFT.k, SOFT.c)
  })
}

function handleShared(records: MutationRecord[], now = performance.now()): void {
  if (!pending) return
  if (now - pending.at > SHARED_WINDOW_MS) {
    pending = null
    return
  }
  // Solo cuando la vista se sustituye (lo pulsado ya no está): si la lista sigue ahí, no es «abrir su detalle».
  if (pending.source.isConnected) return
  const added: Element[] = []
  for (const rec of records) {
    if (rec.type !== 'childList') continue
    for (const n of rec.addedNodes) if (n instanceof Element && n.isConnected && !n.closest('[data-xfade-ghost], [data-no-shared]')) added.push(n)
  }
  if (!added.length) return
  const wanted = new Map(pending.titles.map((t) => [t.text, t]))
  const tryEl = (el: Element): boolean => {
    const from = wanted.get(norm(el.textContent))
    if (!from || from.el === el || !(el instanceof HTMLElement)) return false
    return !!flyTitle(el, from)
  }
  for (const n of added) {
    const heads = [...(n.matches(HEADINGS) ? [n] : []), ...n.querySelectorAll(HEADINGS)]
    for (const h of heads) {
      if (tryEl(h)) {
        pending = null
        return
      }
    }
  }
  // Vuelta: el título reaparece como texto de una fila (subárbol pequeño, para no recorrer media app).
  for (const n of added) {
    if (n.getElementsByTagName('*').length > 400) continue
    for (const leaf of leafTitles(n, 60)) {
      if (tryEl(leaf)) {
        pending = null
        return
      }
    }
  }
}

// ---------- 3. Ampliación tipo dock (barras de iconos) ----------

const MAG_HOST = '[role="toolbar"], [data-magnify]'
const MAG_ITEM = 'button, a[href], [role="button"], [role="radio"], [role="tab"]'
export const MAG_MAX = 0.35 // lo que crece de más el icono justo debajo del ratón (×1,35)
let magHost: HTMLElement | null = null
let magItems: { el: HTMLElement; c: number; size: number }[] = []
let magFrame = 0
let lastPoint = { x: 0, y: 0 }

/** Escala por cercanía: una campana (gaussiana) centrada en el ratón; `size` es el tamaño de un icono. */
export function magnifyScale(distance: number, size: number, max = MAG_MAX): number {
  const sigma = Math.max(8, size * 1.1)
  return 1 + max * Math.exp(-(distance * distance) / (2 * sigma * sigma))
}

/** Los botones de icono de la barra (cuadrados: si llevan texto al lado, no es un dock). */
export function magnifyItems(host: HTMLElement): HTMLElement[] {
  const items = [...host.querySelectorAll<HTMLElement>(MAG_ITEM)].filter((b) => {
    if (b.closest(MAG_HOST) !== host || b.closest('[data-no-magnify]')) return false
    const r = b.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && Math.abs(r.width - r.height) <= Math.max(r.width, r.height) * 0.35
  })
  return items.length >= 4 ? items : []
}

function vertical(host: HTMLElement): boolean {
  const r = host.getBoundingClientRect()
  return r.height > r.width
}

function clearMagnify(): void {
  for (const { el } of magItems) {
    el.style.setProperty('--mag', '1')
    const done = (): void => {
      if (el.style.getPropertyValue('--mag') === '1') {
        el.style.removeProperty('--mag')
        el.removeAttribute('data-mag')
      }
    }
    window.setTimeout(done, 180)
  }
  magItems = []
  magHost = null
}

function paintMagnify(): void {
  magFrame = 0
  if (!magHost) return
  const v = vertical(magHost)
  const p = v ? lastPoint.y : lastPoint.x
  for (const it of magItems) it.el.style.setProperty('--mag', magnifyScale(Math.abs(p - it.c), it.size).toFixed(3))
}

function onMagnifyMove(e: PointerEvent): void {
  if (e.pointerType !== 'mouse') return
  const host = e.target instanceof Element ? e.target.closest<HTMLElement>(MAG_HOST) : null
  if (host !== magHost) {
    if (magHost) clearMagnify()
    if (!host || calm() || host.closest('[data-no-magnify]')) return
    const items = magnifyItems(host)
    if (!items.length) return
    const v = vertical(host)
    magHost = host
    magItems = items.map((el) => {
      const r = el.getBoundingClientRect()
      el.setAttribute('data-mag', '')
      return { el, c: v ? r.top + r.height / 2 : r.left + r.width / 2, size: v ? r.height : r.width }
    })
  }
  lastPoint = { x: e.clientX, y: e.clientY }
  if (!magFrame) magFrame = requestAnimationFrame(paintMagnify)
}

// ---------- Arranque ----------

let started = false

export function handleMutations(records: MutationRecord[]): void {
  handleCrossfades(records)
  handleShared(records)
}

/** Arranca los cuatro movimientos en toda la interfaz (una sola vez). */
export function startMovimientoPremium(): void {
  if (started || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  started = true
  new MutationObserver((r) => handleMutations(r)).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: SELECT_ATTRS
  })
  // Antes de que React cambie nada (captura en window).
  window.addEventListener('click', (e) => snapshotShared(e.target), true)
  window.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && snapshotShared(e.target), true)
  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('pointermove', onMagnifyMove, { passive: true })
    document.addEventListener('pointerleave', () => magHost && clearMagnify())
    document.addEventListener('scroll', () => magHost && clearMagnify(), { passive: true, capture: true })
  }
}
