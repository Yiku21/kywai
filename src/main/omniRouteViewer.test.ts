import { afterAll, describe, expect, it } from 'vitest'

// kywai cloud: el módulo lee KYWAI_CLOUD al cargarse.
const before = process.env.KYWAI_CLOUD
process.env.KYWAI_CLOUD = '1'
const { omniRouteViewerOpened, omniRouteViewers } = await import('./omniroute')
afterAll(() => {
  if (before === undefined) delete process.env.KYWAI_CLOUD
  else process.env.KYWAI_CLOUD = before
})

describe('OmniRoute despierto mientras kywai está abierto (nube)', () => {
  it('cuenta cada pantalla abierta y la descuenta una sola vez al cerrarla', () => {
    const start = omniRouteViewers()
    const a = omniRouteViewerOpened(() => false)
    const b = omniRouteViewerOpened(() => false)
    expect(omniRouteViewers()).toBe(start + 2)
    a()
    a()
    expect(omniRouteViewers()).toBe(start + 1)
    b()
    expect(omniRouteViewers()).toBe(start)
  })

  it('solo lo despierta si algún Hermes del equipo usa el OmniRoute del espacio', () => {
    let asked = 0
    const close = omniRouteViewerOpened(() => {
      asked++
      return false
    })
    expect(asked).toBe(1)
    close()
  })

  it('si leer la configuración falla, la pantalla se abre igual', () => {
    const close = omniRouteViewerOpened(() => {
      throw new Error('sin configuración')
    })
    expect(typeof close).toBe('function')
    close()
  })
})
