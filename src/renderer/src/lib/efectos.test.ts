import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cuentaLentas, LENTO_MS, mediana, MUESTRA, useEfectosLentos, vigilaEfecto } from './efectos'

describe('efectos en equipos lentos', () => {
  let paso = 16
  let ahora = 0
  let marcos = 0

  beforeEach(() => {
    vi.useFakeTimers()
    ahora = 0
    marcos = 0
    useEfectosLentos.setState({ lento: false })
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => {
      marcos++
      return window.setTimeout(() => cb((ahora += paso)), 1)
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    useEfectosLentos.setState({ lento: false })
  })

  it('un tirón suelto no cuenta; la mediana lenta, sí', () => {
    expect(mediana([16, 400, 16])).toBe(16)
    expect(cuentaLentas(1, [16, 400, 16])).toBe(0)
    expect(cuentaLentas(1, [LENTO_MS + 5, LENTO_MS + 5, 16])).toBe(2)
  })

  it('un equipo que va bien se queda con los efectos', () => {
    paso = 16
    const deja = vigilaEfecto()
    vi.advanceTimersByTime(60_000)
    expect(useEfectosLentos.getState().lento).toBe(false)
    deja()
  })

  it('uno que va lento los apaga, lo marca en la página y deja de medir', () => {
    paso = 70
    const deja = vigilaEfecto()
    vi.advanceTimersByTime(2_000 + MUESTRA + 10)
    expect(useEfectosLentos.getState().lento).toBe(false)
    vi.advanceTimersByTime(3_000)
    expect(useEfectosLentos.getState().lento).toBe(true)
    expect(document.documentElement.dataset.efectosLentos).toBe('')
    const antes = marcos
    vi.advanceTimersByTime(60_000)
    expect(marcos).toBe(antes)
    deja()
  })

  it('sin ningún efecto en marcha no se mide nada', () => {
    const deja = vigilaEfecto()
    deja()
    deja()
    vi.advanceTimersByTime(60_000)
    expect(marcos).toBe(0)
  })
})
