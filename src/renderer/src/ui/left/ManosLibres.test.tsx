// «Manos libres» sin permiso para el micrófono (29 dic 2026: salía el error del navegador en inglés): salen los
// pasos y el botón de Ajustes, y ni el logo ni el enlace del equipo llegan a encenderse.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  start: async (_o: { onText(t: string): Promise<void> }): Promise<unknown> => undefined,
  orden: [] as string[]
}))
vi.mock('@/lib/api', () => ({
  isWeb: true,
  isEscritorio: true,
  isNubeEnLaApp: false,
  api: {
    requestMicrophone: async () => true,
    openPrivacySettings: async () => true,
    sendMessage: async (m: { text: string }) => void fake.orden.push(`dice ${m.text}`)
  },
  transcribeHands: async () => ({ text: '' }),
  manosEnLaVentana: async (on: boolean) => void fake.orden.push(`ventana ${on}`),
  manosEspera: () => {},
  manosFin: async () => {}
}))
vi.mock('@/lib/recorder', () => ({ canRecord: true }))
vi.mock('@/lib/manosLibres', () => ({ startHandsFree: (o: never) => fake.start(o) }))

import { HandsFreeButton } from './ManosLibres'

const WEBKIT = 'The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.'
const ua = navigator.userAgent
let root: Root
let host: HTMLDivElement

beforeEach(async () => {
  fake.orden.length = 0
  Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)', configurable: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root.render(<HandsFreeButton projectId="p" />))
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true })
})
const mano = (): HTMLButtonElement => host.querySelector('button[aria-pressed]') as HTMLButtonElement

describe('Manos libres', () => {
  it('sin permiso: los pasos y el botón de Ajustes, nunca el error en inglés; se puede cerrar', async () => {
    fake.start = async () => {
      throw Object.assign(new Error(WEBKIT), { name: 'NotAllowedError' })
    }
    await act(async () => mano().click())
    expect(host.textContent).not.toContain('user agent')
    expect(host.textContent).toContain('kywai no tiene permiso para usar el micrófono.')
    expect(host.textContent).toContain('Abrir Ajustes del micrófono')
    expect(mano().getAttribute('aria-pressed')).toBe('false')
    expect(fake.orden).toEqual([])
    await act(async () => (host.querySelector('[aria-label="Cerrar"]') as HTMLButtonElement).click())
    expect(host.textContent).not.toContain('kywai no tiene permiso')
  })

  it('con permiso: primero el micrófono, luego la ventana, y solo entonces manda lo que oyó', async () => {
    let dicho: Promise<void> | undefined
    fake.start = async (o) => {
      fake.orden.push('micrófono')
      dicho = o.onText('abre el correo')
      return Object.assign(() => {}, { interrupt: () => {} })
    }
    await act(async () => mano().click())
    await act(async () => dicho)
    expect(fake.orden).toEqual(['micrófono', 'ventana true', 'dice abre el correo'])
  })

  it('apagado mientras se abría: suelta el micrófono y no manda nada', async () => {
    let abrir: (v: unknown) => void = () => {}
    const stop = vi.fn()
    fake.start = () => new Promise((r) => (abrir = r))
    await act(async () => mano().click())
    await act(async () => mano().click())
    await act(async () => abrir(Object.assign(stop, { interrupt: () => {} })))
    expect(stop).toHaveBeenCalled()
    expect(fake.orden).not.toContain('ventana true')
    expect(mano().getAttribute('aria-pressed')).toBe('false')
  })
})
