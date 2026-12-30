import { useEffect, useRef, useState } from 'react'
import { revealStep } from '@shared/liveScreen'

/**
 * Enseña `text` como si se estuviera tecleando: desde 0 si `typed` (algo recién llegado), de golpe si no (lo que ya
 * estaba escrito al abrir). Solo reparte lo que ya existe: si el texto crece (el agente sigue escribiendo) sigue desde
 * donde iba; si cambia por completo (otro paso), vuelve a empezar. `key` identifica el paso. Con efectos reducidos,
 * siempre de golpe.
 */
export function useTypewriter(key: string, text: string, typed: boolean, reduced: boolean): number {
  const [shown, setShown] = useState(() => (typed && !reduced ? 0 : text.length))
  const state = useRef({ key, text, shown })
  state.current.text = text

  // Otro paso: empieza de nuevo (tecleando si es reciente).
  useEffect(() => {
    if (state.current.key === key) return
    state.current.key = key
    const start = typed && !reduced ? 0 : text.length
    state.current.shown = start
    setShown(start)
  }, [key, text.length, typed, reduced])

  // Corre solo mientras falta por enseñar; cuando llega más texto (o cambia el paso) vuelve a arrancar.
  useEffect(() => {
    const st = state.current
    if (reduced) {
      st.shown = text.length
      setShown(text.length)
      return
    }
    if (st.shown > text.length) st.shown = text.length
    if (st.shown >= text.length) return
    let raf = 0
    let last = performance.now()
    const tick = (t: number): void => {
      st.shown = revealStep(st.shown, st.text.length, t - last)
      setShown(st.shown)
      last = t
      if (st.shown < st.text.length) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced, text.length, key])

  return Math.min(shown, text.length)
}
