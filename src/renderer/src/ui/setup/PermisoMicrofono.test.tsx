// El permiso del micrófono paso a paso (21 dic 2026): si el sistema dice que no, salen los pasos de este sistema
// y «Abrir Ajustes del micrófono» abre el ajuste justo; si dice que sí, queda «Permitido».
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const opened = vi.hoisted(() => [] as string[])
vi.mock('@/lib/api', () => ({
  isWeb: false,
  isEscritorio: false,
  isNubeEnLaApp: false,
  api: { openPrivacySettings: async (pane: string) => (opened.push(pane), true) }
}))

import { PermisoMicrofono } from './PermisoMicrofono'

let root: Root
let host: HTMLDivElement
const ua = navigator.userAgent

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)', configurable: true })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true })
  opened.length = 0
})

const button = (text: string): HTMLButtonElement => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement

describe('PermisoMicrofono', () => {
  it('negado en Mac: enseña los pasos y abre el ajuste del micrófono', async () => {
    await act(async () => root.render(<PermisoMicrofono start="denied" />))
    expect(host.textContent).toContain('kywai no tiene permiso para usar el micrófono.')
    expect(host.textContent).toContain('Privacidad y seguridad → Micrófono')
    await act(async () => button('Abrir Ajustes del micrófono').click())
    expect(opened).toEqual(['microphone'])
  })

  it('al probar, si el sistema deja, queda «Permitido»', async () => {
    const stop = vi.fn()
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) }, configurable: true })
    await act(async () => root.render(<PermisoMicrofono />))
    await act(async () => button('Probar el micrófono').click())
    expect(host.textContent).toContain('Permitido')
    expect(stop).toHaveBeenCalled()
  })

  it('al probar, si el sistema dice que no, salen los pasos', async () => {
    const err = Object.assign(new Error('The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.'), { name: 'NotAllowedError' })
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => Promise.reject(err) }, configurable: true })
    await act(async () => root.render(<PermisoMicrofono />))
    await act(async () => button('Probar el micrófono').click())
    expect(host.textContent).toContain('Probar otra vez')
    expect(host.querySelectorAll('li').length).toBeGreaterThan(2)
  })
})
