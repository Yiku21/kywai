import { useEffect, useRef } from 'react'
import { useMovimiento, useVigilaEfecto } from '@/lib/efectos'
import { nivelVozAvatar, useLiveVoice } from '@/lib/liveVoice'
import { fuerzaVoz, sigueNivel } from '@/lib/nivelVoz'
import { escuchaAvatar } from '@/lib/vozAvatar'
import { cx } from '../common/util'
import s from './HaloVoz.module.css'

/**
 * La voz viva detrás de la cara de «Hablar con kywai» (31 dic 2026), con el lenguaje del Pocket: un brillo cian que
 * crece con tu voz cuando te oye y dos anillos cálidos que se abren con la suya cuando habla. Los niveles son los que ya
 * se miden en este equipo (el micro y lo que suena): no pide nada a nadie. Solo pinta mientras escucha o habla; sin
 * movimiento queda la figura de cada estado, un disco para escuchar y dos anillos para hablar.
 */
export function HaloVoz({ detras }: { /** Detrás de la cara; con el logo va por encima del orbe. */ detras?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const modo = useLiveVoice((v) => (v.phase === 'speaking' ? 'habla' : escuchaAvatar(v) ? 'escucha' : null))
  const mueve = useMovimiento()
  const vivo = mueve && !!modo
  useVigilaEfecto(vivo)

  useEffect(() => {
    const el = ref.current
    if (!el || !vivo) return
    let nivel = 0
    let eco = 0
    let antes = performance.now()
    let pedido = 0
    const pinta = (ahora: number): void => {
      pedido = requestAnimationFrame(pinta)
      const dt = Math.min(0.1, (ahora - antes) / 1000)
      antes = ahora
      // Lo que suena llega a 1,3 en los acentos fuertes: así también se notan.
      nivel = sigueNivel(nivel, fuerzaVoz(modo === 'habla' ? nivelVozAvatar() / 1.3 : useLiveVoice.getState().micLevel), dt)
      // El segundo anillo va un poco por detrás: la voz sale hacia fuera.
      eco = sigueNivel(eco, nivel, dt * 0.45)
      el.style.setProperty('--voz', nivel.toFixed(3))
      el.style.setProperty('--eco', eco.toFixed(3))
    }
    pedido = requestAnimationFrame(pinta)
    return () => {
      cancelAnimationFrame(pedido)
      el.style.removeProperty('--voz')
      el.style.removeProperty('--eco')
    }
  }, [vivo, modo])

  return (
    <span ref={ref} className={cx(s.halo, detras && s.detras)} data-modo={modo ?? undefined} data-quieto={mueve ? undefined : ''} aria-hidden="true">
      <i />
      <i />
    </span>
  )
}
