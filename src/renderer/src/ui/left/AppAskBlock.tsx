import { useState } from 'react'
import { CircleCheck, LoaderCircle, RefreshCw, X } from 'lucide-react'
import type { ChatAppAsk } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import { Logo } from '../settings/ConnectorsPieces'
import { logoDeApp } from '../settings/logosApps'
import { openSettingsAt } from '../settings/openSettings'
import u from '../common/ui.module.css'
import s from './Messages.module.css'
import f from './SecretAskBlock.module.css'

/**
 * Un agente necesita una app sin conectar (src/main/pedirApp.ts): un botón abre su inicio de sesión y, al terminar, la
 * tarea sigue sola. Si necesita crear o enviar, el botón lo dice y al lado está «solo para leer».
 */
export function AppAskBlock({ ask }: { ask: ChatAppAsk }) {
  const live = useCowork((st) => st.mode === 'live')
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  if (ask.state !== 'pending') {
    const no = ask.state === 'declined'
    return (
      <p className={cx(s.permissionDone, no && s.permissionDenied)}>
        {no ? <X size={14} aria-hidden="true" /> : <CircleCheck size={14} aria-hidden="true" />}
        {no
          ? t('Sigue sin {app}', { app: ask.name })
          : ask.state === 'readonly'
            ? t('{app} está conectada, solo para leer', { app: ask.name })
            : t('{app} ya está conectada', { app: ask.name })}
      </p>
    )
  }
  const canAct = !!api?.conectarAppPedida && live && !busy
  const error = failed ?? ask.error
  // Si el intento falló, la página abierta ya no vale: vuelven los botones.
  const waiting = !error && !ask.connected ? url : null
  async function run(fn: () => Promise<unknown>): Promise<void> {
    if (!canAct) return
    setBusy(true)
    setFailed(null)
    try {
      await fn()
    } catch (e) {
      setFailed(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const connect = (act: boolean): void =>
    void run(async () => {
      if (ask.via === 'ajustes' && !ask.connected) openSettingsAt('connectors')
      const page = await api!.conectarAppPedida!(ask.inboxId, act)
      setUrl(page)
      if (page) await api!.openExternal(page)
    })
  const primary = ask.connected
    ? t('Dejar que cree y envíe')
    : ask.via === 'ajustes'
      ? t('Abrir Conectores')
      : ask.act
        ? t('Conectar y dejar que cree y envíe')
        : t('Conectar')
  const note = ask.connected
    ? t('{app} está conectada, pero solo para leer. Borrar está siempre bloqueado.', { app: ask.name })
    : ask.via === 'ajustes'
      ? t('Se conecta en Ajustes → Conectores. Al terminar, la tarea sigue sola.')
      : ask.act
        ? t('Inicias sesión en {app} y la tarea sigue sola. Borrar está siempre bloqueado.', { app: ask.name })
        : t('Inicias sesión en {app} y la tarea sigue sola. Solo podrá leer.', { app: ask.name })
  return (
    <div className={f.box} role="group" aria-label={t('Conectar {app}', { app: ask.name })}>
      <div className={f.step}>
        <Logo app={{ slug: ask.slug, name: ask.name, logo: logoDeApp(ask.slug) }} small />
        <div className={f.body}>
          <span className={f.title}>{t('Conectar {app}', { app: ask.name })}</span>
          {waiting ? (
            <>
              <span className={f.hint} role="status">
                <RefreshCw size={12} aria-hidden="true" className={u.spin} /> {t('Autoriza {app} en la página que se ha abierto. La tarea seguirá sola en cuanto termines.', { app: ask.name })}
              </span>
              <div className={f.buttons}>
                <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void run(() => api!.openExternal(waiting))}>
                  {t('Abrir otra vez')}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className={f.hint}>{note}</span>
              <div className={f.buttons}>
                <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!canAct} onClick={() => connect(ask.act)}>
                  {busy && <LoaderCircle size={14} aria-hidden="true" className={u.spin} />}
                  {primary}
                </button>
                {ask.act && (ask.connected || ask.via !== 'ajustes') && (
                  <button type="button" className={cx(u.btn, u.btnSm)} disabled={!canAct} onClick={() => connect(false)}>
                    {t('Solo para leer')}
                  </button>
                )}
              </div>
            </>
          )}
          <div className={f.foot}>
            {ask.via === 'ajustes' || ask.connected ? (
              <span />
            ) : (
              <button type="button" className={f.link} onClick={() => openSettingsAt('connectors')}>
                {t('¿No funciona? Ábrelo en Conectores')}
              </button>
            )}
            <button type="button" className={f.link} disabled={!canAct} onClick={() => void run(() => api!.actInbox(ask.inboxId, 'app-decline'))}>
              {t('Ahora no')}
            </button>
          </div>
          {error && (
            <span className={s.permissionError} role="alert">
              {error}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
