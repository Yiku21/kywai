// «Configurar agentes…»: el modelo de cada agente se cambia en su tarjeta, con los tres niveles (fácil, normal y
// difícil) a la vez, y se guarda en el mismo ajuste que «Modelos según la dificultad».
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig, AppConfig, SetAgentModelsInput } from '@shared/types'

// Motor simulado: guarda los modelos como main/config.ts (setAgentModels) y avisa del cambio.
const fake = vi.hoisted(() => {
  const state = { config: null as AppConfig | null, saved: [] as SetAgentModelsInput[], applied: null as ((c: AppConfig) => void) | null }
  const options: Record<string, Array<{ id: string; label: string }>> = {
    codex: [
      { id: 'gpt-mini', label: 'GPT Mini' },
      { id: 'gpt-normal', label: 'GPT Normal' },
      { id: 'gpt-max', label: 'GPT Max' }
    ],
    claude: [{ id: 'solo', label: 'Solo uno' }]
  }
  ;(window as unknown as { cowork: unknown }).cowork = new Proxy(
    {
      listModelOptions: async (id: string) => options[id] ?? [],
      setAgentModels: async (input: SetAgentModelsInput) => {
        state.saved.push(input)
        const cfg = structuredClone(state.config!)
        const a = cfg.agents.find((x) => x.id === input.agentId)!
        a.model = input.standard.model
        a.modelLabel = input.standard.label
        if (input.light) Object.assign(a, { lightModel: input.light.model, lightModelLabel: input.light.label })
        else delete a.lightModel
        if (input.strong) Object.assign(a, { strongModel: input.strong.model, strongModelLabel: input.strong.label })
        else delete a.strongModel
        state.config = cfg
        state.applied?.(cfg)
      }
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? (async () => undefined) }
  )
  return state
})

import { DEFAULT_AGENTS, KYWAI_AGENT } from '@shared/defaults'
import { applyConfig, useCowork } from '@/store/cowork'
import { SetupWizard } from './SetupWizard'

let root: Root
let host: HTMLDivElement

const agent = (id: string, extra: Partial<AgentConfig> = {}): AgentConfig => ({ ...DEFAULT_AGENTS.find((a) => a.id === id)!, ...extra })

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const base = useCowork.getState().config
  fake.config = {
    ...base,
    agents: [
      agent('codex', { model: 'gpt-normal', modelLabel: 'GPT Normal', lightModel: undefined, strongModel: undefined }),
      agent('claude', { model: 'solo', modelLabel: 'Solo uno', lightModel: undefined, lightModelLabel: undefined, strongModel: undefined, strongModelLabel: undefined }),
      { ...KYWAI_AGENT }
    ]
  }
  fake.saved = []
  fake.applied = applyConfig
  applyConfig(fake.config)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

async function openWindow(): Promise<void> {
  await act(async () => root.render(<SetupWizard />))
  await act(async () => undefined)
}

async function closeWindow(): Promise<void> {
  await act(async () => root.unmount())
  root = createRoot(host)
}

const card = (name: string): HTMLElement =>
  [...host.querySelectorAll<HTMLElement>('[style*="--agent"]')].find((c) => c.querySelector('button')?.textContent?.includes(name))!
const toggleOf = (name: string): HTMLButtonElement => card(name).querySelector<HTMLButtonElement>('button[aria-expanded]')!
const selectsOf = (name: string): HTMLSelectElement[] => [...card(name).querySelectorAll('select')]

async function choose(sel: HTMLSelectElement, value: string): Promise<void> {
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!
    set.call(sel, value)
    sel.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('Configurar agentes: el modelo en la tarjeta', () => {
  it('la tarjeta enseña el modelo actual y, al abrirla, los tres niveles a la vez', async () => {
    await openWindow()
    const toggle = toggleOf('Codex')
    expect(toggle.textContent).toContain('GPT Normal')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(selectsOf('Codex')).toHaveLength(0)

    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const text = card('Codex').textContent ?? ''
    expect(text).toContain('Fácil')
    expect(text).toContain('Normal')
    expect(text).toContain('Difícil')
    expect(selectsOf('Codex')).toHaveLength(3)

    // Con el teclado: Escape lo cierra y devuelve el foco al botón.
    selectsOf('Codex')[0].focus()
    await act(async () => {
      selectsOf('Codex')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('cambiar cada nivel desde la tarjeta se guarda en «Modelos según la dificultad» y sigue ahí al volver a abrir', async () => {
    await openWindow()
    await act(async () => toggleOf('Codex').click())

    await choose(selectsOf('Codex')[0], 'gpt-mini')
    await choose(selectsOf('Codex')[1], 'gpt-max')
    await choose(selectsOf('Codex')[2], 'gpt-normal')

    expect(fake.saved).toHaveLength(3)
    expect(fake.saved.at(-1)).toEqual({
      agentId: 'codex',
      light: { model: 'gpt-mini', label: 'GPT Mini' },
      standard: { model: 'gpt-max', label: 'GPT Max' },
      strong: { model: 'gpt-normal', label: 'GPT Normal' }
    })
    expect(card('Codex').textContent).toContain('Guardado. Se aplica a las próximas tareas.')

    // Se cierra la ventana y se abre otra vez: la tarjeta y los tres niveles siguen con lo elegido.
    await closeWindow()
    await openWindow()
    expect(toggleOf('Codex').textContent).toContain('GPT Max')
    await act(async () => toggleOf('Codex').click())
    expect(selectsOf('Codex').map((s) => s.value)).toEqual(['gpt-mini', 'gpt-max', 'gpt-normal'])
    const saved = useCowork.getState().config.agents.find((a) => a.id === 'codex')!
    expect([saved.lightModel, saved.model, saved.strongModel]).toEqual(['gpt-mini', 'gpt-max', 'gpt-normal'])
  })

  it('con un solo modelo lo dice claro, y el Agente kywai solo enseña el suyo', async () => {
    await openWindow()
    expect(toggleOf('Claude')).toBeNull()
    expect(selectsOf('Claude')).toHaveLength(0)
    expect(card('Claude').textContent).toContain('Solo uno')
    expect(card('Claude').textContent).toContain('desde aquí no se cambia')

    expect(toggleOf('Agente kywai')).toBeNull()
    expect(card('Agente kywai').textContent).toContain('Usa el modelo de kywai (Ornith 1.5); desde aquí no se cambia.')
  })
})
