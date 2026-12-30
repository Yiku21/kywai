import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLiveDock, useLiveHalf, useLiveVoice } from '@/lib/liveVoice'
import { LiveVoiceButton } from './LiveVoice'

vi.mock('./LiveAvatar', () => ({ default: () => null }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
let box: HTMLElement
beforeEach(async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  localStorage.clear()
  const lines = Array.from({ length: 6 }, (_, i) => ({ who: i % 2 ? ('voice' as const) : ('user' as const), text: `frase ${i}` }))
  useLiveVoice.setState({ phase: 'listening', lines, talkOpen: false, waiting: false, listen: 'open', pttKey: 'F8', talking: false })
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
  await act(async () => root.render(<LiveVoiceButton />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  box.remove()
  useLiveVoice.setState({ phase: 'off', lines: [], talkOpen: false })
  vi.unstubAllGlobals()
})
const log = (): HTMLElement => box.querySelector<HTMLElement>('[role=log]')!
const toggle = (): HTMLElement => box.querySelector<HTMLElement>('[aria-expanded]')!

it.each([
  { unaVez: true, boton: 'Pulsa para hablar' },
  { unaVez: false, boton: 'Mantén para hablar' }
])('la llamada del hilo muestra $boton y la tecla al cambiar Ajustes en la vista principal', async ({ unaVez, boton }) => {
  await act(async () => {
    localStorage.setItem('aicowork.voz-en-vivo.escucha', 'ptt')
    localStorage.setItem('aicowork.voz-en-vivo.tecla', 'Alt+Z')
    localStorage.setItem('aicowork.voz-en-vivo.opciones', JSON.stringify({ unaVez }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'aicowork.voz-en-vivo.escucha', newValue: 'ptt', storageArea: localStorage }))
  })
  expect(box.querySelector('[role=status]')?.textContent).toContain('Alt + Z')
  const hablar = [...box.querySelectorAll('button')].find((b) => b.textContent === boton)
  expect(hablar?.getAttribute('aria-pressed')).toBe('false')
  expect(box.textContent).not.toContain('Lista: habla cuando quieras')
})

it('la conversación se abre entera sin colgar, y se cierra', async () => {
  expect(log().textContent).toBe('frase 5')
  await act(async () => toggle().click())
  expect(log().children).toHaveLength(6)
  expect(toggle().getAttribute('aria-expanded')).toBe('true')
  expect(useLiveVoice.getState().phase).toBe('listening')
  await act(async () => toggle().click())
  expect(log().children).toHaveLength(1)
  // También tocando las propias frases.
  await act(async () => log().click())
  expect(log().children).toHaveLength(6)
})

it('con el «Espacio de trabajo» abierto va dentro de él, y al cerrarlo vuelve al chat', async () => {
  const dock = document.createElement('div')
  await act(async () => setLiveDock(dock))
  expect(dock.querySelector('[role=dialog]')).not.toBeNull()
  expect(box.querySelector('[role=dialog]')).toBeNull()
  await act(async () => setLiveDock(null))
  expect(box.querySelector('[role=dialog]')).not.toBeNull()
})

it('sigue lo que se dice, pero no te mueve si has subido a leer', async () => {
  await act(async () => toggle().click())
  const el = log()
  Object.defineProperties(el, { scrollHeight: { value: 900, configurable: true }, clientHeight: { value: 300 } })
  const says = (text: string): Promise<void> => act(async () => useLiveVoice.setState((v) => ({ lines: [...v.lines, { who: 'voice', text }] })))
  await says('otra')
  expect(el.scrollTop).toBe(900)
  el.scrollTop = 100
  await act(async () => void el.dispatchEvent(new Event('scroll', { bubbles: true })))
  await says('y otra')
  expect(el.scrollTop).toBe(100)
})

it('con la columna de la derecha a la vista se reparten el alto: la llamada abajo y lo demás arriba, sin taparse', async () => {
  const body = document.body.appendChild(document.createElement('div'))
  body.style.padding = '0 14px 14px'
  body.innerHTML = '<div data-live-chat-col=""></div>'
  const rect = (left: number, top: number, right: number, bottom: number): (() => DOMRect) => () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) as DOMRect
  body.getBoundingClientRect = rect(0, 50, 1000, 764)
  ;(body.firstChild as HTMLElement).getBoundingClientRect = rect(0, 50, 600, 750)
  await act(async () => void window.dispatchEvent(new Event('resize')))
  const call = document.body.querySelector<HTMLElement>('body > [role=dialog]')!
  // 700 de alto útil: 344 la llamada, 12 de separación y 344 lo de arriba.
  expect([call.style.left, call.style.width, call.style.height]).toEqual(['614px', '372px', '344px'])
  expect(useLiveHalf.getState().h).toBe(356)
  // Se ve toda la conversación, no solo lo último.
  expect(call.querySelector('[role=log]')!.children).toHaveLength(6)
  // Recogida mientras el equipo trabaja: solo una franja. Y al irse, la columna vuelve entera.
  await act(async () => useLiveVoice.setState({ waiting: true }))
  expect(useLiveHalf.getState().h).toBe(74)
  await act(async () => useLiveVoice.setState({ waiting: false, phase: 'off' }))
  expect(useLiveHalf.getState().h).toBe(0)
  body.remove()
})
