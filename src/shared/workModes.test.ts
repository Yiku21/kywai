import { describe, expect, it } from 'vitest'
import { goalRequest, parseAccessCommand, parseWorkMode } from './workModes'

describe('modos de trabajo', () => {
  it('«/plan» y «/meta» (y sus alias) llevan el encargo detrás', () => {
    expect(parseWorkMode('/plan arregla el login')).toEqual({ mode: 'plan', task: 'arregla el login' })
    expect(parseWorkMode('/planea\nrehaz el menú')).toEqual({ mode: 'plan', task: 'rehaz el menú' })
    expect(parseWorkMode('/META que las pruebas pasen')).toEqual({ mode: 'goal', task: 'que las pruebas pasen' })
    expect(parseWorkMode('/objetivo  web en línea ')).toEqual({ mode: 'goal', task: 'web en línea' })
    expect(parseWorkMode('/goal ship it')).toEqual({ mode: 'goal', task: 'ship it' })
  })

  it('sin encargo sale vacío, y lo que no es la orden no cuenta', () => {
    expect(parseWorkMode('/plan')).toEqual({ mode: 'plan', task: '' })
    expect(parseWorkMode('/ig-plan lo de la semana')).toBeNull()
    expect(parseWorkMode('/planta algo')).toBeNull()
    expect(parseWorkMode('quiero un plan')).toBeNull()
  })

  it('el objetivo pide criterios comprobables, revisión y que la respuesta los repase uno a uno', () => {
    const t = goalRequest('que la página cargue sin errores')
    expect(t).toContain('OBJETIVO FIJADO')
    expect(t).toContain('que la página cargue sin errores')
    expect(t).toContain('criterios de aceptación')
    expect(t).toContain('con revisión')
    expect(t).toContain('criterio por criterio')
  })

  it('«/permisos» entiende los tres niveles y volver al ajuste general', () => {
    expect(parseAccessCommand('/permisos')).toEqual({})
    expect(parseAccessCommand('/permisos completo')).toEqual({ value: 'full' })
    expect(parseAccessCommand('/permisos completo sí')).toEqual({ value: 'full', sure: true })
    expect(parseAccessCommand('/permisos Preguntar antes')).toEqual({ value: 'ask' })
    expect(parseAccessCommand('/permisos «proyecto»')).toEqual({ value: 'project' })
    expect(parseAccessCommand('/permisos general')).toEqual({ value: 'general' })
    expect(parseAccessCommand('/permisos nunca')).toEqual({ invalid: 'nunca' })
    expect(parseAccessCommand('/permisosx')).toBeNull()
    expect(parseAccessCommand('dame permisos')).toBeNull()
  })
})
