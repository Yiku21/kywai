import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { useCowork } from '@/store/cowork'

const { change } = vi.hoisted(() => ({ change: vi.fn(async () => undefined) }))
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), enEsteEquipo: true, isCloud: false, api: { changeAgentProvider: change } }))
import { ProveedoresTab } from './ProveedoresTab'

const GROQ = 'https://api.groq.com/openai/v1'
const DEEPSEEK = 'https://api.deepseek.com/v1'
const qwen = {
  id: 'qwen-code', name: 'Qwen Code', provider: 'cli', enabled: true, model: 'llama',
  cli: { presetId: 'qwen-code', command: 'qwen', args: [], endpoint: GROQ, providers: [{ base: GROQ, model: 'llama', hasKey: true }, { base: DEEPSEEK, model: 'deepseek-chat', hasKey: true }] }
} as unknown as AgentConfig

let root: Root
let host: HTMLDivElement
const before = useCowork.getState().config
const show = async (agents: AgentConfig[]): Promise<void> => {
  useCowork.setState({ config: { ...before, agents } })
  await act(async () => root.render(<ProveedoresTab openAgent={() => undefined} />))
}
const press = (label: string): Promise<void> => act(async () => (host.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement).click())

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useCowork.setState({ config: before })
  change.mockClear()
})

it('enseña cuál está en uso y cambia de proveedor o de reserva con un clic', async () => {
  await show([qwen])
  const rows = [...host.querySelectorAll('li')].map((x) => x.textContent)
  expect(rows[0]).toContain('Groq En uso')
  expect(rows[1]).toContain('DeepSeek')
  // El que está en uso ni se quita ni se cambia por él mismo.
  expect(host.querySelector('[aria-label="Quitar Groq"]')).toBeNull()
  await press('Usar DeepSeek')
  expect(change).toHaveBeenLastCalledWith('qwen-code', { do: 'use', base: DEEPSEEK })
  await press('Usar DeepSeek si falla otro')
  expect(change).toHaveBeenLastCalledWith('qwen-code', { do: 'reserve', base: DEEPSEEK, on: false })
})

it('sin agentes que cambien de proveedor, lo explica', async () => {
  await show([{ ...qwen, provider: 'claude', cli: undefined } as AgentConfig])
  expect(host.textContent).toContain('Aún no tienes un agente que cambie de proveedor')
})
