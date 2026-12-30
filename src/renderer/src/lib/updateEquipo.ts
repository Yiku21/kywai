// «Actualizar ahora» en kywai Cloud desde la app de escritorio conectada (cliente): actualiza también la app de este equipo.
//
// El espacio de la nube se cambia en unos 20 s y la página se recarga sola con la versión nueva. La app de este equipo
// es otra cosa (se actualiza desde las Releases de GitHub), así que antes quedaban en versiones distintas hasta que
// alguien iba a ⚙ → Ajustes → Acerca de → «Actualizar este equipo». Ahora, al pulsar «Actualizar ahora», se deja una
// marca (vale 30 min, sobrevive a la recarga de la página) y, cuando el espacio ya no tiene nada pendiente, se busca
// la versión de este equipo y, si hay una más nueva, se descarga, se instala y kywai se reabre sola.
// Solo se instala porque la persona pulsó el botón: nunca por su cuenta.
import type { ClientUpdateState, DeviceUpdateInfo, PendingUpdate } from '@shared/types'
import { api, deviceUpdater } from './api'
import { useCowork } from '@/store/cowork'
import { instalarEnEsteEquipo } from './instalarEquipo'

export const WANT_KEY = 'kywai.tambienEquipo'
/** La marca caduca: si el espacio no termina de actualizarse en este tiempo, se olvida. */
export const WANT_MS = 30 * 60_000
const POLL_MS = 5000

function readWant(): number | null {
  try {
    const at = Number(localStorage.getItem(WANT_KEY))
    return Number.isFinite(at) && at > 0 ? at : null
  } catch {
    return null
  }
}

/** true si se pulsó «Actualizar ahora» hace poco y falta mirar la app de este equipo. */
export function deviceUpdateWanted(now = Date.now()): boolean {
  const at = readWant()
  return at !== null && now - at < WANT_MS
}

export function wantDeviceUpdate(now = Date.now()): void {
  try {
    localStorage.setItem(WANT_KEY, String(now))
  } catch {
    /* sin almacenamiento: solo vale mientras no se recargue la página */
  }
}

export function clearDeviceUpdateWanted(): void {
  try {
    localStorage.removeItem(WANT_KEY)
  } catch {
    /* nada que quitar */
  }
}

export interface DeviceUpdateDeps {
  /** El espacio de la nube sigue esperando su actualización (true), ya no (false) o no se sabe (null). */
  cloudPending: () => Promise<boolean | null>
  check: () => Promise<ClientUpdateState | null>
  install: () => Promise<unknown>
  onAvailable: (latest: string) => void
}

/**
 * Un paso: 'none' si no hay nada que hacer, 'wait' si el espacio aún se está actualizando (hay que volver a mirar),
 * 'installing' si ya se pidió instalar la versión de este equipo y 'current' si este equipo ya estaba al día.
 */
export async function stepDeviceUpdate(deps: DeviceUpdateDeps, now = Date.now()): Promise<'none' | 'wait' | 'installing' | 'current'> {
  if (!deviceUpdateWanted(now)) {
    clearDeviceUpdateWanted()
    return 'none'
  }
  // Mientras el espacio se reinicia no contesta: aún no ha terminado. Antes se daba por hecho y se gastaba la marca.
  if ((await deps.cloudPending().catch(() => true)) === true) return 'wait'
  const r = await deps.check().catch(() => null)
  // No se pudo mirar la app (sin red un momento): se vuelve a probar mientras valga la marca.
  if (!r || r.state === 'error') return 'wait'
  clearDeviceUpdateWanted()
  if ( r.state !== 'available' || (!!r.latest && !!r.current && !isNewer(r.latest, r.current))) return 'current'
  deps.onAvailable(r.latest ?? '?')
  // Si esta app solo puede abrir la página de descarga (Mac abierto desde el .dmg), no se abre sola: queda el aviso del menú ⚙.
  if (r.phase === 'manual') return 'current'
  await deps.install().catch(() => undefined)
  return 'installing'
}

let running = false

/** Sigue mirando hasta que se pueda actualizar este equipo (o caduque la marca). Devuelve cómo pararlo. */
export function resumeDeviceUpdate(): () => void {
  const client = deviceUpdater()
  const check = client?.checkUpdate
  // En la app 2.0 se ve cómo va (barra en el aviso y en Actualizaciones).
  const install = client?.ventana ? () => instalarEnEsteEquipo(useCowork.getState().deviceUpdate ?? '?') : client?.installUpdate
  if (running || !check || !install || !deviceUpdateWanted()) return () => undefined
  running = true
  let timer: number | undefined
  let stopped = false
  const deps: DeviceUpdateDeps = {
    cloudPending: async () => {
      const p: PendingUpdate | null | undefined = await api?.updatePending?.()
      if (!p) return null
      return p.cloud === true && p.pending
    },
    check,
    install,
    onAvailable: (latest) => useCowork.setState({ deviceUpdate: latest })
  }
  const tick = (): void => {
    if (stopped) return
    void stepDeviceUpdate(deps).then((r) => {
      if (stopped) return
      if (r === 'wait') timer = window.setTimeout(tick, POLL_MS)
      else running = false
    })
  }
  tick()
  return () => {
    stopped = true
    running = false
    if (timer !== undefined) window.clearTimeout(timer)
  }
}

/**
 * «Actualizar ahora» de kywai Cloud: se lo pide al servidor y, en la app de escritorio, deja la marca para actualizar
 * también este equipo. Devuelve el mensaje de error del servidor ('' si va bien).
 */
export async function cloudUpdateNow(): Promise<string> {
  const a = api
  if (!a) return ''
  const also = !!deviceUpdater()
  if (also) wantDeviceUpdate()
  let msg = ''
  try {
    msg = (await a.applyUpdate()) ?? ''
  } catch (e) {
    clearDeviceUpdateWanted()
    throw e
  }
  if (msg) clearDeviceUpdateWanted()
  else if (also) resumeDeviceUpdate()
  return msg
}

/** true si «Actualizar ahora» también va a actualizar la app de este equipo (cliente de escritorio de esta versión o posterior). */
export function updatesThisDeviceToo(): boolean {
  return !!deviceUpdater()
}

/** true si en esta app «Actualizar ahora» es un solo botón para la nube y este equipo: cliente de escritorio conectado a kywai Cloud. */
export function oneButtonMode(p: PendingUpdate | null | undefined): boolean {
  return !!p?.cloud && updatesThisDeviceToo()
}

const clean = (v: string | null | undefined): string => (v ?? '').trim().replace(/^v/i, '')

/** true si la versión a es más nueva que la b (1.230.0 > 1.220.0). Sin una de las dos, false. */
export function isNewer(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = clean(a)
  const y = clean(b)
  if (!x || !y) return false
  const pa = x.split(/[.+-]/).map((n) => Number.parseInt(n, 10) || 0)
  const pb = y.split(/[.+-]/).map((n) => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return false
}

export const ESPERA_KEY = 'kywai.esperaApp'
/** Lo más que espera el espacio a la app: si no sale (un equipo que compila está apagado), se ofrece el espacio solo. */
export const ESPERA_MS = 3 * 60 * 60_000

/**
 * App 2.0: true si al espacio le toca una versión que la app de este equipo aún no puede instalar. Los instaladores salen
 * una media hora después que el espacio; pulsar «Actualizar ahora» en ese rato cambiaba solo el espacio (o ponía la app
 * anterior) y había que actualizar otra vez al salir la app (27 dic 2026).
 */
export function appPorSalir(p: PendingUpdate | null | undefined, d: DeviceUpdateInfo | null | undefined): boolean {
  if (!p?.pending || !p.cloud || !p.version || !d || d.manual) return false
  // Si no se pudo mirar la app no se bloquea el espacio: al pulsar, stepDeviceUpdate lo vuelve a intentar.
  if (d.state !== 'available' && d.state !== 'current') return false
  return isNewer(p.version, d.state === 'available' ? d.latest : d.current)
}

/** Apunta desde cuándo el espacio espera a la app (y lo borra cuando ya no espera). Sobrevive a recargar la página. */
export function anotarEspera(esperando: boolean, now = Date.now()): void {
  try {
    if (!esperando) localStorage.removeItem(ESPERA_KEY)
    else if (!Number(localStorage.getItem(ESPERA_KEY))) localStorage.setItem(ESPERA_KEY, String(now))
  } catch {
    /* sin almacenamiento */
  }
}

function esperaAgotada(now = Date.now()): boolean {
  try {
    const desde = Number(localStorage.getItem(ESPERA_KEY))
    return desde > 0 && now - desde >= ESPERA_MS
  } catch {
    return true // sin poder apuntarlo no se espera: mejor dos pasos que ninguno
  }
}

/**
 * ¿Se avisa de una versión nueva? Un solo aviso para la nube y este equipo (27 nov 2026): en el cliente de escritorio
 * con kywai Cloud solo aparece cuando el espacio tiene lista la versión nueva Y este equipo ya ve esa misma versión (o no
 * tiene nada que instalar). Mientras una de las dos falta, no se avisa. En cualquier otro caso, como siempre.
 */
export function updateReady(
  st: { updatePending: PendingUpdate | null; deviceUpdate: string | null; deviceInfo?: DeviceUpdateInfo | null; cloudVersion?: string | null },
  oneButton: boolean = oneButtonMode(st.updatePending),
  ventana: boolean = deviceUpdater()?.ventana === true
): boolean {
  const p = st.updatePending
  if (!oneButton) return !!p?.pending || !!st.deviceUpdate
  const d = st.deviceInfo
  if (!p?.pending) {
    // El espacio ya tiene esa versión o una más nueva (por ejemplo se cambió estando apagado, o el espacio va por delante
    // de la app publicada): solo falta este equipo. Antes se pedía la MISMA versión y, con el espacio en 1.230.0 y la app
    // en 1.220.0, decía para siempre «tu espacio la está preparando» (3 dic 2026).
    return !!d && d.state === 'available' && !d.manual && !!st.cloudVersion && !isNewer(d.latest, st.cloudVersion)
  }
  if (!d) return false // aún no se ha mirado este equipo
  // Este equipo ve una versión MÁS NUEVA que la que prepara el espacio: se espera a que el espacio llegue a ella.
  // Si la app publicada va por detrás del espacio, no se espera (la app nunca alcanzaría una versión que aún no salió).
  if (d.state === 'available' && !d.manual && p.version && isNewer(d.latest, p.version)) return false
  // Con la app 2.0 también se espera al revés: su versión sale siempre, pero más tarde que la del espacio.
  if (ventana && appPorSalir(p, d)) return esperaAgotada()
  return true
}

type UpdateState = { updatePending: PendingUpdate | null; deviceUpdate: string | null; deviceInfo?: DeviceUpdateInfo | null; cloudVersion?: string | null }

/** Qué aviso toca enseñar dentro de la app (un solo aviso, el de kywai; ya no hay cuadro nativo de Windows). */
export type UpdateNotice =
  /** kywai Cloud: el espacio tiene la versión nueva preparada («Actualizar ahora» la pone y, en el escritorio, también este equipo). */
  | { kind: 'cloud'; version: string }
  /** Cliente de escritorio: solo falta la app de este equipo (el espacio ya está al día o no hay nube). */
  | { kind: 'device'; version: string }
  /** App que lleva su propio motor (no cliente, no nube): la versión nueva de GitHub Releases. */
  | { kind: 'local'; version: string }

/**
 * Qué aviso sale (o null si ninguno). Sigue la regla de «un solo aviso cuando todo está listo» de updateReady: con la nube
 * y el escritorio, solo cuando el espacio y este equipo tienen lista la misma versión.
 */
export function updateNotice(st: UpdateState, ctx: { oneButton: boolean; client: boolean }): UpdateNotice | null {
  const p = st.updatePending
  if (p?.pending && p.cloud) return updateReady(st, ctx.oneButton) ? { kind: 'cloud', version: p.version ?? '' } : null
  if (!updateReady(st, ctx.oneButton)) return null
  if (ctx.client) {
    // La app instalada en este equipo (la del servidor o la de la nube): se instala desde aquí mismo.
    return st.deviceUpdate && !st.deviceInfo?.manual ? { kind: 'device', version: st.deviceUpdate } : null
  }
  return p?.pending && !p.cloud && p.version ? { kind: 'local', version: p.version } : null
}

/** Estado de cada mitad de la actualización en un cliente de escritorio con kywai Cloud, para decir qué está listo y qué falta. */
export type PartState = 'ready' | 'preparing' | 'current' | 'unknown'

export function updateParts(st: UpdateState): { version: string; space: PartState; device: PartState } | null {
  const p = st.updatePending
  const d = st.deviceInfo
  const latest = clean(p?.pending ? p.version : d?.latest ?? '')
  if (!latest) return null
  const deviceNew = !!d && d.state === 'available' && !d.manual
  let space: PartState
  if (p?.pending && p.cloud) space = 'ready'
  else if (deviceNew && isNewer(d.latest, st.cloudVersion)) space = 'preparing'
  else space = 'current'
  let device: PartState
  if (!d) device = 'unknown'
  else if (deviceNew) device = clean(d.latest) === latest ? 'ready' : 'preparing'
  else device = d.state === 'error' ? 'unknown' : 'current'
  return { version: latest, space, device }
}

/** Mira la app de este equipo y deja lo que ve en el estado (versión nueva y si está lista). */
export async function refreshDeviceUpdate(versionEspacio?: string): Promise<void> {
  const check = deviceUpdater()?.checkUpdate
  if (!check) return
  // La versión del espacio, para saber si solo falta este equipo (el servidor de kywai Cloud contesta sin consultar GitHub).
  if (!versionEspacio && oneButtonMode(useCowork.getState().updatePending)) {
    const cloud = await api?.checkForUpdates?.().then((st) => st.cloud?.version ?? null).catch(() => null)
    if (cloud) useCowork.setState({ cloudVersion: cloud })
  }
  const r = await check().catch(() => null)
  useCowork.setState(deviceStateFrom(r ?? { state: 'error', current: '' }))
}

/**
 * Lo que dice la app de este equipo, pasado al estado. Nunca se ofrece bajar de versión: si la «nueva» no es más nueva
 * que la instalada (una búsqueda vieja o una respuesta atrasada de GitHub), cuenta como al día.
 */
export function deviceStateFrom(r: ClientUpdateState): { deviceUpdate: string | null; deviceInfo: DeviceUpdateInfo } {
  const downgrade = r.state === 'available' && !!r.latest && !!r.current && !isNewer(r.latest, r.current)
  const state = downgrade ? 'current' : r.state
  return {
    deviceUpdate: state === 'available' ? (r.latest ?? '?') : null,
    deviceInfo: { state, current: r.current, latest: downgrade ? null : (r.latest ?? null), manual: r.phase === 'manual' }
  }
}
