import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MyDevicesRows, SettingsDialog, openSettings } from './SettingsDialog'
import { useCowork } from '@/store/cowork'

let root: Root
let host: HTMLDivElement

/** Espera a que acabe la animación de cambio de panel (se recoge el abierto y se abre el nuevo, ~400 ms). */
const settle = (ms = 600): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, ms))))

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => openSettings(null))
  await act(async () => root.unmount())
  host.remove()
})

// Si la ventana cambia el número de hooks al abrirse, React desmonta toda la app y se queda en blanco.
it('abre y cierra Ajustes sin romper la app', async () => {
  await act(async () => root.render(<SettingsDialog />))
  expect(host.querySelector('[role=dialog]')).toBeNull()
  await act(async () => openSettings('general'))
  expect(host.querySelector('[role=dialog]')).not.toBeNull()
  await act(async () => openSettings(null))
  expect(host.querySelector('[role=dialog]')).toBeNull()
  await act(async () => openSettings('about'))
  expect(host.querySelector('[role=dialog]')).not.toBeNull()
})

// «Lista limpia» (7 dic 2026): las secciones empiezan abiertas, salvo las delicadas (desinstalar), y cada una se recoge sola.
it('enseña las secciones abiertas de entrada, se recogen una a una y tiene la pestaña Avanzado', async () => {
  await act(async () => root.render(<SettingsDialog />))
  await act(async () => openSettings('look'))
  const heads = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>('button[aria-expanded][aria-controls^="ajustes-seccion-"]')]
  const abiertas = (): number => heads().filter((b) => b.getAttribute('aria-expanded') === 'true').length
  expect(heads().length).toBeGreaterThanOrEqual(2)
  expect(abiertas()).toBe(heads().length)
  await act(async () => heads()[0].click())
  expect(heads()[0].getAttribute('aria-expanded')).toBe('false')
  expect(heads()[1].getAttribute('aria-expanded')).toBe('true')
  expect(host.textContent).toContain('Calidad del 3D')
  await act(async () => openSettings('advanced'))
  await settle()
  const uninstall = heads().find((b) => b.textContent?.includes('Desinstalar kywai'))
  if (uninstall) expect(uninstall.getAttribute('aria-expanded')).toBe('false')
})

// En ventana ancha se abre ya en General; pulsar otra sección la enseña y pulsar la abierta no la cierra.
it('abre directamente en General y cambia de sección desde la lista', async () => {
  await act(async () => root.render(<SettingsDialog />))
  await act(async () => openSettings())
  const tabs = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>('[role=tab]')]
  const pick = (name: string): HTMLButtonElement => tabs().find((b) => b.textContent?.includes(name))!
  expect(tabs().length).toBeGreaterThanOrEqual(3)
  expect(host.querySelector('[role=tabpanel]')?.getAttribute('aria-label')).toBe('General')
  expect(pick('General').getAttribute('aria-selected')).toBe('true')
  await act(async () => pick('Avanzado').click())
  await settle()
  expect(host.querySelector('[role=tabpanel]')?.getAttribute('aria-label')).toBe('Avanzado')
  await act(async () => pick('Avanzado').click())
  await settle()
  expect(host.querySelector('[role=tabpanel]')?.getAttribute('aria-label')).toBe('Avanzado')
})

// El buscador filtra la lista por el nombre de la sección y por lo que hay dentro, sin tildes ni mayúsculas.
it('el buscador encuentra la sección por lo que tiene dentro', async () => {
  await act(async () => root.render(<SettingsDialog />))
  await act(async () => openSettings())
  const input = host.querySelector<HTMLInputElement>('input[type=search]')!
  const names = (): string[] => [...host.querySelectorAll<HTMLButtonElement>('[role=tab]')].map((b) => b.textContent ?? '')
  const type = async (v: string): Promise<void> =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  await type('medidor')
  expect(names()).toEqual(['Avanzado'])
  await type('APARIENCIA')
  expect(names()).toEqual(['Apariencia'])
  await type('silencio')
  expect(names()).toEqual(['Sonido y voz'])
  await type('zzzz')
  expect(names()).toHaveLength(0)
  expect(host.textContent).toContain('Sin resultados')
})

// Una sección que se recoge lo hace con animación y después deja de estar montada.
it('al recoger una sección su contenido se recoge y se desmonta', async () => {
  await act(async () => root.render(<SettingsDialog />))
  await act(async () => openSettings('advanced'))
  const head = (): HTMLButtonElement => host.querySelector<HTMLButtonElement>('button[aria-expanded][aria-controls^="ajustes-seccion-"]')!
  const id = head().getAttribute('aria-controls')!
  expect(host.querySelector(`#${id}`)).not.toBeNull()
  await act(async () => head().click())
  await settle(400)
  expect(host.querySelector(`#${id}`)).toBeNull()
  await act(async () => head().click())
  expect(host.querySelector(`#${id}`)).not.toBeNull()
})

// Ajustes → Agentes cerraba la app (1.21.1–1.30.11): sin «Permitir siempre» guardado, el selector daba un `[]` nuevo en
// cada pintado y React entraba en bucle («kywai tuvo un problema al dibujar esta ventana»).
it('abre la pestaña Agentes sin entrar en bucle aunque no haya «Permitir siempre» guardado', async () => {
  const antes = useCowork.getState()
  useCowork.setState({ hasBackend: true, config: { ...antes.config, computerAlways: undefined } })
  try {
    await act(async () => root.render(<SettingsDialog />))
    await act(async () => openSettings('agents'))
    expect(host.querySelector('[role=dialog]')).not.toBeNull()
    expect(host.textContent).toContain('Tu equipo')
  } finally {
    useCowork.setState({ hasBackend: antes.hasBackend, config: antes.config })
  }
})


// (15 dic 2026): en Conexión de kywai Cloud se conectan kywai pocket y Órbita escribiendo el código que enseñan.
it('Conexión deja conectar kywai pocket y Órbita con su código en kywai Cloud', async () => {
  const opened: string[] = []
  const prev = window.open
  window.open = ((url?: string | URL) => {
    opened.push(String(url))
    return null
  }) as typeof window.open
  try {
    await act(async () => root.render(<MyDevicesRows cloud />))
    expect(host.textContent).toContain('kywai pocket')
    expect(host.textContent).toContain('Órbita')
    const input = host.querySelector<HTMLInputElement>('input')!
    const button = [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Conectar')!
    expect(button.disabled).toBe(true)
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, 'bcdf ghjk')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(input.value).toBe('BCDF-GHJK')
    expect(button.disabled).toBe(false)
    await act(async () => button.click())
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(opened).toEqual(['https://cuenta.kywai.app/conectar?c=BCDF-GHJK'])
  } finally {
    window.open = prev
  }
})

it('fuera de la nube explica que kywai pocket necesita kywai Cloud', async () => {
  await act(async () => root.render(<MyDevicesRows cloud={false} />))
  expect(host.textContent).toContain('kywai pocket funciona con kywai Cloud')
  expect(host.querySelector('input')).toBeNull()
})
