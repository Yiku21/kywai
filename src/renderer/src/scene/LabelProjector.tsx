import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { anchors, type Anchor } from './anchors'
import { useCowork } from '@/store/cowork'

function shown(o: THREE.Object3D): boolean {
  let p: THREE.Object3D | null = o
  while (p) {
    if (!p.visible) return false
    p = p.parent
  }
  return true
}

interface Placed {
  a: Anchor
  /** Agentes: fila de la pantalla donde acaba su cuerpo (va de la etiqueta hasta ahí). */
  feet?: number
  x: number
  y: number
  w: number
  h: number
  s: number
  dist: number
}

/** Desplazamiento vertical suavizado por etiqueta (evita saltos al separarlas). */
const offsets = new WeakMap<Anchor, { x: number; y: number }>()

/**
 * Tamaño de cada etiqueta. Antes se leía (offsetWidth) en cada fotograma, justo después de moverlas, y eso obligaba
 * al navegador a recalcular la página entera en cada fotograma. Ahora se mide una vez y luego solo cuando cambia.
 */
const sizes = new WeakMap<HTMLElement, { w: number; h: number }>()
let resizes: ResizeObserver | null = null

function sizeOf(el: HTMLElement): { w: number; h: number } {
  let known = sizes.get(el)
  if (!known) {
    known = { w: el.offsetWidth, h: el.offsetHeight }
    sizes.set(el, known)
    if (typeof ResizeObserver !== 'undefined') {
      resizes ??= new ResizeObserver((entries) => {
        for (const e of entries) {
          const t = e.target as HTMLElement
          const box = e.borderBoxSize?.[0]
          sizes.set(t, box ? { w: box.inlineSize, h: box.blockSize } : { w: t.offsetWidth, h: t.offsetHeight })
        }
      })
      resizes.observe(el)
    }
  }
  return known
}

/**
 * Alto que ocupa el bocadillo sobre la etiqueta (lo que dice el robot). Va fuera de la caja de la etiqueta, así que
 * sin contarlo tapaba la ficha de otro robot. Cada bocadillo es un elemento nuevo con texto fijo: se mide una vez.
 */
const bubbleSizes = new WeakMap<HTMLElement, { w: number; h: number }>()
const NO_BUBBLE = { w: 0, h: 0 }

function bubbleOf(el: HTMLElement): { w: number; h: number } {
  const b = el.querySelector<HTMLElement>('[data-bubble]')
  if (!b) return NO_BUBBLE
  let known = bubbleSizes.get(b)
  if (!known) {
    known = { w: b.offsetWidth, h: Math.max(0, -b.offsetTop) }
    bubbleSizes.set(b, known)
  }
  return known
}

/** Lo último que se escribió en cada etiqueta: si no cambia, no se vuelve a escribir. */
const written = new WeakMap<HTMLElement, { visibility: string; transform: string; opacity: string; zIndex: string }>()

function write(el: HTMLElement, key: 'visibility' | 'transform' | 'opacity' | 'zIndex', value: string): void {
  let w = written.get(el)
  if (!w) {
    w = { visibility: '', transform: '', opacity: '', zIndex: '' }
    written.set(el, w)
  }
  if (w[key] === value) return
  w[key] = value
  el.style[key] = value
}

/**
 * Proyecta cada ancla 3D a la pantalla y mueve su etiqueta HTML (sin renders de React).
 * Si dos etiquetas se solapan, la más lejana sube lo justo para que ambas se lean.
 */
const stems = new WeakMap<HTMLElement, string>()

/** Hilo de la etiqueta apartada a su agente: largo y desvío (en píxeles de la etiqueta, antes de escalarla). */
function writeStem(el: HTMLElement, h: number, x: number): void {
  const v = h < 6 ? '' : `${h.toFixed(0)}|${x.toFixed(0)}`
  if (stems.get(el) === v) return
  stems.set(el, v)
  el.style.setProperty('--stem-h', v ? `${h.toFixed(0)}px` : '0px')
  el.style.setProperty('--stem-x', `${x.toFixed(0)}px`)
}

type Rect = { x0: number; x1: number; y0: number; y1: number; own?: Anchor }

/**
 * Sitio libre más cercano para una etiqueta: prueba a dejarla donde está, a apartarla a un lado (poco: no puede
 * alejarse de su agente) o a subirla, y se queda con lo que menos la mueve. Así no tapa a otra etiqueta ni el cuerpo
 * de otro agente.
 */
export function freeSpot(p: { a: Anchor; x: number; y: number; w: number; h: number }, rects: Rect[]): { x: number; y: number } {
  const hitAt = (dx: number, dy: number): Rect | undefined => {
    const x0 = p.x + dx - p.w / 2
    const x1 = p.x + dx + p.w / 2
    const y1 = p.y - dy
    const y0 = y1 - p.h
    return rects.find((r) => r.own !== p.a && x0 < r.x1 - 2 && x1 > r.x0 + 2 && y0 < r.y1 - 2 && y1 > r.y0 + 2)
  }
  const maxSide = p.w * 0.45
  let best: { x: number; y: number; cost: number } | null = null
  const queue: { x: number; y: number; depth: number }[] = [{ x: 0, y: 0, depth: 0 }]
  while (queue.length) {
    const c = queue.shift()!
    const cost = Math.abs(c.x) * 1.4 + c.y
    if (best && cost >= best.cost) continue
    const hit = hitAt(c.x, c.y)
    if (!hit) {
      best = { ...c, cost }
      continue
    }
    if (c.depth >= 6) continue
    const x0 = p.x + c.x - p.w / 2
    const x1 = p.x + c.x + p.w / 2
    const y1 = p.y - c.y
    queue.push({ x: c.x, y: c.y + (y1 - hit.y0) + 4, depth: c.depth + 1 })
    const right = c.x + (hit.x1 - x0) + 4
    const left = c.x - (x1 - hit.x0) - 4
    if (Math.abs(right) <= maxSide) queue.push({ x: right, y: c.y, depth: c.depth + 1 })
    if (Math.abs(left) <= maxSide) queue.push({ x: left, y: c.y, depth: c.depth + 1 })
  }
  if (best) return { x: best.x, y: best.y }
  // Todo ocupado: como antes, hacia arriba hasta que quede libre (o seis intentos).
  let lift = 0
  for (let iter = 0; iter < 6; iter++) {
    const hit = hitAt(0, lift)
    if (!hit) break
    lift += p.y - lift - hit.y0 + 4
  }
  return { x: 0, y: lift }
}

export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), [])
  const foot = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }, dt) => {
    const placed: Placed[] = []
    const leadId = useCowork.getState().config.plannerOrder?.[0]
    const leadAnchor = leadId ? anchors.get(`robot:${leadId}`) : undefined
    for (const [id, a] of anchors) {
      const el = a.el
      if (!el) continue
      if (!a.obj || !shown(a.obj) || a.opacity <= 0.01) {
        write(el, 'visibility', 'hidden')
        continue
      }
      a.obj.getWorldPosition(v)
      const dist = v.distanceTo(camera.position)
      v.project(camera)
      if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) {
        write(el, 'visibility', 'hidden')
        continue
      }
      // En lienzos pequeños las etiquetas se reducen un poco más.
      const narrow = THREE.MathUtils.clamp(size.width / 760, 0.72, 1)
      const s = THREE.MathUtils.clamp(23 / dist, 0.78, 1.3) * narrow
      let feet: number | undefined
      if (id.startsWith('robot:') && a.obj.parent) {
        // El cuerpo del agente: de su etiqueta a la mitad de su cuerpo y algo más (el grupo del robot tiene el ancla dentro).
        a.obj.parent.getWorldPosition(foot).project(camera)
        const mid = (-foot.y * 0.5 + 0.5) * size.height
        const top = (-v.y * 0.5 + 0.5) * size.height
        feet = a === leadAnchor ? mid : mid + (mid - top) * 0.35
      }
      placed.push({
        a,
        feet,
        x: (v.x * 0.5 + 0.5) * size.width,
        y: (-v.y * 0.5 + 0.5) * size.height,
        // La etiqueta y, si habla, su bocadillo: así ni el bocadillo tapa otra ficha ni otra ficha lo tapa a él.
        w: Math.max(sizeOf(el).w, bubbleOf(el).w) * s,
        h: (sizeOf(el).h + bubbleOf(el).h) * s,
        s,
        dist
      })
    }

    // Resolución de solapes: las más cercanas mandan; las lejanas se desplazan hacia arriba. El orquestador manda
    // siempre: su etiqueta no se mueve. El cuerpo de cada agente cuenta como ocupado, así ninguna etiqueta tapa a
    // otro agente (antes la de Codex tapaba a Claude, que trabajaba detrás, y parecía que no estaba en su sitio).
    placed.sort((p, q) => (p.a === leadAnchor ? -1 : q.a === leadAnchor ? 1 : p.dist - q.dist))
    const targets = new Map<Anchor, { x: number; y: number }>()
    const rects: Rect[] = []
    for (const p of placed) {
      if (p.feet === undefined || p.feet <= p.y) continue
      const half = p.a === leadAnchor ? Math.max(p.w * 0.32, (p.feet - p.y) * 0.4) : (p.feet - p.y) * 0.45
      rects.push({ x0: p.x - half, x1: p.x + half, y0: p.y, y1: p.feet, own: p.a })
    }
    for (const p of placed) {
      const best = p.a === leadAnchor ? { x: 0, y: 0 } : freeSpot(p, rects)
      targets.set(p.a, best)
      rects.push({ x0: p.x + best.x - p.w / 2, x1: p.x + best.x + p.w / 2, y0: p.y - best.y - p.h, y1: p.y - best.y })
    }

    const k = 1 - Math.exp(-dt * 10)
    for (const p of placed) {
      const prev = offsets.get(p.a) ?? { x: 0, y: 0 }
      const goal = targets.get(p.a) ?? { x: 0, y: 0 }
      const off = { x: prev.x + (goal.x - prev.x) * k, y: prev.y + (goal.y - prev.y) * k }
      offsets.set(p.a, off)
      const el = p.a.el!
      // No dejar que la etiqueta se salga por arriba ni por los lados.
      const y = Math.max(p.h + 6, p.y - off.y)
      const x = Math.min(size.width - p.w / 2 - 6, Math.max(p.w / 2 + 6, p.x + off.x))
      write(el, 'visibility', 'visible')
      write(el, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${p.s.toFixed(3)})`)
      write(el, 'opacity', p.a.opacity >= 0.99 ? '' : p.a.opacity.toFixed(2))
      write(el, 'zIndex', String(Math.max(1, Math.round(500 - p.dist * 8))))
      // Etiqueta apartada para no tapar a otro: un hilo fino la une con la cabeza de su agente.
      writeStem(el, (p.y - y) / p.s, (x - p.x) / p.s)
    }
  })
  return null
}
