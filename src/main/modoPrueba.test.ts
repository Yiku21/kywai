// @vitest-environment node
// Las pruebas de pantalla no deben dejar ventanas de kywai abiertas: si la prueba muere, la app se cierra sola.
import { afterEach, describe, expect, it, vi } from 'vitest'

const app = vi.hoisted(() => ({ exit: vi.fn() }))
vi.mock('./sistema', () => ({ app }))

afterEach(() => {
  vi.useRealTimers()
  vi.resetModules()
  delete process.env.KYWAI_PRUEBA_PADRE
  app.exit.mockReset()
})

describe('modo prueba', () => {
  it('sabe si un proceso sigue vivo', async () => {
    const { sigueVivo } = await import('./modoPrueba')
    expect(sigueVivo(process.pid)).toBe(true)
    expect(sigueVivo(2_000_000_000)).toBe(false)
  })

  it('en la app de verdad no hace nada', async () => {
    vi.useFakeTimers()
    await import('./modoPrueba')
    vi.advanceTimersByTime(10_000)
    expect(app.exit).not.toHaveBeenCalled()
  })

  it('se cierra sola cuando la prueba que la abrió ya no existe', async () => {
    vi.useFakeTimers()
    process.env.KYWAI_PRUEBA_PADRE = String(process.pid)
    await import('./modoPrueba')
    vi.advanceTimersByTime(10_000)
    expect(app.exit).not.toHaveBeenCalled()

    vi.resetModules()
    process.env.KYWAI_PRUEBA_PADRE = '2000000000'
    await import('./modoPrueba')
    vi.advanceTimersByTime(3_000)
    expect(app.exit).toHaveBeenCalledWith(0)
  })
})
