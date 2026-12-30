import { afterEach, describe, expect, it, vi } from 'vitest'
import { gatewayNeedsTouch, HERMES_GATEWAY_TOUCH_MS, hermesViewerOpened, hermesViewers, keepHermesGatewayAwake, noteHermesUse, setGatewayAttach, warmHermesGateway } from './hermesGateway'

describe('gateway de Hermes despierto', () => {
  afterEach(() => vi.useRealTimers())

  it('solo se despierta si lleva 5 min sin uso (Hermes lo apaga a los 10)', () => {
    expect(gatewayNeedsTouch(10_000, 0)).toBe(false)
    expect(gatewayNeedsTouch(HERMES_GATEWAY_TOUCH_MS, 0)).toBe(true)
    expect(HERMES_GATEWAY_TOUCH_MS).toBeLessThan(10 * 60_000)
  })

  it('varias llamadas a la vez esperan al mismo arranque y, recién usado, no lo vuelve a tocar', async () => {
    let calls = 0
    setGatewayAttach(async () => {
      calls++
      return true
    })
    const now = Date.now()
    expect(await Promise.all([warmHermesGateway(now), warmHermesGateway(now)])).toEqual([true, true])
    expect(calls).toBe(1)
    expect(await warmHermesGateway()).toBe(true)
    expect(calls).toBe(1)
    // El uso se apunta con la hora de verdad: contar desde «now» fallaba si pasaban 2 ms.
    const ultimo = Date.now()
    noteHermesUse(ultimo)
    expect(await warmHermesGateway(ultimo + HERMES_GATEWAY_TOUCH_MS)).toBe(true)
    expect(calls).toBe(2)
  })

  it('si no se puede (Hermes antiguo), no reintenta en cada mensaje', async () => {
    let calls = 0
    setGatewayAttach(async () => {
      calls++
      return false
    })
    expect(await warmHermesGateway()).toBe(false)
    expect(await warmHermesGateway()).toBe(true)
    expect(calls).toBe(1)
  })

  it('con kywai abierto (nube o escritorio) lo despierta ya y cada 5 min; apagado, nada', async () => {
    vi.useFakeTimers()
    let calls = 0
    setGatewayAttach(async () => {
      calls++
      return true
    })
    expect(hermesViewerOpened(() => true, false)()).toBeUndefined()
    expect(calls).toBe(0)
    const close = hermesViewerOpened(() => true, true)
    expect(hermesViewers()).toBe(1)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(HERMES_GATEWAY_TOUCH_MS + 1)
    expect(calls).toBe(2)
    close()
    close()
    expect(hermesViewers()).toBe(0)
    await vi.advanceTimersByTimeAsync(3 * HERMES_GATEWAY_TOUCH_MS)
    expect(calls).toBe(2)
    // Sin Hermes en el equipo (o sin configuración todavía) no despierta nada.
    const c2 = hermesViewerOpened(() => {
      throw new Error('sin config')
    }, true)
    c2()
    expect(calls).toBe(2)
  })

  it('en la nube, si Hermes usa el OmniRoute del espacio, se toca cada 5 min aunque no haya pantallas abiertas', async () => {
    vi.useFakeTimers()
    let calls = 0
    setGatewayAttach(async () => {
      calls++
      return true
    })
    expect(keepHermesGatewayAwake(() => true, false)()).toBeUndefined()
    expect(calls).toBe(0)
    let uses = true
    const stop = keepHermesGatewayAwake(() => uses, true)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls).toBe(1)
    await vi.advanceTimersByTimeAsync(HERMES_GATEWAY_TOUCH_MS + 1)
    expect(calls).toBe(2)
    // Deja de usarlo: ya no se toca (Hermes lo apaga él solo).
    uses = false
    await vi.advanceTimersByTimeAsync(3 * HERMES_GATEWAY_TOUCH_MS)
    expect(calls).toBe(2)
    stop()
  })
})
