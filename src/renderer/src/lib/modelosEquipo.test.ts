import { describe, expect, it, vi } from 'vitest'
import { leerRespuesta, mirarModelosEquipo, puedePrestar } from './modelosEquipo'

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
  it('la pregunta va por el puente privado de la ventana, no navegando a la vista de todos', async () => {
    const w = window as { __KYWAI_ORDEN_NATIVA__?: (url: string) => void; __kywaiModelos?: (r: unknown) => void }
    const puente = vi.fn()
    w.__KYWAI_ORDEN_NATIVA__ = puente
    const r = mirarModelosEquipo()
    await vi.waitFor(() => expect(puente).toHaveBeenCalledWith('https://kywai-equipo.invalid/modelos'))
    w.__kywaiModelos?.({ result: { on: true, conectado: true, equipo: 'PC' } })
    expect(await r).toEqual({ on: true, conectado: true, equipo: 'PC' })
    delete w.__KYWAI_ORDEN_NATIVA__
  })
})
