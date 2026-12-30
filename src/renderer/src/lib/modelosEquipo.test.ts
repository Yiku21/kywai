import { describe, expect, it } from 'vitest'
import { leerRespuesta, puedePrestar } from './modelosEquipo'

describe('la ventana contesta cómo están los modelos de este ordenador', () => {
  it('lee la respuesta del núcleo y descarta lo demás', () => {
    expect(leerRespuesta({ result: { on: true, conectado: true, equipo: 'PC' } })).toEqual({ on: true, conectado: true, equipo: 'PC' })
    expect(leerRespuesta({ result: { on: false, equipo: 'PC', error: 'no' } })).toEqual({ on: false, conectado: false, equipo: 'PC', error: 'no' })
    expect(leerRespuesta(null)).toBeNull()
    expect(leerRespuesta({ error: 'Sin acceso' })).toBeNull()
  })
  it('en un navegador no hay ordenador que prestar; en una app sin actualizar, tampoco', () => {
    const w = window as { __KYWAI_EN_APP__?: boolean; __KYWAI_MODELOS__?: number }
    expect(puedePrestar()).toBe('no')
    w.__KYWAI_EN_APP__ = true
    expect(puedePrestar()).toBe('vieja')
    w.__KYWAI_MODELOS__ = 1
    expect(puedePrestar()).toBe('si')
    delete w.__KYWAI_EN_APP__
    delete w.__KYWAI_MODELOS__
  })
})
