import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NewProjectDialog } from './NewProjectDialog'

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

describe('ventana «Nuevo proyecto»', () => {
  it('el foco va al nombre al abrir y no vuelve a él cuando quien la abre se repinta', async () => {
    let closed = 0
    // Como en la barra lateral: una función nueva en cada repintado.
    const paint = (): Promise<void> => act(async () => root.render(<NewProjectDialog onClose={() => closed++} onCreated={() => {}} />))
    await paint()
    const name = document.querySelector('[role=dialog] input') as HTMLInputElement
    const about = document.querySelector('[role=dialog] textarea') as HTMLTextAreaElement
    expect(document.activeElement).toBe(name)
    about.focus()
    await paint()
    await paint()
    expect(document.activeElement).toBe(about)
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(closed).toBe(1)
  })

  it('pone los botones en la columna del contexto', async () => {
    await act(async () => root.render(<NewProjectDialog onClose={() => {}} onCreated={() => {}} />))
    const side = document.querySelector('[role=dialog] section') as HTMLElement
    const texts = [...side.querySelectorAll('footer button')].map((b) => b.textContent)
    expect(texts).toEqual(['Cancelar', 'Crear proyecto'])
  })
})
