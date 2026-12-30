// El cronómetro de kywai Colab, como el «Timer» de Miro: quien edita lo pone (1, 3, 5, 10 o 15 minutos, o suma un
// minuto), lo pausa o lo quita, y todos ven la misma cuenta atrás arriba. Al llegar a cero suena un aviso corto.
import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Plus, Square, Timer } from 'lucide-react'
import type { PizarraCronometro } from '@/lib/pizarraDoc'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import s from './PizarraView.module.css'

/** Lo que queda en ms (0 si ya acabó). */
export function restante(c: PizarraCronometro, ahora: number): number {
  if (c.pausa !== null) return Math.max(0, c.pausa)
  if (c.fin !== null) return Math.max(0, c.fin - ahora)
  return c.total
}

export const mmss = (ms: number): string => {
  const seg = Math.ceil(ms / 1000)
  return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`
}

function pitido(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ac = new Ctx()
    const o = ac.createOscillator()
    const g = ac.createGain()
    o.frequency.value = 880
    g.gain.setValueAtTime(0.0001, ac.currentTime)
    g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6)
    o.connect(g).connect(ac.destination)
    o.start()
    o.stop(ac.currentTime + 0.65)
    o.onended = () => void ac.close()
  } catch {
    /* sin sonido */
  }
}

/** La cuenta atrás que ven todos (arriba, en el centro). */
export function CronometroVisible({ c, puedeEditar, alPoner }: { c: PizarraCronometro; puedeEditar: boolean; alPoner: (c: PizarraCronometro | null) => void }) {
  const [ahora, setAhora] = useState(Date.now())
  const sonado = useRef(false)
  useEffect(() => {
    if (c.fin === null) return
    const id = window.setInterval(() => setAhora(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [c.fin])
  const queda = restante(c, ahora)
  useEffect(() => {
    if (c.fin !== null && queda === 0 && !sonado.current) {
      sonado.current = true
      pitido()
    }
    if (queda > 0) sonado.current = false
  }, [queda, c.fin])
  const enMarcha = c.fin !== null && queda > 0
  return (
    <div className={cx(s.cronometro, queda === 0 && s.cronometroFin)} role="timer" aria-live="off" aria-label={t('Cronómetro')}>
      <Timer size={15} aria-hidden="true" />
      <span className={s.cronometroNum}>{queda === 0 ? t('¡Tiempo!') : mmss(queda)}</span>
      <span className={s.cronometroBarra} aria-hidden="true">
        <span style={{ width: `${Math.max(0, Math.min(100, (queda / c.total) * 100))}%` }} />
      </span>
      {puedeEditar && (
        <>
          {queda > 0 && (
            <button type="button" className={s.btnSel} onClick={() => alPoner(enMarcha ? { ...c, fin: null, pausa: queda } : { ...c, fin: Date.now() + queda, pausa: null })} title={enMarcha ? t('Pausar') : t('Seguir')} aria-label={enMarcha ? t('Pausar') : t('Seguir')}>
              {enMarcha ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className={s.btnSel} onClick={() => alPoner(c.pausa !== null ? { ...c, pausa: c.pausa + 60000, total: c.total + 60000 } : { ...c, fin: Math.max(Date.now(), c.fin ?? Date.now()) + 60000, total: c.total + 60000 })} title={t('Un minuto más')} aria-label={t('Un minuto más')}>
            <Plus size={14} aria-hidden="true" />
          </button>
          <button type="button" className={s.btnSel} onClick={() => alPoner(null)} title={t('Quitar el cronómetro')} aria-label={t('Quitar el cronómetro')}>
            <Square size={13} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )
}

/** El menú para ponerlo en marcha. */
export function MenuCronometro({ alPoner }: { alPoner: (min: number) => void }) {
  return (
    <div className={s.menuCronometro} role="menu" aria-label={t('Cronómetro')}>
      <strong>{t('Cronómetro')}</strong>
      <div className={s.menuCronometroFila}>
        {[1, 3, 5, 10, 15, 30].map((m) => (
          <button key={m} type="button" role="menuitem" className={s.menuCronometroMin} onClick={() => alPoner(m)}>
            {t('{n} min', { n: m })}
          </button>
        ))}
      </div>
    </div>
  )
}
