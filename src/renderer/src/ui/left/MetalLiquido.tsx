import { useEffect, useRef } from 'react'
import { useMovimiento, vigilaEfecto } from '@/lib/efectos'
import { leeMetal, pintaMetal, tonoHondo, tonosLegibles, type Rgb } from '@/lib/metal'
import s from './MetalLiquido.module.css'

/** A qué distancia del centro del botón empieza a notarse el cursor (px). */
const CERCA = 110
/** Puntos por lado que se calculan: el botón mide 32 px en el chat y 40 en Inicio. */
const LADO = 64
/** Muelle de la gota: llega con un pelo de rebote, como algo que pesa. */
const RIGIDEZ = 170
const ROCE = 17

/**
 * El metal del botón principal se vuelve líquido cuando se acerca el cursor (31 dic 2026, solo en este botón): el
 * reflejo que ya tiene se dobla y le sigue. Con el dedo, va al toque y vuelve a su sitio. Es un lienzo debajo de la
 * flecha: no recibe clics y en reposo no se ve ni calcula nada. Con el botón apagado o sin movimiento, el de siempre.
 */
export function MetalLiquido({ activo }: { activo: boolean }) {
  return useMovimiento() ? <Gota activo={activo} /> : null
}

function Gota({ activo }: { activo: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Apagado (nada que enviar), la gota se va y no vuelve; montado sigue, para que al tocar y enviar se vea cómo se asienta.
  const encendido = useRef(activo)
  useEffect(() => {
    encendido.current = activo
  }, [activo])

  useEffect(() => {
    const lienzo = ref.current
    const boton = lienzo?.parentElement
    const ctx = lienzo?.getContext('2d')
    if (!lienzo || !boton || !ctx) return
    const img = ctx.createImageData(LADO, LADO)
    const raton = { x: 0, y: 0, dedo: false, dentro: false }
    const p = { x: 0, y: 0, f: 0, vx: 0, vy: 0, vf: 0 }
    let metal: ReturnType<typeof leeMetal> = null
    let seguros: Rgb[] = []
    let hondo: Rgb = [0, 0, 0]
    let pedido = 0
    let antes = 0
    let vigila: (() => void) | null = null

    const para = (): void => {
      pedido = 0
      vigila?.()
      vigila = null
    }

    /** El acento puede cambiar en Ajustes: se lee cada vez que la gota despierta. */
    const leeAcento = (): void => {
      const css = getComputedStyle(boton)
      metal = leeMetal(css.getPropertyValue('--af-accent'))
      const c = /(\d+)\D+(\d+)\D+(\d+)/.exec(css.color)
      const tinta: Rgb = c ? [Number(c[1]), Number(c[2]), Number(c[3])] : [255, 255, 255]
      if (!metal) return
      seguros = tonosLegibles(metal.tonos, tinta)
      hondo = tonoHondo(metal.tonos, tinta)
    }

    const marco = (ahora: number): void => {
      const r = boton.getBoundingClientRect()
      const mx = raton.x - (r.left + r.width / 2)
      const my = raton.y - (r.top + r.height / 2)
      const d = Math.hypot(mx, my)
      const meta = encendido.current && raton.dentro && d < CERCA ? 1 - Math.max(0, d - r.width / 2) / (CERCA - r.width / 2) : 0
      if (meta === 0 && p.f < 0.004 && Math.abs(p.vf) < 0.01) {
        // Asentada: se borra y no se pide otro fotograma.
        Object.assign(p, { x: 0, y: 0, f: 0, vx: 0, vy: 0, vf: 0 })
        lienzo.style.opacity = '0'
        return para()
      }
      if (!antes) leeAcento()
      if (!metal) return para()
      vigila ??= vigilaEfecto()
      const dt = Math.min(0.032, antes ? (ahora - antes) / 1000 : 0.016)
      antes = ahora
      // La gota no se sale del botón: con el cursor fuera, se queda en el borde que mira hacia él.
      const k = meta ? Math.min(1, d / (r.width / 2)) / (d || 1) : 0
      const muelle = (de: number, v: number, a: number): [number, number] => {
        const nv = v + ((a - de) * RIGIDEZ - v * ROCE) * dt
        return [de + nv * dt, nv]
      }
      ;[p.x, p.vx] = muelle(p.x, p.vx, mx * k * 0.8)
      ;[p.y, p.vy] = muelle(p.y, p.vy, my * k * 0.8)
      ;[p.f, p.vf] = muelle(p.f, p.vf, meta)
      pintaMetal(img.data, LADO, metal, seguros, { x: p.x, y: p.y, fuerza: p.f }, hondo)
      ctx.putImageData(img, 0, 0)
      lienzo.style.opacity = String(Math.min(1, Math.max(0, p.f * 4)))
      // Quieta bajo un cursor que no se mueve: tampoco se repinta.
      const quieta = Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.vf) < 0.01 && Math.abs(p.f - meta) < 0.01
      if (quieta && meta > 0) para()
      else pedido = requestAnimationFrame(marco)
    }

    const despierta = (): void => {
      if (pedido) return
      antes = 0
      pedido = requestAnimationFrame(marco)
    }
    const mueveRaton = (e: PointerEvent): void => {
      if (e.pointerType === 'touch' && !raton.dedo) return
      raton.x = e.clientX
      raton.y = e.clientY
      raton.dentro = true
      despierta()
    }
    const toca = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') return
      raton.dedo = true
      mueveRaton(e)
    }
    const suelta = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') return
      raton.dedo = false
      raton.dentro = false
      despierta()
    }
    const sale = (): void => {
      raton.dentro = false
      despierta()
    }
    const o = { passive: true }
    window.addEventListener('pointermove', mueveRaton, o)
    boton.addEventListener('pointerdown', toca, o)
    window.addEventListener('pointerup', suelta, o)
    window.addEventListener('pointercancel', suelta, o)
    document.documentElement.addEventListener('pointerleave', sale, o)
    return () => {
      cancelAnimationFrame(pedido)
      vigila?.()
      window.removeEventListener('pointermove', mueveRaton)
      boton.removeEventListener('pointerdown', toca)
      window.removeEventListener('pointerup', suelta)
      window.removeEventListener('pointercancel', suelta)
      document.documentElement.removeEventListener('pointerleave', sale)
    }
  }, [])

  return <canvas ref={ref} className={s.metal} width={LADO} height={LADO} aria-hidden="true" />
}
