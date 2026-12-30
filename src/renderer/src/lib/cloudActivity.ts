// kywai Cloud: la interfaz le dice al espacio que alguien la está usando, para que una actualización de la nube no te
// corte mientras escribes o hablas por voz (ver src/main/cloudBusy.ts). Como mucho un aviso por minuto, y mientras la
// voz en directo está abierta, uno por minuto aunque no toques nada. Solo horas: nada de lo que escribes.
import { api, isWeb } from './api'
import { liveActive } from './liveVoice'

const EVERY_MS = 60_000

/** ¿Toca avisar? Sin efectos: se prueba sin navegador. */
export function shouldSend(last: number, now: number): boolean {
  return now - last >= EVERY_MS
}

function zone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

export function startCloudActivity(): () => void {
  const send = api?.cloudActivity
  if (!isWeb || !send) return () => undefined
  let last = 0
  const tell = (force = false): void => {
    const now = Date.now()
    if (!force && !shouldSend(last, now)) return
    last = now
    send({ voice: liveActive(), tz: zone() }).catch(() => undefined)
  }
  const onUse = (): void => tell()
  const events = ['keydown', 'pointerdown', 'touchstart', 'wheel'] as const
  for (const e of events) window.addEventListener(e, onUse, { passive: true, capture: true })
  // La voz cuenta aunque no se toque nada: mientras está abierta se avisa cada minuto.
  const id = window.setInterval(() => {
    if (liveActive()) tell(true)
  }, EVERY_MS)
  tell(true)
  return () => {
    for (const e of events) window.removeEventListener(e, onUse, { capture: true })
    window.clearInterval(id)
  }
}
