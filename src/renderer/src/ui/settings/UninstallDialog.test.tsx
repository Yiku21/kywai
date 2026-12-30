import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { UninstallDialog } from './UninstallDialog'

let root: Root
let host: HTMLDivElement
const uninstall = vi.fn(async () => undefined)

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(window, { cowork: { uninstallInfo: async () => ({ can: true, platform: 'win32' }), uninstall } })
  uninstall.mockClear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  Reflect.deleteProperty(window, 'cowork')
})

const button = (text: string): HTMLButtonElement => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement

// «Solo el programa» es lo de serie; «borrar todo» pide marcar que se entiende antes de dejar pulsar.
it('de serie quita solo el programa y deja los datos', async () => {
  await act(async () => root.render(<UninstallDialog onClose={() => undefined} />))
  const radios = [...document.body.querySelectorAll<HTMLInputElement>('input[type=radio]')]
  expect(radios).toHaveLength(2)
  expect(radios[0].checked).toBe(true)
  await act(async () => button('Desinstalar').click())
  expect(uninstall).toHaveBeenLastCalledWith({ wipe: false })
  // Mientras se desinstala no se puede tocar nada (kywai se cierra sola).
  expect(document.body.textContent).toContain('Desinstalando')
})

it('borrar todo pide marcar que se entiende', async () => {
  await act(async () => root.render(<UninstallDialog onClose={() => undefined} />))
  const radios = [...document.body.querySelectorAll<HTMLInputElement>('input[type=radio]')]
  await act(async () => radios[1].click())
  expect(button('Desinstalar y borrar todo').disabled).toBe(true)
  await act(async () => document.body.querySelector<HTMLInputElement>('input[type=checkbox]')!.click())
  await act(async () => button('Desinstalar y borrar todo').click())
  expect(uninstall).toHaveBeenLastCalledWith({ wipe: true })
})

it('si no se puede desde aquí, dice por qué y no ofrece el botón', async () => {
  Object.assign(window, { cowork: { uninstallInfo: async () => ({ can: false, platform: 'linux', reason: 'Quítala con apt.' }), uninstall } })
  await act(async () => root.render(<UninstallDialog onClose={() => undefined} />))
  expect(document.body.textContent).toContain('Quítala con apt.')
  expect(document.body.querySelectorAll('input[type=radio]')).toHaveLength(0)
})
