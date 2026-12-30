import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BUILTIN_COMMANDS } from '@shared/chatCommands'
import { AYUDA_FUNCIONES } from '@shared/ayuda'
import { HelpDialog } from './HelpDialog'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const tabButton = (name: string): HTMLButtonElement => [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent === name) as HTMLButtonElement
const search = (): HTMLInputElement => document.querySelector('input[type="search"]') as HTMLInputElement
async function type(input: HTMLInputElement, value: string): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('Ayuda y guía', () => {
  it('lista todas las funciones, cada una plegada, y se abre una al pulsarla', async () => {
    await act(async () => root.render(<HelpDialog onClose={() => undefined} />))
    const heads = [...document.querySelectorAll('article button[aria-expanded]')] as HTMLButtonElement[]
    expect(heads).toHaveLength(AYUDA_FUNCIONES.length)
    expect(heads.every((b) => b.getAttribute('aria-expanded') === 'false')).toBe(true)
    await act(async () => heads[0].click())
    expect(heads[0].getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('ol li').length).toBeGreaterThanOrEqual(2)
  })

  it('el buscador encuentra por lo que se escribe y dice cuando no hay nada', async () => {
    await act(async () => root.render(<HelpDialog onClose={() => undefined} />))
    await type(search(), 'telegram')
    const titles = [...document.querySelectorAll('article button[aria-expanded]')].map((b) => b.textContent ?? '')
    expect(titles.some((x) => x.includes('Telegram'))).toBe(true)
    expect(titles.length).toBeLessThan(AYUDA_FUNCIONES.length)
    await type(search(), 'zzzzqqq')
    expect(document.body.textContent).toContain('No hay nada que coincida')
  })

  it('la pestaña de órdenes enseña todas las órdenes «/» y la de ventajas, las ventajas', async () => {
    await act(async () => root.render(<HelpDialog onClose={() => undefined} />))
    await act(async () => tabButton('Órdenes «/»').click())
    const names = [...document.querySelectorAll('span')].map((s) => s.textContent ?? '')
    for (const c of BUILTIN_COMMANDS) expect(names.some((x) => x.startsWith(`/${c.name}`)), c.name).toBe(true)
    await act(async () => tabButton('Por qué kywai').click())
    expect(document.body.textContent).toContain('Un equipo de agentes, no uno solo')
    expect(document.body.textContent).toContain('Si usas otra cosa hoy')
  })

  it('abajo está el robot de kywai: se le escribe una duda y contesta con la guía', async () => {
    await act(async () => root.render(<HelpDialog onClose={() => undefined} />))
    expect(document.body.textContent).toContain('Pregúntale al robot de kywai')
    const input = document.querySelector('input[type="text"]') as HTMLInputElement
    expect(input).toBeTruthy()
    await type(input, '¿Cómo hablo con kywai por voz?')
    await act(async () => {
      ;(document.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => new Promise((r) => setTimeout(r, 30)))
    const log = document.querySelector('[role="log"]')!
    expect(log.textContent).toContain('¿Cómo hablo con kywai por voz?')
    expect(log.textContent).toContain('Hablar en tiempo real')
    expect(log.textContent).toContain('Respuesta de la guía de kywai')
    expect(input.value).toBe('')
  })

  it('una sugerencia lanza la pregunta y «Empezar de nuevo» limpia la conversación', async () => {
    await act(async () => root.render(<HelpDialog onClose={() => undefined} />))
    const chip = [...document.querySelectorAll('button')].find((b) => b.textContent === '¿Cómo conecto Telegram?') as HTMLButtonElement
    await act(async () => chip.click())
    await act(async () => new Promise((r) => setTimeout(r, 30)))
    expect(document.querySelector('[role="log"]')?.textContent).toContain('Telegram')
    await act(async () => (document.querySelector('button[aria-label="Empezar de nuevo"]') as HTMLButtonElement).click())
    expect(document.querySelector('[role="log"]')).toBeNull()
  })
})
