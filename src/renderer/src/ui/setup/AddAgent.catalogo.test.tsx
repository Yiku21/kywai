// «Añadir un agente»: la primera pantalla es corta (lo de siempre y lo gratis fácil), lo demás está en «Más agentes»,
// las familias (Kimi, Grok, DeepSeek) son una tarjeta con selector y ya no hay avisos amarillos de «sin comprobar».
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'

vi.mock('@/lib/api', () => ({
  isWeb: true,
  enEsteEquipo: false,
  clientBridge: () => null,
  api: { getVerifiedAgents: async () => null, getKywaiAgent: async () => null }
}))

import { AddAgent } from './AddAgent'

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

async function open(props: { existing?: AgentConfig[]; initialQuery?: string; freeOnly?: boolean } = {}): Promise<string> {
  await act(async () =>
    root.render(<AddAgent existing={props.existing ?? []} onClose={() => undefined} onAdded={() => undefined} initialQuery={props.initialQuery} freeOnly={props.freeOnly} />)
  )
  await act(async () => undefined)
  return document.body.textContent ?? ''
}

describe('Añadir un agente: catálogo corto', () => {
  it('la primera pantalla enseña lo de siempre y lo gratis fácil, y el resto queda en «Más agentes»', async () => {
    const text = await open()
    expect(text).toContain('Diseño, textos y código de calidad.')
    expect(text).toContain('Kilo CLI')
    expect(text).toContain('NVIDIA')
    expect(document.body.querySelector('[aria-label="Robot Hermes"]')).toBeTruthy()
    expect(text).toMatch(/Más agentes \(\d+\)/)
    expect(text).not.toContain('Goose')
    expect(text).not.toContain('Kimi')
  })

  it('«Más agentes» despliega el resto: lo probado antes que lo que está en pruebas, con selector en Kimi y Grok', async () => {
    await open()
    const button = [...document.body.querySelectorAll('button')].find((b) => /Más agentes/.test(b.textContent ?? ''))!
    await act(async () => button.click())
    const text = document.body.textContent ?? ''
    expect(text).toContain('Goose')
    expect(text).toContain('Kimi')
    expect(text).toContain('Ocultar los demás agentes')
    expect(text).toContain('En pruebas')
    expect(text).not.toContain('⚠')
    // Grok: una sola tarjeta con Grok Build (probado) elegido y Aider como la otra opción.
    const grok = [...document.body.querySelectorAll('[role="radiogroup"]')].find((g) => /Grok Build/.test(g.textContent ?? ''))!
    expect(grok.textContent).toContain('Aider')
    expect(grok.querySelector('[aria-checked="true"]')?.textContent).toContain('Grok Build')
  })

  it('con una búsqueda sale todo sin plegar', async () => {
    const text = await open({ initialQuery: 'goose' })
    expect(text).toContain('Goose')
    expect(text).not.toMatch(/Más agentes \(\d+\)/)
  })

  it('DeepSeek sigue siendo una tarjeta con selector aunque ya tengas dos de sus programas', async () => {
    const have = [{ id: 'claude-deepseek' }, { id: 'deepseek' }] as unknown as AgentConfig[]
    await open({ existing: have, initialQuery: 'deepseek' })
    const group = [...document.body.querySelectorAll('[role="radiogroup"]')].find((g) => /DeepSeek Harness/.test(g.textContent ?? ''))
    expect(group).toBeTruthy()
    expect(group!.textContent).not.toContain('Recomendado')
  })
})
