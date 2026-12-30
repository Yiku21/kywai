import { useEffect } from 'react'
import { api, isWeb } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { INTRO_EVENT, introSeen, startIntro } from './introTourPasos'

/**
 * Saca la introducción guiada la primera vez que se usa kywai en este dispositivo (después del asistente de
 * configuración y de cualquier ventana abierta, como «Novedades») y la abre cuando se pide desde ⚙.
 * No sale sola en la demo sin motor, ni cuando la página la maneja un programa (capturas y pruebas automáticas).
 */
export function IntroTour() {
  const ready = useCowork((st) => !!api && st.configLoaded && (isWeb || !!st.config.setupDone) && !st.setupOpen)

  useEffect(() => {
    const open = (): void => startIntro()
    window.addEventListener(INTRO_EVENT, open)
    return () => window.removeEventListener(INTRO_EVENT, open)
  }, [])

  useEffect(() => {
    if (!ready || introSeen() || navigator.webdriver) return
    let timer = 0
    // Espera a que la interfaz se asiente y a que no haya otra ventana encima.
    const tryStart = (): void => {
      if (document.querySelector('[aria-modal="true"]')) {
        timer = window.setTimeout(tryStart, 2000)
        return
      }
      startIntro()
    }
    timer = window.setTimeout(tryStart, 2500)
    return () => window.clearTimeout(timer)
  }, [ready])

  return null
}
