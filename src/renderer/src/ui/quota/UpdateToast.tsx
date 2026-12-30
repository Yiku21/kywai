import { useMemo, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { useCowork } from '@/store/cowork'
import { useLocalSetup } from '@/lib/localAutoSetup'
import { api, deviceUpdater, isEscritorio } from '@/lib/api'
import { UpdateDialog } from '../header/UpdateDialog'
import { cloudUpdateNow, oneButtonMode, updateNotice } from '@/lib/updateEquipo'
import { instalarEnEsteEquipo } from '@/lib/instalarEquipo'
import { InstalandoEquipo } from '../header/InstalandoEquipo'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './LocalSetupToast.module.css'
import { CloudUpdateProgress } from './CloudUpdateProgress'

const LATER_KEY = 'kywai.nubeLuego.'
/** «Luego» calla el aviso un día: la versión nueva solo se pone cuando tú lo pidas, así que vuelve a recordártelo. */
const LATER_MS = 24 * 60 * 60_000

function laterChosen(version: string): boolean {
  try {
    const at = Number(localStorage.getItem(LATER_KEY + version))
    return Number.isFinite(at) && at > 0 && Date.now() - at < LATER_MS
  } catch {
    return false
  }
}

/**
 * El único aviso de versión nueva (dentro de la app, con el estilo de kywai; ya no sale el cuadro nativo de Windows).
 *
 * - kywai Cloud (1.30.10): el servidor deja la versión preparada y no cambia tu espacio hasta que tú lo pidas (24 nov
 *   2026): «Actualizar ahora» o «Luego». «Luego» calla el aviso un día. «Actualizar ahora» se lo dice al servidor, que lo
 *   cambia en un par de minutos; lo que estaba a medias sigue solo al volver y la página se recarga sola. En el cliente de
 *   escritorio sale cuando el espacio y este equipo tienen lista la misma versión, con una línea por cada mitad.
 * - Solo este equipo (cliente de escritorio sin nube, o con el espacio ya al día) o la app con su propio motor: «Reiniciar y
 *   actualizar» descarga si falta y cierra y abre kywai una sola vez.
 */
export function UpdateToast() {
  const pending = useCowork((st) => st.updatePending)
  const deviceSwitch = useCowork((st) => st.deviceSwitch)
  const deviceUpdate = useCowork((st) => st.deviceUpdate)
  const deviceInfo = useCowork((st) => st.deviceInfo)
  const cloudVersion = useCowork((st) => st.cloudVersion)
  const notice = useMemo(
    () => updateNotice({ updatePending: pending, deviceUpdate, deviceInfo, cloudVersion }, { oneButton: oneButtonMode(pending), client: !!deviceUpdater() }),
    [pending, deviceUpdate, deviceInfo, cloudVersion]
  )
  const equipo = useCowork((st) => st.equipoInstalando)
  const dialogoAbierto = useCowork((st) => st.dialogoActualizar)
  const instalando = !!equipo && !equipo.fallo
  const setupStep = useLocalSetup((st) => st.step)
  const version = equipo?.descarga.version || notice?.version || pending?.version || '?'
  const [hidden, setHidden] = useState<string | null>(null)
  // Cuándo se pulsó aquí: la barra sale al momento, sin esperar a que el proceso de la app conteste (1.30.48).
  const [askedAt, setAskedAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Este equipo / app local: lo que dice el proceso al pulsar «Reiniciar y actualizar».
  const [restartNote, setRestartNote] = useState<string | null>(null)
  // También si se pulsó en ⚙ → Buscar actualizaciones o antes de recargar la página: lo sabe el proceso de la app.
  const asked = askedAt !== null || typeof pending?.pedido === 'number'
  const cloud = !!pending?.pending && !!pending.cloud
  // kywai 2.0 (Tauri): la ventana descarga e instala; el aviso abre ⚙ → Buscar actualizaciones, con su barra.
  const [dialogo, setDialogo] = useState(false)
  if (dialogo) return <UpdateDialog onClose={() => setDialogo(false)} />

  // Con el diálogo de Actualizaciones abierto, este aviso diría lo mismo dos veces (26 dic 2026).
  if (dialogoAbierto) return null
  // Si ya se pulsó, la barra de progreso sigue aunque este equipo ya no tenga nada pendiente.
  if (!notice && !(cloud && asked) && !restartNote && !equipo) return null
  // La misma esquina que los avisos del agente local: mientras sale uno de esos, este espera.
  if (setupStep || deviceSwitch) return null
  if (hidden === version || (!asked && !restartNote && !equipo && laterChosen(version))) return null

  const later = (): void => {
    try {
      localStorage.setItem(LATER_KEY + version, String(Date.now()))
    } catch {
      /* sin almacenamiento: solo se cierra ahora */
    }
    setHidden(version)
  }

  const now = async (): Promise<void> => {
    setError(null)
    setAskedAt(Date.now())
    try {
      const msg = await cloudUpdateNow()
      if (msg) {
        setError(msg)
        setAskedAt(null)
      }
    } catch (e) {
      setError(errorText(e))
      setAskedAt(null)
    }
  }

  // Solo este equipo o la app local: un solo reinicio. El proceso descarga si falta, avisa con su ventanita y reabre kywai.
  const restart = async (): Promise<void> => {
    setError(null)
    if ((notice?.kind === 'device' || equipo) && deviceUpdater()?.ventana) {
      // App 2.0: la barra dice cómo va y, si falla, el botón vuelve.
      await instalarEnEsteEquipo(version).catch((e: unknown) => setError(errorText(e)))
      return
    }
    setRestartNote(t('Preparando la versión {version}: kywai se reabre sola.', { version }))
    try {
      const install = notice?.kind === 'device' ? deviceUpdater()?.installUpdate : api?.applyUpdate
      const msg = await install?.()
      if (typeof msg === 'string' && msg) {
        // En el cliente, el texto que vuelve cuenta qué está pasando («Instalando…»); en la app local, un texto es un fallo.
        if (notice?.kind === 'device') setRestartNote(msg)
        else {
          setError(msg)
          setRestartNote(null)
        }
      }
    } catch (e) {
      setError(errorText(e))
      setRestartNote(null)
    }
  }

  const title = version !== '?' ? t('Hay una versión nueva de kywai ({version})', { version }) : t('Hay una versión nueva de kywai')
  const showCloudBar = cloud && asked

  return (
    <div className={s.toast} role="status" aria-live="polite">
      <span className={s.icon} aria-hidden="true">
        <RefreshCw size={15} />
      </span>
      <div className={s.body}>
        <span className={s.title}>{title}</span>
        {showCloudBar && pending ? (
          <CloudUpdateProgress pending={pending} askedAt={askedAt} />
        ) : equipo && instalando ? (
          <InstalandoEquipo equipo={equipo} className={s.text} />
        ) : restartNote ? (
          <span className={s.text}>{restartNote}</span>
        ) : notice?.kind === 'cloud' ? (
          <>
            <span className={s.text}>{t('Se pone cuando tú quieras: tarda unos 30 s y lo que tengas en marcha sigue solo.')}</span>
            {oneButtonMode(pending) && <span className={s.text}>{t('Se actualizan tu espacio y este equipo a la vez: después kywai se reabre sola.')}</span>}
            {error && <span className={s.text}>{error}</span>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => void now()}>
                {t('Actualizar ahora')}
              </button>
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={later}>
                {t('Luego')}
              </button>
            </div>
          </>
        ) : (
          <>
            {equipo ? <InstalandoEquipo equipo={equipo} className={s.text} /> : <span className={s.text}>
              {isEscritorio
                ? t('Descárgala cuando quieras: verás cómo va y, al instalarla, kywai se reinicia sola.')
                : t('Tarda unos segundos: kywai se cierra y se vuelve a abrir sola, una sola vez. Lo que tengas en marcha sigue solo.')}
            </span>}
            {error && <span className={s.text}>{error}</span>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => (isEscritorio ? setDialogo(true) : void restart())}>
                {isEscritorio ? t('Ver actualización') : deviceUpdater()?.ventana ? t('Actualizar ahora') : t('Reiniciar y actualizar')}
              </button>
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={later}>
                {t('Luego')}
              </button>
            </div>
          </>
        )}
      </div>
      <button type="button" className={s.close} onClick={asked || restartNote || equipo ? () => setHidden(version) : later} aria-label={t('Cerrar')}>
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  )
}
