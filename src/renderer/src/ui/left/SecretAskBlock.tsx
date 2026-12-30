import { useState } from 'react'
import { CircleCheck, ExternalLink, Globe, KeyRound, LoaderCircle, X } from 'lucide-react'
import type { ChatSecretAsk } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { api, isWeb } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './Messages.module.css'
import f from './SecretAskBlock.module.css'

/**
 * Un agente necesita una clave que el proyecto no tiene (src/main/pedirSecreto.ts): el cuadro para escribirla aquí
 * mismo. Se guarda cifrada en los Secretos del proyecto con su nombre y el agente sigue con ella sin verla; el valor no
 * entra en el chat. «No la tengo» le dice que siga sin ella. El mismo cuadro está en «Te necesita».
 */
export function SecretAskBlock({ ask }: { ask: ChatSecretAsk }) {
  const live = useCowork((st) => st.mode === 'live')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState<'save' | 'decline' | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (ask.state !== 'pending') {
    return (
      <p className={cx(s.permissionDone, ask.state === 'declined' && s.permissionDenied)}>
        {ask.state === 'declined' ? <X size={14} aria-hidden="true" /> : <CircleCheck size={14} aria-hidden="true" />}
        {ask.state === 'declined' ? t('Sigue sin esa clave') : t('Guardada como {name} en los Secretos del proyecto', { name: ask.name })}
      </p>
    )
  }
  const canAct = !!api && live && !busy
  const ok = value.trim().length > 0
  function act(kind: 'save' | 'decline'): void {
    const a = api
    if (!a || busy || (kind === 'save' && !ok)) return
    setBusy(kind)
    setError(null)
    a.actInbox(ask.inboxId, kind === 'save' ? 'secret-save' : 'secret-decline', kind === 'save' ? { text: value } : undefined).then(
      () => {
        setBusy(null)
        setValue('')
      },
      (e) => {
        setBusy(null)
        setError(errorText(e))
      }
    )
  }
  /** La página donde se inicia sesión y se copia la clave: en el navegador de kywai (al lado del chat). */
  function openInKywai(url: string): void {
    const a = api
    if (!a) return
    useCowork.getState().setBrowserOpen(true)
    a.browserNavigate(url).catch((e) => setError(errorText(e)))
  }
  /** …o en el navegador del usuario (en la web, una pestaña nueva). */
  function openOutside(url: string): void {
    if (!api || isWeb) {
      window.open(url, '_blank', 'noopener,noreferrer')
      return
    }
    api.openExternal(url).catch((e) => setError(errorText(e)))
  }
  const spin = (k: 'save' | 'decline') => busy === k && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />
  // Con la página donde se saca: dos pasos numerados (abrirla e iniciar sesión, pegar la clave). Sin ella, solo el segundo.
  const steps = !!ask.url
  return (
    <form
      className={f.box}
      aria-label={t('Clave que pide el agente')}
      onSubmit={(e) => {
        e.preventDefault()
        act('save')
      }}
    >
      {ask.url && (
        <div className={f.step}>
          <span className={f.num} aria-hidden="true">
            1
          </span>
          <div className={f.body}>
            <span className={f.title}>{t('Inicia sesión en {host} y copia la clave', { host: hostName(ask.url) })}</span>
            <div className={f.buttons}>
              <button type="button" className={cx(u.btn, u.btnSm)} disabled={!api} onClick={() => openInKywai(ask.url!)}>
                <Globe size={14} aria-hidden="true" />
                {t('Abrir en el navegador de kywai')}
              </button>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => openOutside(ask.url!)}>
                <ExternalLink size={14} aria-hidden="true" />
                {t('Abrir en mi navegador')}
              </button>
            </div>
          </div>
        </div>
      )}
      <div className={f.step}>
        {steps ? (
          <span className={f.num} aria-hidden="true">
            2
          </span>
        ) : (
          <KeyRound size={16} aria-hidden="true" className={f.icon} />
        )}
        <div className={f.body}>
          <label className={f.title} htmlFor={`clave-${ask.inboxId}`}>
            {t('Pégala aquí como')} <span className={f.name}>{ask.name}</span>
            {ask.host && <span className={f.host}> · {t('solo para {host}', { host: ask.host })}</span>}
          </label>
          <div className={f.row}>
            <input
              id={`clave-${ask.inboxId}`}
              className={f.field}
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={8192}
              value={value}
              disabled={!canAct}
              placeholder={t('Pega aquí el valor de {name}', { name: ask.name })}
              onChange={(e) => setValue(e.target.value)}
            />
            <button type="submit" className={cx(u.btn, u.btnPrimary)} disabled={!canAct || !ok}>
              {spin('save')}
              {t('Guardar')}
            </button>
          </div>
          <div className={f.foot}>
            <span className={f.hint}>{t('Se guarda cifrada en Secretos. El agente la usa sin verla.')}</span>
            <button type="button" className={f.link} disabled={!canAct} onClick={() => act('decline')}>
              {spin('decline')}
              {t('No la tengo')}
            </button>
          </div>
          {error && <span className={s.permissionError}>{error}</span>}
        </div>
      </div>
    </form>
  )
}

function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
