import { useEffect, useRef } from 'react'
import { AvatarPocket, Emocion, Estado, H, Tono, W, type Entrada } from '@/lib/avatarPocket'
import { nivelVozAvatar, useLiveVoice } from '@/lib/liveVoice'
import { escuchaAvatar, sentimientoDe } from '@/lib/vozAvatar'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'

/**
 * La cara animada de «Hablar con kywai»: el MISMO avatar que kywai pocket (lib/avatarPocket.ts, copia de avatar.h).
 * 19 dic 2026: «Solo va a ser un avatar, el del estilo Pocket. Copia el avatar del estilo Pocket y ponlo en todos».
 * Escucha (asiente con tu voz), piensa (se recoge en una bola), habla moviéndose y abriendo la boca con su voz, y cambia
 * de color según lo que dice (alegría, curiosidad, duda). Se carga aparte (lazy), solo al hablar.
 */

/** Filas de arriba que se recortan: sobre la cabeza solo hay fondo. */
const ARRIBA = 70

const TONO: Record<string, Tono> = { delighted: Tono.ALEGRE, warm: Tono.ALEGRE, curious: Tono.CURIOSO, unsure: Tono.DUDA }

export default function LiveAvatar({ size = 150, waiting = false }: { size?: number; waiting?: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const reduced = useCowork((st) => st.reducedEffects)
  // Lo que se le pasa en cada fotograma; se actualiza sin volver a pintar React.
  const entrada = useRef<Entrada>({ estado: Estado.REPOSO, voz: 0 })
  const tono = useRef({ tono: Tono.NEUTRO, hasta: 0, clave: '' })

  useEffect(() => {
    const lee = (v: ReturnType<typeof useLiveVoice.getState>): void => {
      const e = entrada.current
      if (waiting || v.phase === 'connecting' || v.phase === 'thinking') e.estado = Estado.PIENSA
      else if (v.phase === 'speaking') e.estado = Estado.HABLA
      else if (escuchaAvatar(v)) e.estado = Estado.ESCUCHA
      else if (v.phase === 'error') e.estado = Estado.PROBLEMA
      else e.estado = Estado.REPOSO
      e.voz = e.estado === Estado.ESCUCHA ? Math.min(1, v.micLevel * 1.4) : 0
      // El tono de lo último que dijo kywai (dura 5 s, como en el pocket). La frase llega a trozos: solo cuenta si cambia.
      const last = v.lines[v.lines.length - 1]
      if (last && last.who === 'voice') {
        const s = sentimientoDe(last.text)
        const clave = `${v.lines.length}:${s}`
        if (s && clave !== tono.current.clave) tono.current = { tono: TONO[s] ?? Tono.NEUTRO, hasta: performance.now() + 5000, clave }
      }
      e.tono = performance.now() < tono.current.hasta ? tono.current.tono : Tono.NEUTRO
      e.emocion = Emocion.NADA
    }
    lee(useLiveVoice.getState())
    return useLiveVoice.subscribe(lee)
  }, [waiting])

  useEffect(() => {
    const c = lienzo.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const avatar = new AvatarPocket()
    const img = ctx.createImageData(W, H - ARRIBA)
    const t0 = performance.now()
    let antes = t0
    let pedido = 0
    let ultimo = 0
    const fotograma = (ahora: number): void => {
      pedido = requestAnimationFrame(fotograma)
      // Con «menos efectos» se mueve igual pero a pocos fotogramas por segundo.
      if (reduced && ahora - ultimo < 200) return
      ultimo = ahora
      const dt = Math.min(0.1, (ahora - antes) / 1000)
      antes = ahora
      if (tono.current.hasta && ahora >= tono.current.hasta) entrada.current.tono = Tono.NEUTRO
      if (entrada.current.estado === Estado.HABLA) entrada.current.voz = nivelVozAvatar()
      avatar.pinta(img, entrada.current, (ahora - t0) / 1000 + 1, dt, ARRIBA)
      ctx.putImageData(img, 0, 0)
    }
    pedido = requestAnimationFrame(fotograma)
    return () => cancelAnimationFrame(pedido)
  }, [reduced])

  return (
    <canvas
      ref={lienzo}
      width={W}
      height={H - ARRIBA}
      role="img"
      aria-label={t('kywai, con cara animada')}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block' }}
    />
  )
}
