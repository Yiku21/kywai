import { useEffect, useState } from 'react'
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react'
import { answerCall, callClock, declineCall, hangUp, toggleMute, useCall } from '@/lib/friendCall'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import s from './CallBar.module.css'

/**
 * La tarjeta de las llamadas de voz entre amigos, arriba y en cualquier parte de kywai: te llaman (Contestar o
 * Rechazar), llamas tú (Colgar) y en llamada (contador, silenciar el micrófono, Colgar). Un aviso suelto («No ha
 * contestado») se ve unos segundos.
 */
export function CallBar() {
  const { phase, call, muted, since, notice, busy } = useCall()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (phase !== 'active') return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [phase])

  if (phase === 'idle' || !call) {
    if (!notice) return null
    return (
      <div className={cx(s.bar, s.note)} role="status" aria-live="polite">
        <span className={s.text}>
          <strong>{notice}</strong>
        </span>
        <button type="button" className={s.close} onClick={() => useCall.setState({ notice: null })} aria-label={t('Cerrar')} title={t('Cerrar')}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    )
  }

  const name = call.amigo.nombre || call.amigo.codigo
  if (phase === 'incoming') {
    return (
      <div className={cx(s.bar, s.ringing)} role="alertdialog" aria-label={t('{name} te está llamando', { name })}>
        <span className={s.icon} aria-hidden="true">
          <Phone size={17} />
        </span>
        <span className={s.text}>
          <strong translate="no">{name}</strong>
          <small>{t('Te está llamando…')}</small>
        </span>
        <span className={s.actions}>
          <button type="button" className={cx(s.btn, s.hang)} onClick={() => void declineCall()} disabled={busy} aria-label={t('Rechazar')} title={t('Rechazar')}>
            <PhoneOff size={17} aria-hidden="true" />
          </button>
          <button type="button" className={cx(s.btn, s.accept)} onClick={() => void answerCall()} disabled={busy} aria-label={t('Contestar')} title={t('Contestar')} autoFocus>
            <Phone size={17} aria-hidden="true" />
          </button>
        </span>
      </div>
    )
  }

  const line =
    phase === 'outgoing' ? t('Llamando…') : phase === 'connecting' ? t('Conectando…') : t('En llamada · {time}', { time: callClock(((since ? now - since : 0) / 1000) | 0) })
  return (
    <div className={s.bar} role="status" aria-live="polite" aria-label={t('Llamada con {name}', { name })}>
      <span className={s.icon} aria-hidden="true">
        <Phone size={17} />
      </span>
      <span className={s.text}>
        <strong translate="no">{name}</strong>
        <small>{line}</small>
      </span>
      <span className={s.actions}>
        {phase === 'active' && (
          <button
            type="button"
            className={cx(s.btn, muted && s.on)}
            onClick={toggleMute}
            aria-pressed={muted}
            aria-label={muted ? t('Activar micrófono') : t('Silenciar micrófono')}
            title={muted ? t('Activar micrófono') : t('Silenciar micrófono')}
          >
            {muted ? <MicOff size={17} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className={cx(s.btn, s.hang)} onClick={() => void hangUp()} aria-label={t('Colgar')} title={t('Colgar')}>
          <PhoneOff size={17} aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
