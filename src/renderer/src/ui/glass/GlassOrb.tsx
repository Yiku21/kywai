// El orbe de cristal de «Hablar con kywai»: una bola de vidrio azul, verde y naranja que rodea las tres gotas del logo
// (que siguen en el centro). Cambia con lo que pasa en la llamada y reacciona al volumen de la voz. El dibujo es de kywai
// (orbe.ts). Sin WebGL, con «Reducir efectos ambientales» o sin Vidrio líquido, la llamada se queda como siempre.
import { useEffect, useRef } from 'react'
import { encenderOrbe, type EstadoOrbe, type Orbe } from './orbe'
import { canWebGL, prefersReducedMotion } from './webgl'

/** Lo que pasa en la llamada (fases de lib/liveVoice) → el estado del orbe. */
export function orbStateFor(phase: string, muted: boolean): EstadoOrbe {
  if (phase === 'error') return 'error'
  if (phase === 'speaking') return 'speaking'
  if (muted) return 'idle'
  if (phase === 'hearing') return 'listening'
  if (phase === 'thinking' || phase === 'connecting') return 'thinking'
  return 'listening'
}

export default function GlassOrb({ phase, muted, level, size }: { phase: string; muted: boolean; level: number; size: number }) {
  const caja = useRef<HTMLSpanElement>(null)
  const orbe = useRef<Orbe | null>(null)
  const lvl = useRef(0)
  lvl.current = level
  const estado = orbStateFor(phase, muted)
  const ultimo = useRef(estado)
  ultimo.current = estado
  useEffect(() => {
    if (!caja.current || !canWebGL()) return
    // Un canvas nuevo cada vez: al apagar el orbe se suelta su WebGL y ese canvas ya no sirve.
    const cv = document.createElement('canvas')
    cv.style.cssText = 'display:block;width:100%;height:100%'
    caja.current.append(cv)
    orbe.current = encenderOrbe(cv, ultimo.current, () => lvl.current, prefersReducedMotion())
    return () => {
      orbe.current?.parar()
      orbe.current = null
      cv.remove()
    }
  }, [])
  useEffect(() => orbe.current?.estado(estado), [estado])
  return <span ref={caja} aria-hidden="true" style={{ display: 'block', width: size, height: size }} />
}
