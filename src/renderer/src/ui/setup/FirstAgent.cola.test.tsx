// «Conectar N agentes»: los programas de todos se instalan seguidos, sin un clic por cada uno, y uno que falla no para al resto.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => ({ installed: new Set<string>(), asked: [] as string[], fail: '' }))
vi.mock('@/lib/api', () => ({
  isWeb: false,
  enEsteEquipo: true,
  clientBridge: () => null,
  api: {
    getKywaiAgent: async () => null,
    addAgent: async (a: { presetId: string }) => {
      const { useCowork } = await import('@/store/cowork')
      const old = useCowork.getState().config
      const cfg = { ...old, agents: [...old.agents, { id: a.presetId, name: a.presetId, provider: a.presetId, enabled: true, stationId: 'st-1', color: '#08ba7d' }] }
      useCowork.setState({ config: cfg as never })
      return cfg
    },
    getVerifiedAgents: async () => null,
    setupDetect: async () => ['node', 'claude', 'codex', 'gemini'].map((id) => ({ id, label: id, installed: fx.installed.has(id), canInstall: true, url: '', ...(id === 'gemini' ? { needs: 'node' } : {}) })),
    setupInstall: async (id: string) => {
      fx.asked.push(id)
      if (id === fx.fail) return { ok: false, message: `fallo ${id}` }
      fx.installed.add(id)
      return { ok: true, message: '' }
    },
    setupAuth: async () => null,
    checkAgent: async () => ({ ok: false }),
    listModelOptions: async () => [],
    kywaiAppsStatus: async () => ({ linked: false, apps: [] })
  }
}))
vi.mock('./ConfigureAgent', () => ({
  ConfigureAgent: ({ agentId, onChecked }: { agentId: string; onChecked: (r: { ok: boolean; reply: string }) => void }) => (
    <button type="button" onClick={() => onChecked({ ok: true, reply: 'hola' })}>{`probar ${agentId}`}</button>
  )
}))

import { useCowork } from '@/store/cowork'
import { FirstAgent } from './FirstAgent'

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(fx, { installed: new Set(['claude']), asked: [], fail: '' })
  useCowork.setState({ config: { ...useCowork.getState().config, agents: [] } as never })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await act(async () => new Promise((r) => setTimeout(r, 0)))
}
const click = async (label: string, last = false): Promise<void> => {
  const all = [...document.querySelectorAll('button')].filter((x) => x.textContent?.includes(label))
  const b = last ? all.at(-1) : all[0]
  expect(b, label).toBeTruthy()
  await act(async () => b!.click())
  await settle()
}

async function toQueue(): Promise<void> {
  await act(async () => root.render(<FirstAgent />))
  await settle()
  await click('Empezar')
  await click('Claude')
  await click('Siguiente')
  await click('Siguiente')
  await click('probar claude')
  await click('Siguiente')
  await click('Codex')
  await click('Gemini')
  await click('Conectar 2 agentes')
}

it('instala lo de todos de una vez y pasa solo a conectar', async () => {
  await toQueue()
  expect(fx.asked).toEqual(['node', 'codex', 'gemini'])
  expect(document.body.textContent).toContain('probar codex')
  await click('probar codex')
  await click('Siguiente')
  expect(document.body.textContent).toContain('probar gemini')
  expect(fx.asked).toHaveLength(3)
})

it('si uno falla, los demás se instalan igual y se dice cuál falló', async () => {
  fx.fail = 'codex'
  await toQueue()
  expect(fx.asked).toEqual(['node', 'codex', 'gemini'])
  expect(document.body.textContent).toContain('fallo codex')
})
