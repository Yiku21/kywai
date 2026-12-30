import { useEffect, useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { browserPlatform } from '@shared/loginGuide'
import { isEscritorio, isNubeEnLaApp, nubeClienteApi } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import { toBody } from '../common/toBody'
import { leerEleccion } from './entrada'
import { enLaAppDeEscritorio, micPermissionState, PermisoMicrofono, type MicState } from './PermisoMicrofono'
import u from '../common/ui.module.css'
import f from './FirstAgent.module.css'

/** Ya se enseñó en este equipo (o ya estaba todo permitido): no vuelve a salir sola. */
export const PERMISOS_KEY = 'kywai.permisos.vistos'

function visto(): boolean {
  try {
    return localStorage.getItem(PERMISOS_KEY) === '1'
  } catch {
    return true
  }
}

function marcarVisto(): void {
  try {
    localStorage.setItem(PERMISOS_KEY, '1')
  } catch {
    /* Sin almacenamiento: saldrá otra vez la próxima. */
  }
}

/**
 * «Permisos de kywai» (21 dic 2026: «al instalar la app en Mac o Windows tiene que pedirte los permisos y guiarte en
 * el paso a paso para los que no saben»). Sale una vez en la app de escritorio de Mac y Windows, cuando ya no hay otra
 * ventana encima (inicio de sesión, primer agente…) y antes de la introducción, que espera a que se cierre. Si el
 * sistema ya dice que el micrófono está permitido, no sale. Se vuelve a abrir desde Ajustes → Sonido y voz.
 */
export function PermisosPrimeraVez() {
  const listo = useCowork((st) => st.hasBackend && st.configLoaded)
  const [abierto, setAbierto] = useState(false)
  const [mic, setMic] = useState<MicState>('unknown')

  useEffect(() => {
    const plataforma = browserPlatform()
    if (!listo || visto() || navigator.webdriver || !enLaAppDeEscritorio() || plataforma === 'linux') return
    let timer = 0
    let vivo = true
    let vueltas = 0
    const intentar = async (): Promise<void> => {
      // Primero «Inicia sesión» (app recién instalada) y cualquier otra ventana: esta espera su turno. Si la elección no
      // llega a guardarse (un fallo al leer los proyectos), al minuto deja de esperarla.
      vueltas++
      const entradaPendiente =
        vueltas < 60 && isEscritorio && !isNubeEnLaApp && !!nubeClienteApi() && leerEleccion(window.localStorage) === null
      if (entradaPendiente || document.querySelector('[aria-modal="true"]')) {
        timer = window.setTimeout(() => void intentar(), 1000)
        return
      }
      if ((await micPermissionState()) === 'granted') {
        marcarVisto()
        return
      }
      if (vivo) setAbierto(true)
    }
    timer = window.setTimeout(() => void intentar(), 1500)
    return () => {
      vivo = false
      window.clearTimeout(timer)
    }
  }, [listo])

  if (!abierto) return null

  const cerrar = (): void => {
    marcarVisto()
    setAbierto(false)
  }
  const mac = browserPlatform() === 'mac'

  return toBody(
    <div className={f.backdrop} role="dialog" aria-modal="true" aria-labelledby="permisos-title">
      <div className={f.dialog}>
        <div className={f.body} style={{ paddingTop: 22 }}>
          <h2 id="permisos-title" className={f.title}>
            <ShieldCheck size={22} aria-hidden="true" style={{ verticalAlign: '-3px', marginRight: 8 }} />
            {t('Permisos de kywai')}
          </h2>
          <p className={f.lead}>
            {mac
              ? t('Para hablar con kywai y dictar, el Mac tiene que dejar a kywai usar el micrófono. Pulsa «Probar el micrófono»: si el Mac pregunta, pulsa «Permitir». Si no, te guío paso a paso.')
              : t('Para hablar con kywai y dictar, Windows tiene que dejar a kywai usar el micrófono. Pulsa «Probar el micrófono»: si Windows pregunta, pulsa «Permitir». Si no, te guío paso a paso.')}
          </p>
          <PermisoMicrofono onChange={setMic} />
          {mic === 'ok' && <p className={f.ok}>{t('¡Listo! Ya puedes hablar con kywai.')}</p>}
          {mac && (
            <p className={f.lead} style={{ fontSize: 13 }}>
              {t('Si un agente necesita usar tu Mac (ratón, teclado o ver la pantalla), kywai te pedirá Accesibilidad y Grabación de pantalla en ese momento, con los pasos.')}
            </p>
          )}
          <p className={f.lead} style={{ fontSize: 12 }}>
            {t('Puedes volver aquí cuando quieras desde Ajustes → Sonido y voz.')}
          </p>
        </div>
        <footer className={f.foot}>
          <button type="button" className={cx(u.btn, u.btnGhost)} onClick={cerrar}>
            {t('Ahora no')}
          </button>
          <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={cerrar}>
            {mic === 'ok' ? t('Seguir') : t('Hecho')}
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </footer>
      </div>
    </div>
  )
}
