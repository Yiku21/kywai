import { useLayoutEffect, useRef } from 'react'
import { useFuera, useMovimiento, useVigilaEfecto } from '@/lib/efectos'
import { recorridoHaz } from '@/lib/haz'
import { cx } from './util'
import s from './HazDeTrabajo.module.css'

/** `trabaja`: una luz recorre el borde. `espera`: parada, las esquinas en ámbar. `falla`: el borde entero en rojo. */
export type EstadoHaz = 'trabaja' | 'espera' | 'falla'

/**
 * El borde de la caja de un agente dice cómo va sin leer nada (31 dic 2026). Cada estado tiene su forma, no solo su
 * color: un tramo que se mueve, cuatro esquinas que respiran o un aro entero y quieto. Va encima de la caja sin recibir
 * clics y toma su radio; la caja tiene que ser `position: relative`. La luz se mueve con `transform` (la compone la
 * gráfica, sin volver a pintar la caja) y se para si no se ve o si kywai no está delante. Sin `estado`, no hay nada.
 */
export function HazDeTrabajo({ estado, dentro }: { estado: EstadoHaz | null; /** La caja recorta lo que sale: el aro va por dentro de su borde. */ dentro?: boolean }) {
  const mueve = useMovimiento()
  if (!estado) return null
  return (
    <span className={cx(s.haz, s[estado], dentro && s.dentro)} data-haz={estado} data-quieto={mueve ? undefined : ''} aria-hidden="true">
      {estado === 'trabaja' && (mueve ? <Luz /> : <i className={s.tramo} />)}
    </span>
  )
}

function Luz() {
  const ref = useRef<HTMLElement>(null)
  const fuera = useFuera()
  const vuelta = useRef<Animation | null>(null)
  const parada = useRef({ fuera, oculta: false })
  useVigilaEfecto(!fuera)

  useLayoutEffect(() => {
    const luz = ref.current
    const caja = luz?.parentElement
    if (!luz || !caja || typeof luz.animate !== 'function') return
    const mide = (): void => {
      const { keyframes, ms } = recorridoHaz(caja.clientWidth, caja.clientHeight)
      const previa = vuelta.current
      // Si la caja crece a mitad de vuelta (llega texto), sigue por donde iba.
      const va = previa ? (Number(previa.currentTime ?? 0) / Number(previa.effect?.getTiming().duration ?? ms)) % 1 : 0
      previa?.cancel()
      const a = luz.animate(keyframes, { duration: ms, iterations: Infinity })
      a.currentTime = va * ms
      if (parada.current.fuera || parada.current.oculta) a.pause()
      vuelta.current = a
    }
    const ro = new ResizeObserver(mide)
    ro.observe(caja)
    const io = new IntersectionObserver(([e]) => {
      parada.current.oculta = !e.isIntersecting
      sigue()
    })
    io.observe(caja)
    return () => {
      ro.disconnect()
      io.disconnect()
      vuelta.current?.cancel()
      vuelta.current = null
    }
  }, [])

  function sigue(): void {
    if (parada.current.fuera || parada.current.oculta) vuelta.current?.pause()
    else vuelta.current?.play()
  }

  useLayoutEffect(() => {
    parada.current.fuera = fuera
    sigue()
  }, [fuera])

  return <i ref={ref} className={s.luz} />
}
