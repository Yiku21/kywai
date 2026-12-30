import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { OMNIROUTE_IDLE_MS, OMNIROUTE_RETRY_MS, cloudHermesOmniRoute, hermesNeedsSpaceOmniRoute, idleExpired, spaceOmniRouteStep, isBridgedOmniRoute, isLocalOmniRoute, newPanelPassword, nodeFitsOmniRoute, omniRouteResponds, teamUsesLocalOmniRoute } from './omniroute'

describe('OmniRoute en el espacio de la nube', () => {
  it('distingue el relevo al OmniRoute de tu ordenador (20129) del del espacio (20128)', () => {
    expect(isBridgedOmniRoute('http://127.0.0.1:20129/v1')).toBe(true)
    expect(isBridgedOmniRoute('http://127.0.0.1:20128/v1')).toBe(false)
    expect(isBridgedOmniRoute('http://10.0.0.2:20129/v1')).toBe(false)
    expect(isBridgedOmniRoute(undefined)).toBe(false)
  })

  it('«Configura Hermes» en la nube: OmniRoute es siempre el del espacio, también con la dirección del PC de antes', () => {
    expect(cloudHermesOmniRoute('')).toBe('space')
    expect(cloudHermesOmniRoute('http://localhost:20128/v1')).toBe('space')
    expect(cloudHermesOmniRoute('127.0.0.1:20128')).toBe('space')
    // El relevo al OmniRoute del PC (20129) ya no se usa con Hermes: cuenta como el del espacio.
    expect(cloudHermesOmniRoute('127.0.0.1:20129')).toBe('space')
    expect(cloudHermesOmniRoute('http://localhost:20129/v1')).toBe('space')
    expect(cloudHermesOmniRoute('https://omni.ejemplo.com/v1')).toBeNull()
    expect(cloudHermesOmniRoute('http://localhost:11434/v1')).toBeNull()
  })

  it('se apaga solo tras 20 minutos sin uso, si lo encendió kywai y nadie lo usa', () => {
    expect(idleExpired(OMNIROUTE_IDLE_MS, 0, 0, true)).toBe(true)
    expect(idleExpired(OMNIROUTE_IDLE_MS - 1, 0, 0, true)).toBe(false)
    expect(idleExpired(OMNIROUTE_IDLE_MS * 3, 0, 1, true)).toBe(false)
    expect(idleExpired(OMNIROUTE_IDLE_MS * 3, 0, 0, false)).toBe(false)
  })

  it('si el Hermes del espacio lo usa, nunca se apaga y se vuelve a encender si se cae', () => {
    const base = { now: OMNIROUTE_IDLE_MS * 10, lastUse: 0, busy: 0, mine: true, lastFailedStart: 0 }
    // Sin uso desde hace mucho, pero Hermes lo usa: se queda encendido.
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: true, up: true })).toBeNull()
    // Se cayó: se enciende otra vez.
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: true, up: false })).toBe('start')
    // Si el último arranque falló hace poco, espera antes de reintentar.
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: true, up: false, lastFailedStart: base.now - OMNIROUTE_RETRY_MS + 1 })).toBeNull()
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: true, up: false, lastFailedStart: base.now - OMNIROUTE_RETRY_MS })).toBe('start')
    // Sin Hermes que lo use, como antes: se apaga tras 20 minutos sin uso.
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: false, up: true })).toBe('stop')
    expect(spaceOmniRouteStep({ ...base, now: OMNIROUTE_IDLE_MS - 1, hermesUsesIt: false, up: true })).toBeNull()
    expect(spaceOmniRouteStep({ ...base, hermesUsesIt: false, up: false, mine: false })).toBeNull()
  })

  it('en la nube, un Hermes apuntado al PC (relevo, o la dirección de antes sin espacio preparado) pasa al del espacio', () => {
    expect(hermesNeedsSpaceOmniRoute('http://127.0.0.1:20129/v1', true, true)).toBe(true)
    expect(hermesNeedsSpaceOmniRoute('http://127.0.0.1:20128/v1', false, true)).toBe(true)
    // El espacio ya preparó su OmniRoute: el 20128 es el suyo y está bien.
    expect(hermesNeedsSpaceOmniRoute('http://127.0.0.1:20128/v1', true, true)).toBe(false)
    expect(hermesNeedsSpaceOmniRoute('https://omni.ejemplo.com/v1', false, true)).toBe(false)
    // Hermes sin dirección («» y no undefined: undefined leería el config.yaml real de este equipo).
    expect(hermesNeedsSpaceOmniRoute('', false, true)).toBe(false)
    // Fuera de kywai cloud (equipos y servidores propios) nunca.
    expect(hermesNeedsSpaceOmniRoute('http://127.0.0.1:20129/v1', false, false)).toBe(false)
  })
})

describe('OmniRoute en este equipo', () => {
  it('sabe con qué Node.js funciona (22.22.2+ o de la 24 a la 26)', () => {
    expect(nodeFitsOmniRoute('v22.22.2')).toBe(true)
    expect(nodeFitsOmniRoute('v22.23.0')).toBe(true)
    expect(nodeFitsOmniRoute('v22.22.1')).toBe(false)
    expect(nodeFitsOmniRoute('v20.19.0')).toBe(false)
    expect(nodeFitsOmniRoute('v23.1.0')).toBe(false)
    expect(nodeFitsOmniRoute('v24.0.0')).toBe(true)
    expect(nodeFitsOmniRoute('v26.3.1')).toBe(true)
    expect(nodeFitsOmniRoute('v27.0.0')).toBe(false)
    expect(nodeFitsOmniRoute('')).toBe(false)
  })

  it('pone una contraseña larga, sin la de fábrica y fácil de pegar', () => {
    const p = newPanelPassword()
    expect(p).toMatch(/^[A-Za-z0-9]{24}$/)
    expect(p).not.toBe('CHANGEME')
    expect(newPanelPassword()).not.toBe(p)
  })

  it('solo cuenta como suyo el OmniRoute de este equipo, en su puerto', () => {
    expect(isLocalOmniRoute('http://127.0.0.1:20128/v1')).toBe(true)
    expect(isLocalOmniRoute('http://localhost:20128/v1')).toBe(true)
    expect(isLocalOmniRoute('http://192.168.1.5:20128/v1')).toBe(false)
    expect(isLocalOmniRoute('https://omniroute.mi-dominio.com/v1')).toBe(false)
    expect(isLocalOmniRoute('http://127.0.0.1:4000/v1')).toBe(false)
    expect(isLocalOmniRoute(undefined)).toBe(false)
  })

  it('se enciende solo si un Hermes encendido del equipo lo usa', () => {
    const hermes = { id: 'hermes', provider: 'hermes', enabled: true, modelProvider: 'omniroute' } as AgentConfig
    expect(teamUsesLocalOmniRoute([hermes], 'http://127.0.0.1:20128/v1')).toBe(true)
    expect(teamUsesLocalOmniRoute([{ ...hermes, enabled: false }], 'http://127.0.0.1:20128/v1')).toBe(false)
    expect(teamUsesLocalOmniRoute([{ ...hermes, modelProvider: 'openrouter' }], 'http://127.0.0.1:20128/v1')).toBe(false)
    expect(teamUsesLocalOmniRoute([hermes], 'https://otro.com/v1')).toBe(false)
  })

  it('contesta si responde algo en su puerto (también 401), y no si no hay nadie', async () => {
    expect(await omniRouteResponds((async () => new Response('', { status: 401 })) as typeof fetch)).toBe(true)
    expect(await omniRouteResponds((async () => Promise.reject(new Error('ECONNREFUSED'))) as typeof fetch)).toBe(false)
  })
})
