// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Grabacion, GrabacionDetalle } from '@shared/grabaciones'

const h = vi.hoisted(() => ({ api: {} as Record<string, unknown>, avisar: null as null | ((e: { kind: string }) => void) }))
vi.mock('@/lib/api', () => ({ api: h.api, isWeb: false, clientBridge: null, hasBackend: true }))
import { Grabaciones, nombreDelDia } from './Grabaciones'

const hoy = Date.now()
const base: GrabacionDetalle = {
  id: 'a'.repeat(16), projectId: 'p1', carpeta: 'grabaciones/x', tipo: 'reunion', estado: 'lista', nombre: 'Reforma de la cocina', inicio: hoy, segundos: 75, audio: 'audio.m4a', resumida: true,
  resumen: 'Se habló de la reforma.', tramos: [{ s: 0, texto: 'Empezamos.' }, { s: 40, texto: 'El lunes llamamos.' }], voces: []
}
let datos: GrabacionDetalle[]
let root: Root
let caja: HTMLElement
const boton = (texto: string): HTMLButtonElement => [...caja.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)?.includes(texto))!
const pintar = async (): Promise<void> => {
  await act(async () => root.render(<Grabaciones />))
  await act(async () => undefined)
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ??= ((): MediaQueryList => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
  datos = [base, { ...base, id: 'b'.repeat(16), nombre: '', tipo: 'nota', inicio: hoy - 86_400_000, resumida: false, resumen: '', tramos: [{ s: 0, texto: 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece' }] }]
  Object.assign(h.api, {
    grabaciones: vi.fn(async (): Promise<Grabacion[]> => datos),
    grabacion: vi.fn(async (id: string) => datos.find((d) => d.id === id)),
    renombrarGrabacion: vi.fn(async () => undefined),
    reintentarGrabacion: vi.fn(async () => undefined),
    borrarGrabacion: vi.fn(async () => undefined),
    readArtifact: vi.fn(async () => ({ url: 'blob:audio' })),
    downloadFile: vi.fn(async () => undefined),
    onEvent: (fn: (e: { kind: string }) => void) => ((h.avisar = fn), () => undefined)
  })
  caja = document.body.appendChild(document.createElement('div'))
  root = createRoot(caja)
})
afterEach(() => {
  act(() => root.unmount())
  caja.remove()
})

describe('Grabaciones', () => {
  it('por días, con el nombre de Nia, el audio, el resumen y la transcripción', async () => {
    await pintar()
    expect([...caja.querySelectorAll('nav h3')].map((x) => x.textContent)).toEqual([nombreDelDia(new Date(hoy).setHours(0, 0, 0, 0)), 'Ayer'])
    expect(caja.querySelector('audio')?.getAttribute('src')).toBe('blob:audio')
    expect(caja.textContent).toContain('Se habló de la reforma.')
    expect(caja.textContent).toContain('El lunes llamamos.')
    await act(async () => boton('Bajar la transcripción').click())
    expect(h.api.downloadFile).toHaveBeenCalledWith('p1', 'grabaciones/x/transcripcion.md')
  })
  it('los mandos del audio son de kywai: reproducir, pausar, mover y saltar desde la transcripción', async () => {
    await pintar()
    const audio = caja.querySelector('audio')!
    let parado = true
    Object.defineProperty(audio, 'paused', { get: () => parado })
    audio.play = vi.fn(async () => ((parado = false), void audio.dispatchEvent(new Event('play'))))
    audio.pause = vi.fn(() => ((parado = true), void audio.dispatchEvent(new Event('pause'))))
    expect(audio.controls).toBe(false)
    expect(caja.querySelector('[role=group]')?.textContent).toBe('0:001:15')
    await act(async () => boton('Reproducir').click())
    expect(audio.play).toHaveBeenCalled()
    await act(async () => boton('Pausar').click())
    expect(boton('Reproducir')).toBeTruthy()
    await act(async () => boton('Oír desde 0:40').click())
    expect(audio.currentTime).toBe(40)
    expect(boton('Pausar')).toBeTruthy()
  })
  it('el reproductor y la lista dicen la misma duración, calcule lo que calcule el navegador', async () => {
    await pintar()
    const audio = caja.querySelector('audio')!
    Object.defineProperty(audio, 'duration', { get: () => 2 })
    await act(async () => void audio.dispatchEvent(new Event('loadedmetadata')))
    await act(async () => void audio.dispatchEvent(new Event('durationchange')))
    expect(caja.querySelector('[role=group]')?.textContent).toBe('0:001:15')
    expect(caja.querySelector('nav button')?.textContent).toContain('Dura 1:15')
  })
  it('una de las 00:20 que dura 2 segundos no confunde la hora con la duración', async () => {
    datos = [{ ...base, inicio: new Date(2026, 11, 24, 0, 20).getTime(), segundos: 2 }]
    await pintar()
    expect(caja.querySelector('nav button')?.textContent).toContain('00:20 · Dura 0:02')
    expect(caja.querySelector('[role=group]')?.textContent).toBe('0:000:02')
  })
  it('lo que no se oyó bien sale marcado, y sin nombre sale la fecha', async () => {
    datos = [{ ...base, nombre: '', dudosa: true, tramos: [{ s: 0, texto: 'Yo lo cuore con la mano', confianza: 0.3 }, { s: 40, texto: 'Esto sí', confianza: 0.9 }] }]
    await pintar()
    expect(caja.querySelector('h3[class*=nombre]')?.textContent).toMatch(/^Grabación del \d/)
    expect(caja.textContent).toContain('No se oyó bien')
    expect([...caja.querySelectorAll('ol li')].map((x) => x.textContent!.includes('Dudoso'))).toEqual([true, false])
  })
  it('si no suena por partes, lo baja entero; si tampoco, lo dice', async () => {
    const pedir = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('x'))
    URL.createObjectURL = vi.fn(() => 'blob:entero')
    URL.revokeObjectURL = vi.fn()
    await pintar()
    const audio = caja.querySelector('audio')!
    await act(async () => void audio.dispatchEvent(new Event('error')))
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(pedir).toHaveBeenCalledWith('blob:audio')
    expect(audio.getAttribute('src')).toBe('blob:entero')
    expect(caja.textContent).not.toContain('No se pudo reproducir')
    await act(async () => void audio.dispatchEvent(new Event('error')))
    expect(caja.textContent).toContain('No se pudo reproducir')
    pedir.mockRestore()
  })
  it('una sin resumen lo deja pedir; borrar pregunta antes', async () => {
    await pintar()
    await act(async () => boton('Nota de voz').click())
    await act(async () => boton('Hacer el resumen').click())
    expect(h.api.reintentarGrabacion).toHaveBeenCalledWith('b'.repeat(16))
    const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await act(async () => boton('Borrar').click())
    expect(h.api.borrarGrabacion).not.toHaveBeenCalled()
    pregunta.mockReturnValue(true)
    await act(async () => boton('Borrar').click())
    expect(h.api.borrarGrabacion).toHaveBeenCalledWith('b'.repeat(16))
  })
  it('dice quién habla y deja ponerle nombre, solo aquí o para siempre', async () => {
    const conVoces = { ...base, tramos: [{ s: 0, texto: 'Empezamos.', voz: 0 }, { s: 0, texto: 'Vale.', voz: 1 }], voces: [{ nombre: 'Noa', segundos: 40 }, { nombre: '', segundos: 12 }] }
    datos = [conVoces]
    h.api.nombrarVozGrabacion = vi.fn(async (_id: string, voz: number, nombre: string) => ({ ...conVoces, voces: conVoces.voces.map((v, i) => (i === voz ? { ...v, nombre } : v)) }))
    await pintar()
    expect([...caja.querySelectorAll('li strong')].map((x) => x.textContent)).toEqual(['Noa', 'Persona 2'])
    const escribir = async (v: string): Promise<void> => {
      await act(async () => boton('Persona 2').click())
      const campo = caja.querySelector('form input') as HTMLInputElement
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, v)
        campo.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    await escribir('Vera')
    await act(async () => boton('Solo en esta grabación').click())
    expect(h.api.nombrarVozGrabacion).toHaveBeenCalledWith(base.id, 1, 'Vera', false)
    expect(caja.querySelectorAll('li strong')[1]?.textContent).toBe('Vera')
    expect(caja.querySelector('form')).toBeNull()
  })
  it('sin grabaciones explica cómo se hace, y se entera sola de la primera', async () => {
    datos = []
    await pintar()
    expect(caja.textContent).toContain('Todavía no hay grabaciones')
    datos = [{ ...base, estado: 'grabando', nombre: '', audio: undefined, resumida: false, resumen: '', tramos: [] }]
    await act(async () => h.avisar?.({ kind: 'grabaciones.updated' }))
    await act(async () => undefined)
    expect(caja.textContent).toContain('Grabando ahora')
    expect(caja.querySelector('audio')).toBeNull()
  })
})
