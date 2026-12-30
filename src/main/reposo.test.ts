import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cuandoDespierte, enReposo, mirarReposo, startReposo, stopReposo } from './reposo'

let nube = true
const dormir = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  dormir.mockClear()
  nube = true
  startReposo({ quieto: () => nube, alDormir: dormir })
})
afterEach(() => {
  stopReposo()
  vi.useRealTimers()
})

it('sin configurar nunca hay reposo (kywai Cloud y las pruebas)', () => {
  stopReposo()
  expect(enReposo()).toBe(false)
  const fn = vi.fn()
  cuandoDespierte(fn)
  expect(fn).toHaveBeenCalledTimes(1)
})

it('lo del arranque espera a que vuelvas a este equipo y sale una sola vez', async () => {
  const fn = vi.fn()
  cuandoDespierte(fn)
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  expect(fn).not.toHaveBeenCalled()
  nube = false
  mirarReposo()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(fn).toHaveBeenCalledTimes(1)
})

it('apaga lo encendido tras un minuto en la nube, una vez, y no por pasar un momento', async () => {
  await vi.advanceTimersByTimeAsync(30_000)
  nube = false
  await vi.advanceTimersByTimeAsync(5_000)
  nube = true
  await vi.advanceTimersByTimeAsync(40_000)
  expect(dormir).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  expect(dormir).toHaveBeenCalledTimes(1)
})
