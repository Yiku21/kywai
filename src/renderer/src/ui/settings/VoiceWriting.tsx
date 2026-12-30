import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ESTILOS_VOZ, MAX_PALABRAS, MAX_REGLA_PROPIA, type EstiloVozId } from '@shared/opcionesVoz'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import { Collapse } from './Fold'
import s from './SettingsDialog.module.css'

export interface VoiceWritingValue {
  words: string
  interprets: boolean
  writes: EstiloVozId[]
  rule: string
}

/** Lo que explica la tarjeta que sale al pasar el cursor: cómo funciona y un ejemplo. */
interface Tip {
  title: string
  how: string
  /** Qué es lo de antes: lo que dices, o lo que escribes en tu regla. */
  fromLabel: string
  from: string
  to: string
}

const TIP_WIDTH = 300
const TIP_DELAY_MS = 180

/**
 * «Tus palabras» e «Interpretar lo que digo» (22 dic 2026; ideas de WhisPrompt): un interruptor que, encendido,
 * despliega cómo se reescribe lo que pides. Lo usan por separado Nia y «Hablar con kywai»: cada una guarda lo suyo.
 */
export function VoiceWriting({ value, onChange, disabled, wordsHint, toggle }: { value: VoiceWritingValue; onChange: (patch: Partial<Omit<VoiceWritingValue, 'interprets'>>) => void; disabled?: boolean; wordsHint: string; toggle: ReactNode }) {
  const { words, interprets, writes, rule } = value
  const tipId = useId()
  const [tip, setTip] = useState<{ key: string; tip: Tip; at: DOMRect } | null>(null)
  const timer = useRef(0)
  const hide = (): void => {
    window.clearTimeout(timer.current)
    setTip(null)
  }
  const show = (key: string, el: HTMLElement, x: Tip, wait = TIP_DELAY_MS): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => el.isConnected && setTip({ key, tip: x, at: el.getBoundingClientRect() }), wait)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Al desplazar los ajustes, la tarjeta se quedaría flotando lejos de su opción.
  useEffect(() => {
    if (!tip) return
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [tip])
  useEffect(() => {
    if (!interprets) hide()
  }, [interprets])

  const ruleTip: Tip = { title: t('Tu propia regla'), how: t('Escribe con tus palabras cómo lo quieres. Se aplica siempre, junto a lo que marques.'), fromLabel: t('Escribes'), from: t('«Mis correos, siempre de menos de cinco líneas»'), to: t('Los correos que pidas salen cortos, sin tener que repetirlo.') }

  return (
    <>
      <label className={s.niaLabel}>
        {t('Tus palabras')}
        <input className={s.niaInput} value={words} maxLength={MAX_PALABRAS} disabled={disabled} placeholder={t('Nombres, marcas, proyectos… separados por comas')} onChange={(e) => onChange({ words: e.target.value })} />
        <span className={s.rowHint}>{wordsHint}</span>
      </label>
      <div className={cx(s.row, s.interpretRow)}>
        <span className={s.rowText}>
          <span className={s.rowLabel}>{t('Interpretar lo que digo')}</span>
          <span className={s.rowHint}>{t('Un filtro para tu mensaje: en vez de pasar tus palabras tal cual, entiende qué quieres decir y lo escribe como mejor se entienda.')}</span>
        </span>
        {toggle}
      </div>
      <Collapse open={interprets}>
        <div className={s.interpretBox}>
          <div className={s.niaLabel} role="group" aria-label={t('Cómo quieres que quede')}>
            {t('Cómo quieres que quede')}
            <span className={s.rowHint}>{t('Marca las que quieras. Si no marcas ninguna, kywai elige la mejor forma para cada mensaje.')}</span>
            <div className={s.niaChips}>
              {ESTILOS_VOZ.map((e) => {
                const on = writes.includes(e.id)
                const x: Tip = { title: t(e.nombre), how: t(e.hace), fromLabel: t('Dices'), from: t(e.dices), to: t(e.queda) }
                return (
                  <button
                    key={e.id}
                    type="button"
                    aria-pressed={on}
                    aria-describedby={tip?.key === e.id ? tipId : undefined}
                    disabled={disabled}
                    className={cx(s.niaChip, on && s.niaChipOn)}
                    onPointerEnter={(ev) => show(e.id, ev.currentTarget, x)}
                    onPointerLeave={hide}
                    onFocus={(ev) => ev.currentTarget.matches(':focus-visible') && show(e.id, ev.currentTarget, x, 0)}
                    onBlur={hide}
                    onClick={() => onChange({ writes: on ? writes.filter((w) => w !== e.id) : [...writes, e.id] })}
                  >
                    {t(e.nombre)}
                  </button>
                )
              })}
            </div>
          </div>
          <label className={s.niaLabel} onPointerEnter={(ev) => show('regla', ev.currentTarget, ruleTip)} onPointerLeave={hide} onKeyDown={hide}>
            {t('Tu propia regla')}
            <textarea className={s.niaText} value={rule} rows={2} maxLength={MAX_REGLA_PROPIA} disabled={disabled} placeholder={t('Por ejemplo: mis correos, siempre de menos de cinco líneas')} onChange={(e) => onChange({ rule: e.target.value })} />
          </label>
        </div>
      </Collapse>
      {tip && createPortal(<TipCard id={tipId} tip={tip.tip} at={tip.at} />, document.body)}
    </>
  )
}

function TipCard({ id, tip, at }: { id: string; tip: Tip; at: DOMRect }) {
  const width = Math.min(TIP_WIDTH, window.innerWidth - 24)
  const left = Math.max(12, Math.min(at.left, window.innerWidth - width - 12))
  // Encima de la opción, para no tapar las de abajo; debajo si arriba no cabe.
  const above = at.top > 230
  return (
    <div id={id} role="tooltip" className={s.voiceTip} style={{ width, left, ...(above ? { bottom: window.innerHeight - at.top + 8 } : { top: at.bottom + 8 }) }}>
      <strong>{tip.title}</strong>
      <span>{tip.how}</span>
      <dl>
        <dt>{tip.fromLabel}</dt>
        <dd>{tip.from}</dd>
        <dt>{t('Queda')}</dt>
        <dd>{tip.to}</dd>
      </dl>
    </div>
  )
}
