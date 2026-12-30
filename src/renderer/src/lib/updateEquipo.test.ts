import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClientUpdateState, DeviceUpdateInfo, PendingUpdate } from '@shared/types'
import { ESPERA_KEY, ESPERA_MS, WANT_KEY, WANT_MS, anotarEspera, appPorSalir, clearDeviceUpdateWanted, deviceStateFrom, deviceUpdateWanted, isNewer, stepDeviceUpdate, updateNotice, updateParts, updateReady, wantDeviceUpdate, type DeviceUpdateDeps } from './updateEquipo'

function deps(over: Partial<DeviceUpdateDeps> & { state?: ClientUpdateState } = {}): DeviceUpdateDeps & { installed: number; seen: string[] } {
  const seen: string[] = []
  const out = {
    installed: 0,
    seen,
    cloudPending: over.cloudPending ?? (async () => false),
    check: over.check ?? (async () => over.state ?? { state: 'available', current: '1.50.1', latest: '1.50.2', phase: 'downloading' }),
    install: over.install ?? (async () => {
      out.installed++
      return 'Instalando'
    }),
    onAvailable: over.onAvailable ?? ((latest: string) => void seen.push(latest))
  }
  return out
}

describe('«Actualizar ahora» también actualiza la app de este equipo', () => {
  beforeEach(() => localStorage.clear())

  it('sin la marca no hace nada', async () => {
    const d = deps()
    expect(await stepDeviceUpdate(d)).toBe('none')
    expect(d.installed).toBe(0)
  })

  it('la marca vale 30 minutos', () => {
    wantDeviceUpdate(1000)
    expect(deviceUpdateWanted(1000 + WANT_MS - 1)).toBe(true)
    expect(deviceUpdateWanted(1000 + WANT_MS)).toBe(false)
    clearDeviceUpdateWanted()
    expect(localStorage.getItem(WANT_KEY)).toBeNull()
  })

  it('espera mientras el espacio sigue actualizándose y no instala todavía', async () => {
    wantDeviceUpdate()
    const d = deps({ cloudPending: async () => true })
    expect(await stepDeviceUpdate(d)).toBe('wait')
    expect(d.installed).toBe(0)
    expect(deviceUpdateWanted()).toBe(true)
  })

  it('el espacio no contesta mientras se reinicia: espera y no gasta la marca', async () => {
    wantDeviceUpdate()
    const d = deps({ cloudPending: async () => { throw new Error('reiniciando') } })
    expect(await stepDeviceUpdate(d)).toBe('wait')
    expect(deviceUpdateWanted()).toBe(true)
  })

  it('no se pudo mirar la app: se vuelve a probar en vez de darla por actualizada', async () => {
    wantDeviceUpdate()
    let r: ClientUpdateState | null = null
    const d = deps({ check: async () => r })
    expect(await stepDeviceUpdate(d)).toBe('wait')
    r = { state: 'error', current: '1.50.1' }
    expect(await stepDeviceUpdate(d)).toBe('wait')
    r = { state: 'available', current: '1.50.1', latest: '1.50.2' }
    expect(await stepDeviceUpdate(d)).toBe('installing')
    expect(d.installed).toBe(1)
  })

  it('con el espacio al día, busca la versión de este equipo y la instala una sola vez', async () => {
    wantDeviceUpdate()
    const d = deps()
    expect(await stepDeviceUpdate(d)).toBe('installing')
    expect(d.installed).toBe(1)
    expect(d.seen).toEqual(['1.50.2'])
    // La marca se gasta: no se vuelve a instalar al recargar.
    expect(deviceUpdateWanted()).toBe(false)
    expect(await stepDeviceUpdate(d)).toBe('none')
    expect(d.installed).toBe(1)
  })

  it('si este equipo ya está al día, no instala nada', async () => {
    wantDeviceUpdate()
    const d = deps({ state: { state: 'current', current: '1.50.2' } })
    expect(await stepDeviceUpdate(d)).toBe('current')
    expect(d.installed).toBe(0)
  })

  it('si la app solo puede abrir la página de descarga, avisa pero no la abre sola', async () => {
    wantDeviceUpdate()
    const d = deps({ state: { state: 'available', current: '1.50.1', latest: '1.50.2', phase: 'manual' } })
    expect(await stepDeviceUpdate(d)).toBe('current')
    expect(d.installed).toBe(0)
    expect(d.seen).toEqual(['1.50.2'])
  })

  it('un fallo al instalar no rompe nada', async () => {
    wantDeviceUpdate()
    const install = vi.fn(async () => {
      throw new Error('sin red')
    })
    const d = deps({ install })
    expect(await stepDeviceUpdate(d)).toBe('installing')
    expect(install).toHaveBeenCalledTimes(1)
  })
})

describe('un solo aviso para la nube y este equipo', () => {
  const cloud = (version?: string) => ({ pending: true, cloud: true as const, ...(version ? { version } : {}) })
  const dev = (over: Partial<DeviceUpdateInfo> = {}): DeviceUpdateInfo => ({ state: 'available', current: '1.58.0', latest: '1.62.0', manual: false, ...over })
  const ready = (updatePending: PendingUpdate | null, deviceInfo: DeviceUpdateInfo | null, deviceUpdate: string | null = deviceInfo?.latest ?? null) => updateReady({ updatePending, deviceUpdate, deviceInfo }, true)

  it('sin un espacio de kywai Cloud, avisa como siempre (cambios del motor o de este equipo)', () => {
    expect(updateReady({ updatePending: { pending: true, version: '1.62.0' }, deviceUpdate: null }, false)).toBe(true)
    expect(updateReady({ updatePending: { pending: false }, deviceUpdate: '1.62.0' }, false)).toBe(true)
    expect(updateReady({ updatePending: { pending: false }, deviceUpdate: null }, false)).toBe(false)
  })

  it('solo este equipo tiene la versión nueva: no avisa (el espacio aún no la tiene)', () => {
    expect(ready({ pending: false, cloud: true }, dev())).toBe(false)
  })

  it('el espacio ya está en la versión nueva (sin nada pendiente) y solo falta este equipo: avisa; si el espacio va por otra versión, no', () => {
    const idle = { pending: false, cloud: true as const }
    const withCloud = (cloudVersion: string | null, d: DeviceUpdateInfo | null) => updateReady({ updatePending: idle, deviceUpdate: d?.latest ?? null, deviceInfo: d, cloudVersion }, true)
    expect(withCloud('1.62.0', dev())).toBe(true)
    expect(withCloud('v1.62.0', dev())).toBe(true)
    expect(withCloud('1.58.0', dev())).toBe(false)
    expect(withCloud(null, dev())).toBe(false)
    expect(withCloud('1.62.0', dev({ manual: true }))).toBe(false)
    expect(withCloud('1.62.0', dev({ state: 'current', latest: null, current: '1.62.0' }))).toBe(false)
  })

  it('solo el espacio la tiene: no avisa hasta mirar este equipo, y tampoco si este equipo ve otra versión', () => {
    expect(ready(cloud('1.62.0'), null)).toBe(false)
    expect(ready(cloud('1.62.0'), dev({ latest: '1.63.0' }))).toBe(false)
  })

  it('los dos con la misma versión lista: avisa (aunque una lleve «v» delante)', () => {
    expect(ready(cloud('1.62.0'), dev())).toBe(true)
    expect(ready(cloud('1.62.0'), dev({ latest: 'v1.62.0' }))).toBe(true)
  })

  it('este equipo ya tiene la versión o no puede instalarse solo: no se espera', () => {
    expect(ready(cloud('1.62.0'), dev({ state: 'current', current: '1.62.0', latest: null }), null)).toBe(true)
    expect(ready(cloud('1.62.0'), dev({ manual: true, latest: '1.63.0' }))).toBe(true)
    expect(ready(cloud('1.62.0'), dev({ state: 'error', current: '', latest: null }), null)).toBe(true)
    expect(ready(cloud('1.62.0'), dev({ state: 'unsupported', latest: null }), null)).toBe(true)
  })
})

describe('un solo aviso: qué se enseña y qué está listo', () => {
  const info = (latest: string | null, state: DeviceUpdateInfo['state'] = latest ? 'available' : 'current'): DeviceUpdateInfo => ({ state, current: '1.126.0', latest, manual: false })
  const space = (version: string): PendingUpdate => ({ pending: true, cloud: true, version })

  it('nube + escritorio: solo avisa cuando el espacio y este equipo tienen lista la misma versión', () => {
    const base = { updatePending: space('1.127.0'), deviceUpdate: null as string | null, cloudVersion: '1.126.0' }
    // Este equipo aún sin mirar, o viendo otra versión: no hay aviso.
    expect(updateNotice({ ...base, deviceInfo: null }, { oneButton: true, client: true })).toBeNull()
    expect(updateNotice({ ...base, deviceUpdate: '1.127.1', deviceInfo: info('1.127.1') }, { oneButton: true, client: true })).toBeNull()
    // Las dos lo tienen: un aviso de nube.
    expect(updateNotice({ ...base, deviceUpdate: '1.127.0', deviceInfo: info('1.127.0') }, { oneButton: true, client: true })).toEqual({ kind: 'cloud', version: '1.127.0' })
  })

  it('el espacio aún no la tiene y el equipo sí: ningún aviso (antes salía el cuadro nativo de Windows)', () => {
    const st = { updatePending: { pending: false }, deviceUpdate: '1.127.0', deviceInfo: info('1.127.0'), cloudVersion: '1.126.0' }
    expect(updateNotice(st, { oneButton: true, client: true })).toBeNull()
    expect(updateParts(st)).toEqual({ version: '1.127.0', space: 'preparing', device: 'ready' })
  })

  it('el espacio ya está en la versión nueva y solo falta este equipo: aviso de este equipo', () => {
    const st = { updatePending: { pending: false }, deviceUpdate: '1.127.0', deviceInfo: info('1.127.0'), cloudVersion: '1.127.0' }
    expect(updateNotice(st, { oneButton: true, client: true })).toEqual({ kind: 'device', version: '1.127.0' })
  })

  it('cliente sin nube: aviso de este equipo; app con su motor: aviso local; Mac abierto desde el .dmg: ninguno', () => {
    expect(updateNotice({ updatePending: { pending: false }, deviceUpdate: '1.127.0', deviceInfo: info('1.127.0') }, { oneButton: false, client: true })).toEqual({ kind: 'device', version: '1.127.0' })
    expect(updateNotice({ updatePending: { pending: true, version: '1.127.0' }, deviceUpdate: null }, { oneButton: false, client: false })).toEqual({ kind: 'local', version: '1.127.0' })
    expect(updateNotice({ updatePending: { pending: false }, deviceUpdate: '1.127.0', deviceInfo: { ...info('1.127.0'), manual: true } }, { oneButton: false, client: true })).toBeNull()
  })

  it('espacio y equipo listos: dice las dos cosas', () => {
    const st = { updatePending: space('1.127.0'), deviceUpdate: '1.127.0', deviceInfo: info('1.127.0'), cloudVersion: '1.126.0' }
    expect(updateParts(st)).toEqual({ version: '1.127.0', space: 'ready', device: 'ready' })
  })
})

describe('nunca ofrecer bajar de versión (3 dic 2026: espacio en 1.230.0 y aviso de «versión nueva 1.220.0»)', () => {
  const info = (current: string, latest: string): DeviceUpdateInfo => ({ state: 'available', current, latest, manual: false })

  it('isNewer compara por números, con o sin «v»', () => {
    expect(isNewer('1.230.0', '1.220.0')).toBe(true)
    expect(isNewer('1.220.0', '1.230.0')).toBe(false)
    expect(isNewer('v1.230.0', '1.230.0')).toBe(false)
    expect(isNewer('1.30.10', '1.30.9')).toBe(true)
    expect(isNewer(null, '1.0.0')).toBe(false)
  })

  it('el espacio va por delante de la app publicada: este equipo se puede actualizar ya (no «tu espacio la está preparando»)', () => {
    const st = { updatePending: { pending: false, cloud: true as const }, deviceUpdate: '1.220.0', deviceInfo: info('1.215.0', '1.220.0'), cloudVersion: '1.230.0' }
    expect(updateReady(st, true)).toBe(true)
    expect(updateNotice(st, { oneButton: true, client: true })).toEqual({ kind: 'device', version: '1.220.0' })
    expect(updateParts(st)).toEqual({ version: '1.220.0', space: 'current', device: 'ready' })
  })

  it('el espacio tiene pendiente una versión más nueva que la app publicada: no se espera a una app que aún no salió', () => {
    const st = { updatePending: { pending: true, cloud: true as const, version: '1.232.0' }, deviceUpdate: '1.230.0', deviceInfo: info('1.220.0', '1.230.0'), cloudVersion: '1.230.0' }
    expect(updateReady(st, true)).toBe(true)
  })

  it('una «versión nueva» que no es más nueva que la instalada cuenta como al día', () => {
    expect(deviceStateFrom({ state: 'available', current: '1.230.0', latest: '1.220.0' })).toEqual({
      deviceUpdate: null,
      deviceInfo: { state: 'current', current: '1.230.0', latest: null, manual: false }
    })
    expect(deviceStateFrom({ state: 'available', current: '1.230.0', latest: '1.230.0' }).deviceUpdate).toBeNull()
    expect(deviceStateFrom({ state: 'available', current: '1.220.0', latest: '1.230.0' }).deviceUpdate).toBe('1.230.0')
  })
})

describe('la app y el espacio salen juntos (19 dic 2026)', () => {
  const info = (current: string, latest: string): DeviceUpdateInfo => ({ state: 'available', current, latest, manual: false })

  it('la app ve una versión que el espacio aún no tiene: no se ofrece actualizar solo la app', () => {
    const st = { updatePending: { pending: false, cloud: true as const }, deviceUpdate: '1.379.0', deviceInfo: info('1.378.0', '1.379.0'), cloudVersion: '1.378.0' }
    expect(updateReady(st, true)).toBe(false)
    expect(updateParts(st)).toEqual({ version: '1.379.0', space: 'preparing', device: 'ready' })
  })

  it('las dos tienen lista la misma versión: un solo «Actualizar ahora»', () => {
    const st = { updatePending: { pending: true, cloud: true as const, version: '1.379.0' }, deviceUpdate: '1.379.0', deviceInfo: info('1.378.0', '1.379.0'), cloudVersion: '1.378.0' }
    expect(updateReady(st, true)).toBe(true)
    expect(updateNotice(st, { oneButton: true, client: true })).toEqual({ kind: 'cloud', version: '1.379.0' })
  })
})

describe('app 2.0: el espacio espera a que salga la app (27 dic 2026: había que actualizar dos veces)', () => {
  beforeEach(() => localStorage.clear())
  const p = (version = '1.471.0'): PendingUpdate => ({ pending: true, cloud: true, version })
  const d = (over: Partial<DeviceUpdateInfo>): DeviceUpdateInfo => ({ state: 'current', current: '1.470.0', latest: null, manual: false, ...over })
  const lista = (deviceInfo: DeviceUpdateInfo) => updateReady({ updatePending: p(), deviceUpdate: deviceInfo.latest, deviceInfo }, true, true)

  it('la app aún no ha salido, o solo se ve la anterior: el botón no sale', () => {
    expect(lista(d({}))).toBe(false)
    expect(lista(d({ state: 'available', current: '1.468.0', latest: '1.470.0' }))).toBe(false)
  })

  it('la app ya está publicada o ya está puesta: sale', () => {
    expect(lista(d({ state: 'available', latest: '1.471.0' }))).toBe(true)
    expect(lista(d({ current: '1.471.0' }))).toBe(true)
  })

  it('la app no se puede mirar o no se instala sola: no bloquea el espacio', () => {
    for (const x of [d({ state: 'error', current: '' }), d({ state: 'unsupported' }), d({ state: 'available', latest: '1.470.0', manual: true })]) expect(lista(x)).toBe(true)
  })

  it('si la app no sale en 3 horas, se ofrece el espacio solo; la espera se borra al ponerse al día', () => {
    expect(appPorSalir(p(), d({}))).toBe(true)
    anotarEspera(true, Date.now() - ESPERA_MS)
    anotarEspera(true) // no vuelve a empezar a contar
    expect(lista(d({}))).toBe(true)
    anotarEspera(false)
    expect(localStorage.getItem(ESPERA_KEY)).toBeNull()
    expect(lista(d({}))).toBe(false)
  })
})
