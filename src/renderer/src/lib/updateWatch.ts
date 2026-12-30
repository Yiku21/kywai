// Aviso de actualización pendiente: el botón ⚙ brilla en amarillo cuando hay una versión nueva de kywai.
// Lo que sabe el motor (la app de este equipo o el servidor al que se conecta un cliente o el navegador) llega con
// updatePending() al abrir y con el evento update.pending. En el cliente de escritorio se mira además si hay una
// versión nueva de la app instalada en este equipo (la que se actualiza con «Actualizar este equipo…»).
import type { DeviceUpdateInfo, PendingUpdate, UpdateStatus } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { api, deviceUpdater } from './api'
import { anotarEspera, appPorSalir, oneButtonMode, refreshDeviceUpdate, resumeDeviceUpdate, updateReady } from './updateEquipo'

/** Cada cuánto se vuelve a preguntar al motor (él no consulta GitHub al responder: es barato). */
const ASK_EVERY_MS = 30 * 60_000
/** El cliente de escritorio pregunta por su propia versión al poco de abrir y luego cada 6 h. */
const DEVICE_FIRST_MS = 60_000
const DEVICE_EVERY_MS = 6 * 60 * 60_000
/** Con la versión del espacio lista y la de este equipo sin ver, se vuelve a mirar cada tanto. */
const DEVICE_WAIT_MS = 2 * 60_000

/** Lo que dice una búsqueda hecha a mano (⚙ → Buscar actualizaciones) también enciende o apaga el aviso. */
export function pendingFromStatus(s: UpdateStatus): PendingUpdate | null {
  const r = s.release
  if (r) {
    if (r.state === 'error') return null
    return r.state === 'current' ? { pending: false } : { pending: true, version: r.latest }
  }
  if (!s.canUpdate && s.localChanges === undefined) return null // no se pudo consultar GitHub
  return s.commits.length ? { pending: true, commits: s.commitCount ?? s.commits.length } : { pending: false }
}

/** true si el botón ⚙ debe brillar. */
export function hasPendingUpdate(st: { updatePending: PendingUpdate | null; deviceUpdate: string | null; deviceInfo?: DeviceUpdateInfo | null; cloudVersion?: string | null }): boolean {
  return updateReady(st)
}

/** Empieza a vigilar. Devuelve cómo pararlo. */
export function startUpdateWatch(): () => void {
  const timers: number[] = []
  const stops: Array<() => void> = []
  const a = api
  if (a?.updatePending) {
    const ask = (): void => {
      a.updatePending().then(
        (p) => useCowork.setState({ updatePending: p }),
        () => undefined // un servidor anterior a esto no lo sabe: sin aviso
      )
    }
    ask()
    timers.push(window.setInterval(ask, ASK_EVERY_MS))
  }
  const client = deviceUpdater()
  if (client) {
    timers.push(window.setTimeout(() => void refreshDeviceUpdate(), DEVICE_FIRST_MS))
    timers.push(window.setInterval(() => void refreshDeviceUpdate(), DEVICE_EVERY_MS))
    // Cliente con kywai Cloud: un solo aviso, cuando el espacio y este equipo tienen lista la misma versión. Si el espacio
    // dice que tiene una nueva, se mira este equipo al momento (lo visto antes ya no vale) y, mientras no coincidan,
    // se vuelve a mirar cada pocos minutos.
    let seen = ''
    let espera: boolean | null = null
    const unsubscribe = useCowork.subscribe((st) => {
      const p = st.updatePending
      // Sin mirar aún este equipo no se sabe: no se toca lo apuntado.
      if (client.ventana && p && (!p.pending || st.deviceInfo)) {
        const falta = appPorSalir(p, st.deviceInfo)
        if (falta !== espera) anotarEspera((espera = falta))
      }
      const key = p?.pending && p.cloud ? `${p.version ?? '?'}` : ''
      if (key === seen) return
      seen = key
      if (!key || !oneButtonMode(p)) return
      useCowork.setState({ deviceInfo: null })
      void refreshDeviceUpdate()
    })
    timers.push(
      window.setInterval(() => {
        const st = useCowork.getState()
        if (oneButtonMode(st.updatePending) && st.updatePending?.pending && !updateReady(st)) void refreshDeviceUpdate()
      }, DEVICE_WAIT_MS)
    )
    stops.push(unsubscribe)
  }
  // «Actualizar ahora» de kywai Cloud dejó pendiente la app de este equipo (la página se recargó con la versión nueva).
  const stopDevice = resumeDeviceUpdate()
  return () => {
    timers.forEach((id) => window.clearInterval(id))
    stopDevice()
    stops.forEach((f) => f())
  }
}
