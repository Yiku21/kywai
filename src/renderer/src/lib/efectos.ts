// Cuándo se mueven los efectos de la interfaz (el haz de las tarjetas, el halo de la voz y el metal de Enviar).
//
// Tres motivos para dejarlos quietos, y en los tres queda una versión fija que dice lo mismo: «Reducir movimiento» del
// sistema, «Reducir efectos ambientales» de Ajustes y un equipo que va lento. Esto último se mide solo mientras hay un
// efecto moviéndose (en reposo no se mide nada): si dos muestras seguidas van por debajo de 25 fotogramas por segundo,
// se apagan hasta que se vuelva a abrir kywai y Ajustes › Apariencia lo cuenta.

import { useEffect, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { useCowork } from '@/store/cowork'

/** Fotogramas de una muestra. */
export const MUESTRA = 45
/** Más de esto entre fotogramas (mediana, en ms) es ir lento: menos de 25 por segundo. */
export const LENTO_MS = 40
/** Muestras lentas seguidas para apagar los efectos. */
export const LENTAS_SEGUIDAS = 2
const PRIMERA_MS = 2_000
const CADA_MS = 20_000

export function mediana(xs: number[]): number {
  if (xs.length === 0) return 0
  const o = [...xs].sort((a, b) => a - b)
  return o[Math.floor(o.length / 2)]
}

/** Cuántas muestras lentas seguidas van: una buena vuelve a cero (un tirón suelto no apaga nada). */
export function cuentaLentas(seguidas: number, intervalos: number[]): number {
  return mediana(intervalos) > LENTO_MS ? seguidas + 1 : 0
}

/** Si los efectos están apagados porque este equipo va lento. Dura hasta volver a abrir kywai. */
export const useEfectosLentos = create<{ lento: boolean }>(() => ({ lento: false }))

useEfectosLentos.subscribe(({ lento }) => {
  if (typeof document === 'undefined') return
  if (lento) document.documentElement.dataset.efectosLentos = ''
  else delete document.documentElement.dataset.efectosLentos
})

let usos = 0
let reloj = 0
let marco = 0
let seguidas = 0

function muestra(): void {
  // Con la ventana oculta o sin foco el navegador da menos fotogramas: no dice nada del equipo.
  if (document.hidden || !document.hasFocus()) {
    reloj = window.setTimeout(muestra, CADA_MS)
    return
  }
  const intervalos: number[] = []
  let antes = 0
  const paso = (ahora: number): void => {
    if (antes) intervalos.push(ahora - antes)
    antes = ahora
    if (intervalos.length < MUESTRA) {
      marco = requestAnimationFrame(paso)
      return
    }
    seguidas = cuentaLentas(seguidas, intervalos)
    if (seguidas >= LENTAS_SEGUIDAS) useEfectosLentos.setState({ lento: true })
    else reloj = window.setTimeout(muestra, seguidas ? PRIMERA_MS : CADA_MS)
  }
  marco = requestAnimationFrame(paso)
}

/** Mide el equipo mientras haya algún efecto en marcha. Devuelve cómo dejar de contar este. */
export function vigilaEfecto(): () => void {
  if (usos++ === 0) reloj = window.setTimeout(muestra, PRIMERA_MS)
  let hecho = false
  return () => {
    if (hecho) return
    hecho = true
    if (--usos > 0) return
    window.clearTimeout(reloj)
    cancelAnimationFrame(marco)
    seguidas = 0
  }
}

const MENOS = '(prefers-reduced-motion: reduce)'

function escuchaMenos(cb: () => void): () => void {
  const m = window.matchMedia?.(MENOS)
  m?.addEventListener?.('change', cb)
  return () => m?.removeEventListener?.('change', cb)
}

/** Si los efectos se pueden mover ahora. Cambia al momento si se toca el ajuste (de kywai o del sistema). */
export function useMovimiento(): boolean {
  const menos = useCowork((st) => st.reducedEffects)
  const lento = useEfectosLentos((st) => st.lento)
  const sistema = useSyncExternalStore(escuchaMenos, () => !!window.matchMedia?.(MENOS)?.matches, () => false)
  return !menos && !lento && !sistema
}

/** Cuenta este efecto para la medida mientras `activo`. */
export function useVigilaEfecto(activo: boolean): void {
  useEffect(() => (activo ? vigilaEfecto() : undefined), [activo])
}

function escuchaFuera(cb: () => void): () => void {
  const o = new MutationObserver(cb)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-away'] })
  return () => o.disconnect()
}

/** Si kywai no está delante (lib/awayPause.ts): lo que es adorno se para. */
export function useFuera(): boolean {
  return useSyncExternalStore(escuchaFuera, () => document.documentElement.dataset.away !== undefined, () => false)
}
