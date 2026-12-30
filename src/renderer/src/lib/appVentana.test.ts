import { afterEach, describe, expect, it } from 'vitest'
import { comoVersionDelEspacio, estadoDesdeVentana, ventanaActualiza } from './appVentana'
import { deviceUpdater } from './api'
import { updateNotice, updateReady } from './updateEquipo'
import type { DeviceUpdateInfo } from '@shared/types'

const w = window as unknown as { __KYWAI_EN_APP__?: boolean; __KYWAI_APP_ACTUALIZA__?: boolean }
const info = (current: string, latest: string): DeviceUpdateInfo => ({ state: 'available', current, latest, manual: false })

describe('tu espacio dentro de la app 2.0: un solo botón para los dos', () => {
  afterEach(() => {
    delete w.__KYWAI_EN_APP__
    delete w.__KYWAI_APP_ACTUALIZA__
  })

  it('solo en la app que lo sabe hacer', () => {
    expect(ventanaActualiza()).toBe(false)
    expect(deviceUpdater()).toBeNull()
    w.__KYWAI_EN_APP__ = true
    expect(deviceUpdater()).toBeNull() // app 2.0 anterior: sigue como antes
    w.__KYWAI_APP_ACTUALIZA__ = true
    expect(deviceUpdater()?.ventana).toBe(true)
  })

  it('la 2.N.M de la app se compara como la 1.N.M del espacio', () => {
    expect(comoVersionDelEspacio('2.359.0')).toBe('1.359.0')
    expect(comoVersionDelEspacio('v2.12.3')).toBe('1.12.3')
    expect(comoVersionDelEspacio(undefined)).toBe('')
  })

  it('pasa lo que dice la ventana al formato de siempre', () => {
    expect(estadoDesdeVentana({ actual: '2.386.2', configurado: true, errorConsulta: true })).toEqual({ state: 'error', current: '1.386.2' })
    expect(estadoDesdeVentana({ actual: '2.359.0', configurado: false })).toEqual({ state: 'unsupported', current: '1.359.0' })
    expect(estadoDesdeVentana({ actual: '2.359.0', configurado: true, descarga: null })).toEqual({ state: 'current', current: '1.359.0' })
    expect(estadoDesdeVentana({ actual: '2.359.0', configurado: true, descarga: { version: '2.360.0', estado: 'disponible' } })).toEqual({ state: 'available', current: '1.359.0', latest: '1.360.0' })
    expect(estadoDesdeVentana({ actual: '2.359.0', configurado: true, descarga: { version: '2.360.0', estado: 'descargando', recibido: 50, total: 200 } })).toMatchObject({ phase: 'downloading', progress: 25 })
    expect(estadoDesdeVentana({ actual: '2.359.0', configurado: true, descarga: { version: '2.360.0', estado: 'lista' } })).toMatchObject({ phase: 'downloaded' })
  })

  it('la app y el espacio salen juntos: se espera a que los dos tengan la misma versión (19 dic 2026)', () => {
    w.__KYWAI_EN_APP__ = true
    w.__KYWAI_APP_ACTUALIZA__ = true
    // El espacio prepara la 1.357 y la app ya ve la 1.360: se espera a que el espacio llegue a la 1.360.
    const pend = { updatePending: { pending: true, cloud: true as const, version: '1.357.0' }, deviceUpdate: '1.360.0', deviceInfo: info('1.355.0', '1.360.0'), cloudVersion: '1.355.0' }
    expect(updateReady(pend, true)).toBe(false)
    expect(updateNotice(pend, { oneButton: true, client: true })).toBeNull()
    // Los dos tienen lista la 1.360: un solo botón.
    const juntas = { ...pend, updatePending: { pending: true, cloud: true as const, version: '1.360.0' } }
    expect(updateReady(juntas, true)).toBe(true)
    expect(updateNotice(juntas, { oneButton: true, client: true })).toEqual({ kind: 'cloud', version: '1.360.0' })
    // El espacio ya está en la 1.360 y solo falta la app: el aviso es para la app.
    const solo = { updatePending: { pending: false, cloud: true as const }, deviceUpdate: '1.360.0', deviceInfo: info('1.355.0', '1.360.0'), cloudVersion: '1.360.0' }
    expect(updateReady(solo, true)).toBe(true)
    expect(updateNotice(solo, { oneButton: true, client: true })).toEqual({ kind: 'device', version: '1.360.0' })
    // El espacio sigue en la 1.357 sin nada pendiente: la app no se adelanta.
    expect(updateReady({ ...solo, cloudVersion: '1.357.0' }, true)).toBe(false)
  })
})
