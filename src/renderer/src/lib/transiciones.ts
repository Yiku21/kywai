// Transiciones que hacen que kywai «se sienta caro» (19 dic 2026, reel del equipo «AI builds it fast. These 10 transitions
// make it feel expensive»; pidió aplicarlas en toda la interfaz donde lo merecen). Igual que lib/detallesGlobales.ts,
// se arrancan una vez en start.tsx y funcionan solas, sin tocar cada componente:
//
// - Subrayado que se desliza: en cualquier fila de pestañas (role="tablist" o data-sweep), lo que marca la elegida
//   (fondo, sombra o raya) viaja de la pestaña vieja a la nueva en vez de apagarse en una y encenderse en otra.
// - Reordenar al filtrar: en las cuadrículas con data-reflow (Tienda, Galería, Memoria), al buscar, filtrar u ordenar
//   cada tarjeta se desliza a su nuevo sitio; las nuevas aparecen y las que sobran se desvanecen.
// - Aparecer en cascada: los elementos de una lista con data-stagger suben y aparecen uno detrás de otro la primera
//   vez que entran en pantalla.
// - Insignia que salta: los contadores (u.count, data-badge) entran con un pequeño rebote y laten al cambiar el número.
// - Borde con luz: al pasar el ratón por una tarjeta que se puede pulsar, una luz del color de acento recorre su borde
//   siguiendo el cursor (solo con ratón).
// - Acordeón que se desliza: lo que aparece debajo de un botón con aria-expanded crece desde 0 y lo de debajo baja con
//   él; al plegarlo se recoge (los <details> y Collapse ya lo hacían por su cuenta).
// - Cabecera que se encoge: en las ventanas, la cabecera se queda arriba y se compacta al desplazarse (el CSS está en
//   header/RemoteAccess.module.css; aquí solo se marca data-scrolled).
//
// Para excluir algo: data-no-sweep, data-no-spotlight, data-no-fold. En modo tranquilo («Reducir efectos») y con
// «Reducir movimiento» no se mueve nada.

import u from '@/ui/common/ui.module.css'
import r from '@/ui/header/RemoteAccess.module.css'
import { calm, reducedMotion, springEasing, springMs } from './motion'

const SPRING = { k: 380, c: 30 } // rápido y casi sin rebote: lo que se usa a diario
const BOUNCY = { k: 300, c: 17 } // lo que «salta» (insignias)
const SOFT = { k: 220, c: 26 } // bloques grandes que crecen

function curve(s: { k: number; c: number }): {
  easing: string
  duration: number
} {
  return { easing: springEasing(s.k, s.c), duration: springMs(s.k, s.c) }
}

const animates = (el: Element): el is HTMLElement => el instanceof HTMLElement && typeof el.animate === 'function'
const opaque = (color: string): boolean => !!color && color !== 'transparent' && !/rgba?\([^)]*,\s*0\)$/.test(color) && !/\/\s*0\)$/.test(color)

// ---------- Subrayado que se desliza (pestañas) ----------

const SWEEP_HOST = '[role="tablist"], [data-sweep]'
const SELECT_ATTRS = ['aria-selected', 'aria-current', 'aria-pressed']
const sweeping = new WeakMap<Element, () => void>()

function isOn(attr: string, value: string | null): boolean {
  if (value === null || value === 'false') return false
  return attr === 'aria-current' ? true : value === 'true'
}

/** Lo que marca a la pestaña elegida y no a las demás (fondo, imagen, sombra, borde), para que viaje entre ellas. */
export function selectedLook(on: CSSStyleDeclaration, off: CSSStyleDeclaration): Partial<CSSStyleDeclaration> | null {
  const look: Partial<CSSStyleDeclaration> = {}
  if (opaque(on.backgroundColor) && on.backgroundColor !== off.backgroundColor) look.backgroundColor = on.backgroundColor
  if (on.backgroundImage && on.backgroundImage !== 'none' && on.backgroundImage !== off.backgroundImage) look.backgroundImage = on.backgroundImage
  if (on.boxShadow && on.boxShadow !== 'none' && on.boxShadow !== off.boxShadow) look.boxShadow = on.boxShadow
  const sides = ['Top', 'Right', 'Bottom', 'Left'] as const
  for (const side of sides) {
    const w = on[`border${side}Width`]
    const c = on[`border${side}Color`]
    if (parseFloat(w) > 0 && opaque(c) && (c !== off[`border${side}Color`] || w !== off[`border${side}Width`])) {
      look[`border${side}Width`] = w
      look[`border${side}Style`] = on[`border${side}Style`]
      look[`border${side}Color`] = c
    }
  }
  if (!Object.keys(look).length) return null
  look.borderRadius = on.borderRadius
  return look
}

/** Quita la transición de CSS de `el` durante este cambio (para que no se funda a la vez que viaja la pieza). */
function noTransition(el: HTMLElement): () => void {
  const prev = el.style.transition
  el.style.transition = 'none'
  return () => {
    void getComputedStyle(el).backgroundColor
    el.style.transition = prev
  }
}

/** Mueve la marca de la pestaña `from` a la `to` dentro de su fila. */
export function sweep(host: HTMLElement, from: HTMLElement, to: HTMLElement): HTMLElement | null {
  if (calm() || !animates(to) || host.closest('[data-no-sweep]')) return null
  sweeping.get(host)?.()
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  if (!a.width || !b.width || !a.height || !b.height) return null
  const look = selectedLook(getComputedStyle(to), getComputedStyle(from))
  if (!look) return null
  const restoreFrom = noTransition(from)
  const restoreTo = noTransition(to)
  to.dataset.sweeping = ''
  const hs = getComputedStyle(host)
  const prev = {
    position: host.style.position,
    isolation: host.style.isolation
  }
  if (hs.position === 'static') host.style.position = 'relative'
  host.style.isolation = 'isolate'
  const h = host.getBoundingClientRect()
  const place = (rc: DOMRect): Keyframe => ({
    left: `${rc.left - h.left - host.clientLeft + host.scrollLeft}px`,
    top: `${rc.top - h.top - host.clientTop + host.scrollTop}px`,
    width: `${rc.width}px`,
    height: `${rc.height}px`
  })
  const ghost = document.createElement('span')
  ghost.setAttribute('aria-hidden', 'true')
  ghost.dataset.sweepPiece = ''
  Object.assign(ghost.style, look, {
    position: 'absolute',
    zIndex: '-1',
    pointerEvents: 'none',
    boxSizing: 'border-box',
    margin: '0'
  })
  Object.assign(ghost.style, place(b))
  host.appendChild(ghost)
  restoreFrom()
  const { easing, duration } = curve(SPRING)
  const anim = ghost.animate([place(a), place(b)], { duration, easing })
  const end = (): void => {
    sweeping.delete(host)
    anim.cancel()
    ghost.remove()
    delete to.dataset.sweeping
    restoreTo()
    host.style.position = prev.position
    host.style.isolation = prev.isolation
  }
  sweeping.set(host, end)
  anim.finished.then(end, () => undefined)
  return ghost
}

function handleSweeps(records: MutationRecord[]): void {
  const moves = new Map<HTMLElement, { from?: HTMLElement; to?: HTMLElement }>()
  for (const rec of records) {
    if (rec.type !== 'attributes' || !rec.attributeName || !SELECT_ATTRS.includes(rec.attributeName)) continue
    const el = rec.target
    if (!(el instanceof HTMLElement)) continue
    const host = el.parentElement?.closest<HTMLElement>(SWEEP_HOST)
    if (!host) continue
    if (host.matches('[role="tablist"]') && el.getAttribute('role') !== 'tab') continue
    const was = isOn(rec.attributeName, rec.oldValue)
    const now = isOn(rec.attributeName, el.getAttribute(rec.attributeName))
    if (was === now) continue
    const m = moves.get(host) ?? {}
    if (now) m.to = el
    else m.from = el
    moves.set(host, m)
  }
  for (const [host, { from, to }] of moves) if (from && to && from !== to) sweep(host, from, to)
}

// ---------- Reordenar al filtrar (data-reflow) ----------

interface Snap {
  at: number
  rects: Map<Element, DOMRect>
}
const snaps = new WeakMap<HTMLElement, Snap>()
const MAX_ITEMS = 240

/** Apunta dónde está cada tarjeta justo antes de que un clic, una tecla o un cambio reordene la lista. */
export function snapshotReflow(now = performance.now()): void {
  if (reducedMotion()) return
  for (const host of document.querySelectorAll<HTMLElement>('[data-reflow]')) {
    if (host.childElementCount > MAX_ITEMS) continue
    const rects = new Map<Element, DOMRect>()
    for (const c of host.children) rects.set(c, c.getBoundingClientRect())
    snaps.set(host, { at: now, rects })
  }
}

/** La lista `host` acaba de cambiar: lo que ya estaba se desliza desde su sitio de antes y lo nuevo aparece. */
export function playReflow(host: HTMLElement, removed: Element[] = [], now = performance.now()): number {
  const snap = snaps.get(host)
  snaps.delete(host)
  if (!snap || now - snap.at > 600 || calm()) return 0
  const { easing, duration } = curve(SPRING)
  let moved = 0
  let fresh = 0
  for (const c of host.children) {
    if (!animates(c)) continue
    const old = snap.rects.get(c)
    const rc = c.getBoundingClientRect()
    if (!old) {
      c.dataset.shown = ''
      c.animate(
        [
          { opacity: 0, scale: '0.96' },
          { opacity: 1, scale: '1' }
        ],
        {
          duration: 220,
          delay: Math.min(fresh++, 8) * 18,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'backwards'
        }
      )
      continue
    }
    const dx = old.left - rc.left
    const dy = old.top - rc.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
    c.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], {
      duration,
      easing
    })
    moved++
  }
  // Lo que sobra se desvanece donde estaba (copia inerte encima, como las ventanas al cerrarse).
  for (const el of removed) {
    const old = snap.rects.get(el)
    if (!old || !old.width || !(el instanceof HTMLElement)) continue
    const ghost = el.cloneNode(true) as HTMLElement
    ghost.setAttribute('aria-hidden', 'true')
    ghost.setAttribute('inert', '')
    for (const n of ghost.querySelectorAll('[id]')) n.removeAttribute('id')
    ghost.removeAttribute('id')
    Object.assign(ghost.style, {
      position: 'fixed',
      left: `${old.left}px`,
      top: `${old.top}px`,
      width: `${old.width}px`,
      height: `${old.height}px`,
      margin: '0',
      boxSizing: 'border-box',
      listStyle: 'none',
      pointerEvents: 'none',
      zIndex: '2147482000'
    })
    document.body.appendChild(ghost)
    if (typeof ghost.animate !== 'function') {
      ghost.remove()
      continue
    }
    ghost
      .animate([{ opacity: 1 }, { opacity: 0, scale: '0.96' }], {
        duration: 160,
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'forwards'
      })
      .finished.then(
        () => ghost.remove(),
        () => ghost.remove()
      )
  }
  return moved
}

function handleReflows(records: MutationRecord[]): void {
  const hosts = new Map<HTMLElement, Element[]>()
  for (const rec of records) {
    if (rec.type !== 'childList' || !(rec.target instanceof HTMLElement) || !rec.target.hasAttribute('data-reflow')) continue
    const list = hosts.get(rec.target) ?? []
    for (const n of rec.removedNodes) if (n instanceof Element && !n.isConnected) list.push(n)
    hosts.set(rec.target, list)
  }
  for (const [host, removed] of hosts) playReflow(host, removed)
}

// ---------- Aparecer en cascada (data-stagger) ----------

let io: IntersectionObserver | null = null
const STEP_MS = 35

function reveal(entries: IntersectionObserverEntry[]): void {
  const shown = entries
    .filter((e) => e.isIntersecting && e.target instanceof HTMLElement && e.target.dataset.shown === undefined)
    .map((e) => e.target as HTMLElement)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  shown.forEach((el, i) => {
    io?.unobserve(el)
    el.dataset.shown = ''
    if (typeof el.animate !== 'function') return
    el.animate(
      [
        { opacity: 0, translate: '0 10px' },
        { opacity: 1, translate: '0 0' }
      ],
      {
        duration: 320,
        delay: Math.min(i, 10) * STEP_MS,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
        fill: 'backwards'
      }
    )
  })
}

/** Prepara una lista con data-stagger: sus elementos esperan ocultos y van apareciendo al entrar en pantalla. */
export function watchStagger(host: HTMLElement): void {
  if (calm() || typeof IntersectionObserver === 'undefined') return
  io ??= new IntersectionObserver(reveal, { threshold: 0.05 })
  host.dataset.staggerOn = ''
  for (const c of host.children) if (c instanceof HTMLElement && c.dataset.shown === undefined) io.observe(c)
}

function handleStaggers(records: MutationRecord[]): void {
  for (const rec of records) {
    if (rec.type !== 'childList') continue
    for (const n of rec.addedNodes) {
      if (!(n instanceof HTMLElement)) continue
      if (n.parentElement?.hasAttribute('data-stagger')) watchStagger(n.parentElement)
      if (n.hasAttribute('data-stagger')) watchStagger(n)
      for (const h of n.querySelectorAll<HTMLElement>('[data-stagger]')) watchStagger(h)
    }
  }
}

// ---------- Insignia que salta ----------

export const BADGE = `[data-badge], .${u.count ?? 'kw-count'}`

/** La insignia entra con un rebote (si es nueva) o late (si ha cambiado su número). */
export function popBadge(el: HTMLElement, entering: boolean): void {
  if (calm() || typeof el.animate !== 'function') return
  const { easing, duration } = curve(BOUNCY)
  el.animate(
    entering
      ? [
          { scale: '0.3', opacity: 0 },
          { scale: '1', opacity: 1 }
        ]
      : [{ scale: '1.3' }, { scale: '1' }],
    { duration, easing }
  )
}

function handleBadges(records: MutationRecord[]): void {
  const changed = new Map<HTMLElement, boolean>()
  for (const rec of records) {
    if (rec.type === 'characterData') {
      const b = rec.target.parentElement?.closest<HTMLElement>(BADGE)
      if (b && !changed.has(b) && rec.oldValue !== rec.target.nodeValue) changed.set(b, false)
    } else if (rec.type === 'childList') {
      // Solo la insignia que aparece sola (no al abrir una vista entera, que traería todas a la vez).
      for (const n of rec.addedNodes) if (n instanceof HTMLElement && n.matches(BADGE)) changed.set(n, true)
      if (rec.target instanceof HTMLElement && rec.target.matches(BADGE) && !changed.has(rec.target)) changed.set(rec.target, false)
    }
  }
  for (const [b, entering] of changed) if (b.isConnected) popBadge(b, entering)
}

// ---------- Acordeón que se desliza ----------

const POPUP = '[role="menu"], [role="listbox"], [role="dialog"], [role="tooltip"], [popover], [data-no-fold]'

function foldable(el: Element, btn: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.contains(btn) || el.matches(POPUP) || el.closest('[data-no-fold]')) return false
  const pos = getComputedStyle(el).position
  return pos !== 'absolute' && pos !== 'fixed'
}

/** Cerca del botón: lo que cambió cuelga de su padre o de su abuelo (no de cualquier sitio de la página). */
function near(btn: Element, target: Node): boolean {
  const p = btn.parentElement
  return !!p && (target === p || target === p.parentElement)
}

/** Lo que se acaba de desplegar crece desde 0 y empuja lo de debajo. */
export function growOpen(el: HTMLElement): boolean {
  if (calm() || typeof el.animate !== 'function' || el.getAnimations?.().length) return false
  const h = el.getBoundingClientRect().height
  if (h < 4 || h > 1400) return false
  const { easing, duration } = curve(SOFT)
  const prev = el.style.overflow
  el.style.overflow = 'clip'
  el.animate(
    [
      { height: '0px', opacity: 0 },
      { height: `${h}px`, opacity: 1 }
    ],
    { duration, easing }
  ).finished.then(
    () => (el.style.overflow = prev),
    () => (el.style.overflow = prev)
  )
  return true
}

/** Lo que se acaba de plegar se recoge: una copia inerte en su sitio que mengua hasta 0 y se va. */
export function foldClose(removed: HTMLElement, parent: Node, before: Node | null): HTMLElement | null {
  if (calm() || !(parent instanceof HTMLElement) || !parent.isConnected) return null
  const ghost = removed.cloneNode(true) as HTMLElement
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('inert', '')
  ghost.dataset.foldGhost = ''
  for (const n of ghost.querySelectorAll('[id]')) n.removeAttribute('id')
  ghost.removeAttribute('id')
  parent.insertBefore(ghost, before && before.parentNode === parent ? before : null)
  const h = ghost.getBoundingClientRect().height
  if (h < 4 || h > 1400 || typeof ghost.animate !== 'function') {
    ghost.remove()
    return null
  }
  ghost.style.overflow = 'clip'
  ghost.style.pointerEvents = 'none'
  const { duration } = curve(SOFT)
  ghost
    .animate(
      [
        { height: `${h}px`, opacity: 1 },
        { height: '0px', opacity: 0 }
      ],
      {
        duration: Math.min(duration, 260),
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards'
      }
    )
    .finished.then(
      () => ghost.remove(),
      () => ghost.remove()
    )
  return ghost
}

function handleFolds(records: MutationRecord[]): void {
  const opened: Element[] = []
  const closed: Element[] = []
  for (const rec of records) {
    if (rec.type !== 'attributes' || rec.attributeName !== 'aria-expanded' || !(rec.target instanceof Element)) continue
    if (rec.target.closest('[data-no-fold]') || rec.target.hasAttribute('aria-haspopup')) continue
    const now = rec.target.getAttribute('aria-expanded') === 'true'
    if (now === (rec.oldValue === 'true')) continue
    ;(now ? opened : closed).push(rec.target)
  }
  if (!opened.length && !closed.length) return
  for (const rec of records) {
    if (rec.type !== 'childList') continue
    for (const btn of opened) {
      if (!near(btn, rec.target)) continue
      for (const n of rec.addedNodes) if (foldable(n as Element, btn)) growOpen(n as HTMLElement)
    }
    for (const btn of closed) {
      if (!near(btn, rec.target)) continue
      for (const n of rec.removedNodes)
        if (n instanceof HTMLElement && n.dataset.foldGhost === undefined && !n.matches(POPUP)) foldClose(n, rec.target, rec.nextSibling)
    }
  }
}

// ---------- Borde con luz (tarjetas) ----------

const CLICKABLE = 'button, a[href], [role="button"], [role="option"], [data-spotlight]'
const NO_SPOT = '[data-no-spotlight], input, textarea, select, [contenteditable="true"], .xterm, canvas'
const isCard = new WeakMap<Element, boolean>()

/** ¿Es una tarjeta (con borde y esquinas redondas, ni diminuta ni un panel entero)? */
export function cardLike(el: Element, rc = el.getBoundingClientRect(), cs = getComputedStyle(el)): boolean {
  if (el.matches('[data-spotlight]')) return true
  if (rc.width < 150 || rc.height < 52 || rc.width > 560 || rc.height > 380) return false
  if (parseFloat(cs.borderTopLeftRadius) < 8) return false
  return parseFloat(cs.borderTopWidth) >= 1 && opaque(cs.borderTopColor)
}

function cardAt(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element) || target.closest(NO_SPOT)) return null
  const el = target.closest<HTMLElement>(CLICKABLE)
  // En las cuadrículas con data-reflow o data-stagger, la tarjeta es el elemento de la lista aunque dentro lleve botones.
  const item = target.closest<HTMLElement>('[data-reflow] > *, [data-stagger] > *')
  for (const cand of [el, item]) {
    if (!cand || cand.closest('[data-no-spotlight]')) continue
    let ok = isCard.get(cand)
    if (ok === undefined) {
      ok = cardLike(cand)
      isCard.set(cand, ok)
    }
    if (ok) return cand
  }
  return null
}

let spot: HTMLElement | null = null
let spotOn: HTMLElement | null = null
let frame = 0
let lastMove: PointerEvent | null = null

function hideSpot(): void {
  spotOn = null
  if (spot) spot.dataset.on = 'false'
}

function paintSpot(): void {
  frame = 0
  const e = lastMove
  if (!e) return
  const card = cardAt(e.target)
  if (!card) return hideSpot()
  if (!spot) {
    spot = document.createElement('div')
    spot.className = 'kw-spot'
    spot.setAttribute('aria-hidden', 'true')
    document.body.appendChild(spot)
  }
  const rc = card.getBoundingClientRect()
  if (card !== spotOn) {
    spotOn = card
    spot.style.borderRadius = getComputedStyle(card).borderRadius
  }
  Object.assign(spot.style, {
    left: `${rc.left}px`,
    top: `${rc.top}px`,
    width: `${rc.width}px`,
    height: `${rc.height}px`
  })
  spot.style.setProperty('--sx', `${e.clientX - rc.left}px`)
  spot.style.setProperty('--sy', `${e.clientY - rc.top}px`)
  spot.dataset.on = 'true'
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerType !== 'mouse' || calm()) return
  lastMove = e
  if (!frame) frame = requestAnimationFrame(paintSpot)
}

// ---------- Cabecera que se encoge (ventanas) ----------

const HEAD = `:scope > .${r.head ?? 'kw-head'}, :scope > [data-shrink]`

/** Una ventana se ha desplazado: con más de 24 px abajo, su cabecera se compacta; arriba del todo, vuelve. */
export function onScrollAnywhere(e: Event): void {
  const el = e.target
  if (!(el instanceof HTMLElement) || !el.querySelector(HEAD)) return
  const shrunk = el.dataset.scrolled !== undefined
  if (!shrunk && el.scrollTop > 24) el.dataset.scrolled = ''
  else if (shrunk && el.scrollTop < 1) delete el.dataset.scrolled
}

// ---------- Arranque ----------

let started = false

/** Una tanda de cambios del DOM: cada transición mira lo suyo. */
export function handleMutations(records: MutationRecord[]): void {
  handleSweeps(records)
  handleReflows(records)
  handleStaggers(records)
  handleBadges(records)
  handleFolds(records)
}

/** Arranca las transiciones en toda la interfaz (una sola vez). */
export function startTransiciones(): void {
  if (started || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
  started = true
  new MutationObserver(handleMutations).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    characterDataOldValue: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: [...SELECT_ATTRS, 'aria-expanded']
  })
  for (const h of document.querySelectorAll<HTMLElement>('[data-stagger]')) watchStagger(h)
  // Antes de que React cambie nada (fase de captura en window, que va antes que sus manejadores).
  const snap = (): void => snapshotReflow()
  for (const type of ['pointerdown', 'click', 'keydown', 'input', 'change']) window.addEventListener(type, snap, true)
  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerleave', hideSpot)
    document.addEventListener('scroll', hideSpot, {
      passive: true,
      capture: true
    })
  }
  document.addEventListener('scroll', onScrollAnywhere, {
    passive: true,
    capture: true
  })
}
