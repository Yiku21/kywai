import { describe, expect, it } from 'vitest'
import { defaultSpaceMode, startSpaceMode } from './spaceMode'

describe('defaultSpaceMode', () => {
  it('siempre 3D si no se eligió nada, también en equipos lentos y móviles', () => {
    expect(defaultSpaceMode({ cores: 4, memoryGb: 8 })).toBe('3d')
    expect(defaultSpaceMode({ cores: 8, memoryGb: 4 })).toBe('3d')
    expect(defaultSpaceMode({ cores: 8, memoryGb: 8, touchSmall: true })).toBe('3d')
    expect(defaultSpaceMode({})).toBe('3d')
  })

  it('2D solo si el equipo no puede abrir WebGL (el 3D no se vería)', () => {
    expect(defaultSpaceMode({ webgl: false })).toBe('2d')
    expect(defaultSpaceMode({ webgl: true, cores: 2 })).toBe('3d')
  })
})

describe('startSpaceMode: lo que se enseña al abrir', () => {
  it('lo elegido, si el equipo puede con ello', () => {
    expect(startSpaceMode('3d', { webgl: true })).toEqual({ mode: '3d', forced: false })
    expect(startSpaceMode('2d', { webgl: true })).toEqual({ mode: '2d', forced: false })
    // Sin saber si hay WebGL (no se pudo mirar) se intenta el 3D: si falla, la red de seguridad pasa al 2D.
    expect(startSpaceMode('3d', {})).toEqual({ mode: '3d', forced: false })
  })

  it('con el 3D elegido y un equipo que ahora no puede abrirlo, el 2D (antes la ventana se quedaba en blanco)', () => {
    expect(startSpaceMode('3d', { webgl: false })).toEqual({ mode: '2d', forced: true })
  })

  it('sin elegir nada no hay nada que avisar: 3D, o 2D si el equipo no puede', () => {
    expect(startSpaceMode(null, { webgl: true })).toEqual({ mode: '3d', forced: false })
    expect(startSpaceMode(null, { webgl: false })).toEqual({ mode: '2d', forced: false })
    expect(startSpaceMode('otra-cosa', { webgl: false })).toEqual({ mode: '2d', forced: false })
  })
})
