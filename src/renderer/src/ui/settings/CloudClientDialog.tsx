import { useEffect, useState } from 'react'
import { Cloud, CloudUpload, ExternalLink, LoaderCircle, Sparkles, X } from 'lucide-react'
import type { NubeClienteEstado } from '@shared/types'
import { nubeClienteApi } from '@/lib/api'
import { MoveCloudDialog } from './MoveCloudDialog'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'

/** Lo que se dice si el enlace con Mi cuenta no salió (ya traducido). */
export function problemText(p: NonNullable<NubeClienteEstado['problem']>): string {
  if (p === 'offline') return t('No se pudo llegar a kywai Cloud. Comprueba tu conexión a internet.')
  if (p === 'busy') return t('Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.')
  if (p === 'denied') return t('Se rechazó la conexión en Mi cuenta. Si fue sin querer, vuelve a intentarlo.')
  if (p === 'expired') return t('El código caducó antes de confirmarlo. Vuelve a intentarlo.')
  return t('kywai Cloud no pudo enlazar este equipo. ¿Tienes un espacio en kywai Cloud? Míralo en Mi cuenta y vuelve a intentarlo.')
}

/** Botón grande de opción: el texto se parte en varias líneas (u.btn no lo deja) y no se sale de la ventana. */
const OPTION = { justifyContent: 'flex-start', textAlign: 'left', padding: '10px 12px', height: 'auto', whiteSpace: 'normal', minWidth: 0, width: '100%' } as const

/** La ventana pasa a tu espacio en la nube (la app de escritorio lo recuerda al volver a abrirse). */
export function openSpaceHere(origin: string): void {
  window.location.href = origin
}

/**
 * «Usar kywai Cloud en esta app» (Ajustes → General, solo la app de escritorio): esta app pasa a abrir tu espacio en la
 * nube. Primero pregunta si quieres llevar lo de este equipo (archivos, chats y ajustes de agentes) o empezar limpio.
 */
export function CloudClientDialog({ onClose }: { onClose: () => void }) {
  const api = nubeClienteApi()
  const [step, setStep] = useState<'ask' | 'move' | 'link'>('ask')
  const [st, setSt] = useState<NubeClienteEstado>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!api || step !== 'link' || !st.waiting) return
    const id = setInterval(() => {
      void api.estado().then((next) => {
        setSt(next)
        if (next.origin && !next.waiting) openSpaceHere(next.enter ?? next.origin)
      })
    }, 2000)
    return () => clearInterval(id)
  }, [step, st.waiting])

  if (!api) return null

  const useHere = (origin: string): void => {
    setError(null)
    void api.usar(origin).then(
      () => openSpaceHere(origin),
      (e) => setError(errorText(e))
    )
  }

  const linkOnly = (): void => {
    setError(null)
    setBusy(true)
    setStep('link')
    void api.enlazar().then(
      (next) => {
        setSt(next)
        setBusy(false)
      },
      (e) => {
        setError(errorText(e))
        setBusy(false)
      }
    )
  }

  const close = (): void => {
    if (step === 'link' && st.waiting) void api.cancelar()
    onClose()
  }

  if (step === 'move') return <MoveCloudDialog onClose={onClose} onUseHere={useHere} />

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="cloud-client-title" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={s.dialog}>
        <header className={s.head}>
          <Cloud size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="cloud-client-title" className={s.title}>
              {t('Usar kywai Cloud en esta app')}
            </h2>
            <p className={s.subtitle}>{t('Esta app se conecta a tu espacio en la nube: tus chats, proyectos y agentes viven allí y los usas desde aquí, también con el equipo apagado.')}</p>
          </div>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={close}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {step === 'ask' && (
            <>
              <p className={s.rowLabel}>{t('¿Quieres pasar a la nube lo que tienes en este equipo?')}</p>
              <div style={{ display: 'grid', gap: 8 }}>
                <button type="button" className={cx(u.btn)} style={OPTION} onClick={() => setStep('move')}>
                  <CloudUpload size={18} aria-hidden="true" />
                  <span style={{ minWidth: 0 }}>
                    <strong>{t('Sí, pasar mis cosas')}</strong>
                    <br />
                    <span className={s.rowHint}>{t('Tus archivos de proyectos, conversaciones y ajustes de agentes. Eliges qué carpetas se llevan y si se juntan con lo que ya hay en la nube.')}</span>
                  </span>
                </button>
                <button type="button" className={cx(u.btn)} style={OPTION} onClick={linkOnly}>
                  <Sparkles size={18} aria-hidden="true" />
                  <span style={{ minWidth: 0 }}>
                    <strong>{t('No, solo conectar')}</strong>
                    <br />
                    <span className={s.rowHint}>{t('Usas tu espacio en la nube tal como está. Lo de este equipo se queda aquí, sin tocar.')}</span>
                  </span>
                </button>
              </div>
              <p className={s.note}>{t('Puedes volver a usar este equipo cuando quieras con el botón «Este equipo» de abajo a la izquierda.')}</p>
            </>
          )}

          {step === 'link' && (
            <>
              {busy && (
                <p className={s.rowHint}>
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Un momento…')}
                </p>
              )}
              {st.waiting && st.code && (
                <>
                  {st.vuelta ? (
                    // La app recibe sola el permiso al iniciar sesión: no hay código que comprobar.
                    <p className={s.rowLabel}>{t('Inicia sesión en la pestaña que se abrió. Al terminar, kywai se abre aquí solo.')}</p>
                  ) : (
                    <>
                      <p className={s.rowLabel}>{t('Se abrió Mi cuenta en tu navegador. Inicia sesión y comprueba que muestra este mismo código:')}</p>
                      <p className={s.pinCode}>{st.code}</p>
                    </>
                  )}
                  <button type="button" className={cx(u.btn, u.btnGhost, u.btnSm)} onClick={() => void api.abrirOtraVez()}>
                    <ExternalLink size={14} aria-hidden="true" /> {t('Volver a abrir Mi cuenta')}
                  </button>
                </>
              )}
              {!busy && !st.waiting && st.problem && (
                <>
                  <p className={s.warn}>{problemText(st.problem)}</p>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={linkOnly}>
                      {t('Volver a intentarlo')}
                    </button>
                  </div>
                </>
              )}
              {!busy && !st.waiting && !st.problem && st.origin && (
                <p className={s.rowHint}>
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Abriendo tu espacio…')}
                </p>
              )}
            </>
          )}
          {error && <p className={s.warn}>{error}</p>}
        </div>
      </div>
    </div>
  )
}
