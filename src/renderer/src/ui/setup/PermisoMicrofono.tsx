import { useCallback, useEffect, useState } from 'react'
import { Check, LoaderCircle, Mic, MicOff, RefreshCw, Settings, X } from 'lucide-react'
import { browserPlatform } from '@shared/loginGuide'
import { isMicDenied, isMicMissing, micSteps } from '@shared/micPermission'
import { api, isEscritorio, isNubeEnLaApp, isWeb } from '@/lib/api'
import { t } from '@/lib/i18n'
import { pedirOrdenNativa } from '@/lib/ordenNativa'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './PermisoMicrofono.module.css'

/** Cómo está el micrófono: sin probar, preguntando, concedido, negado por el sistema o sin micrófono conectado. */
export type MicState = 'unknown' | 'asking' | 'ok' | 'denied' | 'missing'

/** ¿Es la ventana de la app de escritorio de este equipo (la que puede abrir sus Ajustes)? */
export const enLaAppDeEscritorio = (): boolean => !isWeb || isEscritorio || isNubeEnLaApp

/** Tu espacio de la nube dentro de la app: los Ajustes de este equipo los abre la ventana (src-tauri/src/lib.rs, `/microfono`). */
const AJUSTES_MICRO = 'https://kywai-equipo.invalid/microfono'
const ventanaAbreAjustes = (): boolean => (window as { __KYWAI_AJUSTES_MICRO__?: number }).__KYWAI_AJUSTES_MICRO__ === 1

/** Lo que dice el sistema del micrófono sin preguntar nada (null si el navegador no lo cuenta). */
export async function micPermissionState(): Promise<'granted' | 'denied' | 'prompt' | null> {
  try {
    const st = await navigator.permissions?.query({ name: 'microphone' as PermissionName })
    return st ? (st.state as 'granted' | 'denied' | 'prompt') : null
  } catch {
    return null
  }
}

/** Abre el micrófono un momento (el sistema pregunta si hace falta) y lo suelta. */
export async function probarMicrofono(): Promise<MicState> {
  if (!navigator.mediaDevices?.getUserMedia) return 'denied'
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((tr) => tr.stop())
    return 'ok'
  } catch (e) {
    const raw = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
    if (isMicMissing(raw)) return 'missing'
    if (isMicDenied(raw)) return 'denied'
    return 'denied'
  }
}

/**
 * El micrófono, paso a paso: «Probar el micrófono» hace que el sistema pregunte; si dice que no, salen los pasos de
 * este sistema (Mac o Windows) y «Abrir Ajustes del micrófono», que abre el ajuste justo. `start` = estado de partida
 * (la voz ya sabe que se negó). `onChange` avisa de cada resultado; con `onClose` sale una ✕ para quitarlo.
 */
export function PermisoMicrofono({ compact, start = 'unknown', onChange, onClose }: { compact?: boolean; start?: MicState; onChange?: (st: MicState) => void; onClose?: () => void }) {
  const [state, setState] = useState<MicState>(start)
  const [opened, setOpened] = useState(false)
  const platform = browserPlatform()
  const canOpen = enLaAppDeEscritorio() && platform !== 'linux' && (isNubeEnLaApp ? ventanaAbreAjustes() : !!api?.openPrivacySettings)

  const set = useCallback(
    (st: MicState) => {
      setState(st)
      onChange?.(st)
    },
    [onChange]
  )

  // Si el sistema ya dice «concedido», no hace falta probar nada.
  useEffect(() => {
    if (start !== 'unknown') return
    let vivo = true
    void micPermissionState().then((p) => {
      if (vivo && p === 'granted') set('ok')
    })
    return () => {
      vivo = false
    }
  }, [start, set])

  const probar = async (): Promise<void> => {
    set('asking')
    set(await probarMicrofono())
  }

  const abrir = async (): Promise<void> => {
    setOpened(true)
    if (isNubeEnLaApp) {
      pedirOrdenNativa(AJUSTES_MICRO)
      return
    }
    try {
      await api?.openPrivacySettings?.('microphone')
    } catch {
      /* Si no se abre, los pasos siguen diciendo dónde está. */
    }
  }

  const bad = state === 'denied' || state === 'missing'
  const label =
    state === 'ok'
      ? t('Permitido')
      : state === 'asking'
        ? t('Esperando tu respuesta… pulsa «Permitir» si sale un aviso.')
        : state === 'missing'
          ? t('No hay ningún micrófono conectado. Conecta uno (o unos auriculares con micrófono) y vuelve a probar.')
          : state === 'denied'
            ? t('kywai no tiene permiso para usar el micrófono.')
            : t('Para hablar con kywai y dictar.')

  return (
    <div className={cx(s.box, compact && s.compact)}>
      <div className={s.top}>
        <span className={cx(s.icon, state === 'ok' && s.iconOk, bad && s.iconBad)} aria-hidden="true">
          {state === 'ok' ? <Check size={16} /> : bad ? <MicOff size={16} /> : <Mic size={16} />}
        </span>
        <span className={s.what}>
          <strong>{t('Micrófono')}</strong>
          <span className={cx(s.state, state === 'ok' && s.stateOk, bad && s.stateBad)} role="status">
            {label}
          </span>
        </span>
        {onClose && (
          <button type="button" className={cx(u.iconBtn, s.close)} onClick={onClose} aria-label={t('Cerrar')} title={t('Cerrar')}>
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {state === 'denied' && (
        <ol className={s.steps}>
          {micSteps(platform)
            .filter((step) => canOpen || !step.startsWith('Pulsa «Abrir Ajustes'))
            .map((step) => (
              <li key={step}>{t(step)}</li>
            ))}
        </ol>
      )}

      {state !== 'ok' && (
        <div className={s.actions}>
          {state === 'denied' && canOpen && (
            <button type="button" className={cx(u.btn, opened ? u.btnGhost : u.btnPrimary)} onClick={() => void abrir()}>
              <Settings size={14} aria-hidden="true" />
              {t('Abrir Ajustes del micrófono')}
            </button>
          )}
          <button
            type="button"
            className={cx(u.btn, state === 'denied' && canOpen && !opened ? u.btnGhost : u.btnPrimary)}
            disabled={state === 'asking'}
            onClick={() => void probar()}
          >
            {state === 'asking' ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : bad ? <RefreshCw size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
            {bad ? t('Probar otra vez') : t('Probar el micrófono')}
          </button>
        </div>
      )}
    </div>
  )
}
