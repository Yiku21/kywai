import { beforeEach, describe, expect, it, vi } from 'vitest'

const reportViewApi = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/lib/api', () => ({ api: { reportView: reportViewApi } }))

import { setSpaceMode, spaceMode } from './spaceMode'
import { LOST_MAX, LOST_WINDOW_MS, __resetViewHealthForChecks, lostTooOften, reportView, useViewNotice, view3dFailed, view3dOk, viewWhy } from './viewHealth'

beforeEach(() => {
  reportViewApi.mockClear()
  __resetViewHealthForChecks()
  localStorage.clear()
})

describe('viewWhy: la clase del fallo, sin nada que pudiera escribir la persona', () => {
  it('un equipo que no puede crear el lienzo 3D tiene su propio motivo', () => {
    expect(viewWhy(new Error('THREE.WebGLRenderer: Error creating WebGL context.'))).toBe('no se pudo crear el lienzo 3D (WebGL)')
  })

  it('quita lo que va entre comillas, que es donde un error cita datos', () => {
    const e = new SyntaxError('Unexpected token \'h\', "hola, este es mi plan secreto" is not valid JSON')
    const why = viewWhy(e)
    expect(why).toBe('SyntaxError: Unexpected token «…», «…» is not valid JSON')
    expect(why).not.toContain('secreto')
    expect(viewWhy(new TypeError("Cannot read properties of undefined (reading 'nombre')"))).toBe('TypeError: Cannot read properties of undefined (reading «…»)')
  })

  it('una sola línea, corta, y siempre dice algo', () => {
    expect(viewWhy(new Error('primera línea\nsegunda con «más»'))).toBe('primera línea')
    expect(viewWhy(new Error('x'.repeat(500))).length).toBeLessThanOrEqual(120)
    expect(viewWhy(undefined)).toBe('error al dibujar')
    expect(viewWhy({ raro: true })).toBe('error al dibujar')
  })
})

describe('lostTooOften: el lienzo del 3D que se pierde una y otra vez', () => {
  it('una pérdida suelta se arregla recreándolo; varias seguidas, no', () => {
    const now = 1_000_000
    expect(lostTooOften([now], now)).toBe(false)
    expect(lostTooOften([now - 1000, now], now)).toBe(false)
    expect(lostTooOften(Array.from({ length: LOST_MAX }, (_, i) => now - i * 1000), now)).toBe(true)
  })

  it('las de hace rato no cuentan', () => {
    const now = 10_000_000
    expect(lostTooOften([now - LOST_WINDOW_MS - 1, now - LOST_WINDOW_MS - 2, now], now)).toBe(false)
  })
})

describe('reportView: al registro de salud del equipo', () => {
  it('cada resultado distinto se cuenta una sola vez por sesión', () => {
    reportView('3d', true)
    reportView('3d', true)
    reportView('2d', true)
    reportView('3d', false, 'no se pudo crear el lienzo 3D (WebGL)')
    reportView('3d', false, 'no se pudo crear el lienzo 3D (WebGL)')
    expect(reportViewApi.mock.calls).toEqual([
      ['3d', true, undefined],
      ['2d', true, undefined],
      ['3d', false, 'no se pudo crear el lienzo 3D (WebGL)']
    ])
  })

  it('un servidor que no lo conoce o que falla no rompe nada', async () => {
    reportViewApi.mockRejectedValueOnce(new Error('Esta función solo está disponible en el Mac'))
    expect(() => reportView('app', false, 'TypeError: x')).not.toThrow()
    reportViewApi.mockImplementationOnce(() => {
      throw new Error('sin conexión')
    })
    expect(() => reportView('2d', false, 'otra cosa')).not.toThrow()
    await Promise.resolve()
  })
})

describe('cuando el 3D falla', () => {
  it('se enseña el 2D hasta cerrar la app, se avisa y lo elegido no cambia', () => {
    setSpaceMode('3d')
    view3dFailed('no se pudo crear el lienzo 3D (WebGL)')
    expect(spaceMode()).toBe('2d')
    expect(localStorage.getItem('aicowork.espacio.modo')).toBe('3d')
    expect(useViewNotice.getState().notice).toBe('fallo-3d')
    expect(reportViewApi).toHaveBeenCalledWith('3d', false, 'no se pudo crear el lienzo 3D (WebGL)')
  })

  it('si al volver a probar abre, el aviso se quita y queda apuntado', () => {
    view3dFailed('la tarjeta gráfica perdió el lienzo varias veces seguidas')
    setSpaceMode('3d')
    view3dOk()
    expect(useViewNotice.getState().notice).toBeNull()
    expect(reportViewApi).toHaveBeenLastCalledWith('3d', true, undefined)
  })
})
