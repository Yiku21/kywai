// @vitest-environment node
// Las vistas del equipo (3D, 2D) y la ventana en el registro de salud: solo datos, validados y sin repetir.
import { beforeEach, describe, expect, it } from 'vitest'
import { __resetHealthLogForChecks, healthEvents, healthReport } from './healthLog'
import { __resetViewHealthForChecks, recordView } from './viewHealth'

beforeEach(() => {
  __resetHealthLogForChecks()
  __resetViewHealthForChecks()
})

describe('recordView', () => {
  it('apunta cada vista con su nombre, si abrió y por qué falló', () => {
    const now = Date.now()
    expect(recordView('3d', true, undefined, now - 300)).toBe(true)
    expect(recordView('2d', true, undefined, now - 200)).toBe(true)
    expect(recordView('3d', false, 'no se pudo crear el lienzo 3D (WebGL)', now - 100)).toBe(true)
    expect(recordView('app', false, 'TypeError: x', now)).toBe(true)
    expect(healthEvents().map((e) => [e.fn, e.how, e.ok, e.why])).toEqual([
      ['view', '3D', true, undefined],
      ['view', '2D', true, undefined],
      ['view', '3D', false, 'no se pudo crear el lienzo 3D (WebGL)'],
      ['view', 'ventana', false, 'TypeError: x']
    ])
    const view = healthReport([], now).functions.find((f) => f.fn === 'view')
    expect(view).toMatchObject({ ok: 2, failed: 2 })
  })

  it('el mismo aviso repetido (varias ventanas, un fallo en bucle) cuenta una vez cada diez minutos', () => {
    const now = Date.now()
    expect(recordView('3d', true, undefined, now)).toBe(true)
    expect(recordView('3d', true, undefined, now + 1000)).toBe(false)
    expect(recordView('3d', false, 'se rompió', now + 2000)).toBe(true)
    expect(recordView('3d', false, 'se rompió', now + 3000)).toBe(false)
    expect(recordView('3d', true, undefined, now + 11 * 60_000)).toBe(true)
    expect(healthEvents()).toHaveLength(3)
  })

  it('no se cree lo que llega de fuera: vistas desconocidas, tipos raros y motivos largos', () => {
    expect(recordView('toString', true)).toBe(false)
    expect(recordView('4d', true)).toBe(false)
    expect(recordView(3, true)).toBe(false)
    expect(recordView('3d', 'sí')).toBe(false)
    expect(healthEvents()).toHaveLength(0)
    recordView('2d', false, `  una\n imagen   del escenario no cargó ${'x'.repeat(400)}`)
    const why = healthEvents()[0].why ?? ''
    expect(why.startsWith('una imagen del escenario no cargó')).toBe(true)
    expect(why.length).toBeLessThanOrEqual(160)
    // Un fallo sin motivo sigue siendo un fallo con algo que leer; un acierto nunca lleva motivo.
    recordView('app', false, 42)
    recordView('3d', true, 'esto no se guarda')
    expect(healthEvents().slice(1).map((e) => [e.how, e.ok, e.why])).toEqual([
      ['ventana', false, 'falló al dibujar'],
      ['3D', true, undefined]
    ])
  })

  it('las rutas de archivo no llegan al registro', () => {
    recordView('2d', false, 'no se pudo abrir /Users/ana/Proyectos/Mi novela secreta/portada.png')
    expect(healthEvents()[0].why).not.toContain('novela')
    expect(healthEvents()[0].why).not.toContain('ana')
  })
})
