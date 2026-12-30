import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatMessage } from '@shared/types'
import { KYWAI_AGENTS_URL } from '@shared/kywaiApps'
import { ConnectAgentsBlock } from './ConnectAgentsBlock'

const m = { id: 'm1', projectId: 'p', author: { type: 'system' }, text: '', createdAt: 0 } as ChatMessage
let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

function render(node: React.ReactNode): HTMLDivElement {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(node))
  return host
}

describe('tarjeta «Arreglar» de un agente que falla', () => {
  it('en kywai cloud lleva a Mis agentes de Mi cuenta, con pasos sencillos', () => {
    const el = render(
      <ConnectAgentsBlock m={m} guide={{ items: [{ agentId: 'deepseek-harness', tool: 'cli:deepseek-harness', name: 'DeepSeek Harness' }], fix: 'auth', fixUrl: KYWAI_AGENTS_URL }} />
    )
    expect(el.textContent).toContain('Arreglar DeepSeek Harness')
    expect(el.textContent).toContain('pega su clave')
    expect(el.textContent).not.toMatch(/terminal/i)
    const link = el.querySelector('a')!
    expect(link.getAttribute('href')).toBe('https://cuenta.kywai.app/cuenta/agentes')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.textContent).toContain('Arreglarlo en Mi cuenta')
  })

  it('si falta el programa, dice que kywai lo instala solo', () => {
    const el = render(<ConnectAgentsBlock m={m} guide={{ items: [{ agentId: 'kimi', tool: 'cli:kimi', name: 'Kimi Code' }], fix: 'missing', fixUrl: KYWAI_AGENTS_URL }} />)
    expect(el.textContent).toContain('Falta su programa')
    expect(el.textContent).toContain('kywai instala su programa')
  })
})
