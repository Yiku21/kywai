// «Tu primer agente» (instalación nueva de escritorio): el Agente kywai ya viene puesto (29 nov 2026), no se ofrece
// para elegir: para quien no sabe de ordenadores, elegir agentes es lo difícil. Idioma → enlazar la cuenta → listo, sin
// instalar nada. «Prefiero empezar con otro agente» abre la lista de siempre. Si el portal no lo ofrece (modelo apagado
// y sin cuenta que enlazar), todo como antes.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fixture = vi.hoisted(() => ({ available: true, needsLink: true, online: true, added: [] as string[] }))
vi.mock('@/lib/api', () => ({
  isWeb: false,
  enEsteEquipo: true,
  clientBridge: () => null,
  api: {
    getKywaiAgent: async () => ({ available: fixture.available, online: fixture.online, perCredit: 20, perMinute: 30, credits: 100, leftInBlock: 0, cloud: false, needsLink: fixture.needsLink }),
    addAgent: async (a: { presetId: string }) => {
      fixture.added.push(a.presetId)
      const cfg = { agents: [{ id: a.presetId, name: 'Agente kywai', provider: 'kywai', enabled: true, stationId: 'st-1', color: '#08ba7d' }] }
      // Como en la app: el evento config.updated pone el equipo nuevo en la tienda.
      const { useCowork } = await import('@/store/cowork')
      useCowork.setState({ config: { ...useCowork.getState().config, ...cfg } as never })
      return cfg
    },
    getVerifiedAgents: async () => null,
    setupDetect: async () => [],
    checkAgent: async () => ({ ok: true, reply: 'hola' }),
    listModelOptions: async () => [],
    kywaiAppsStatus: async () => ({ linked: false, apps: [] }),
    kywaiAppsLink: async () => ({ linked: false, apps: [], waiting: true, code: 'ABCD-1234', linkUrl: 'https://cuenta.kywai.app/conectar?c=ABCD-1234' }),
    openExternal: async () => undefined
  }
}))

import { FirstAgent } from './FirstAgent'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.added = []
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const text = (): string => document.body.textContent ?? ''
const click = async (label: string): Promise<void> => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.includes(label))
  expect(b, label).toBeTruthy()
  await act(async () => b!.click())
}

async function render(): Promise<void> {
  await act(async () => root.render(<FirstAgent />))
  await act(async () => undefined)
}

describe('Tu primer agente: el Agente kywai ya viene puesto', () => {
  it('la bienvenida lo cuenta, sin nada que elegir, en 4 pasos', async () => {
    await render()
    expect(text()).toContain('Tu primer agente ya está puesto: el Agente kywai')
    expect(text()).toContain('Paso 1 de 4')
    expect(text()).toContain('Cuesta 1 crédito kywai cada 20 respuestas')
    expect(document.querySelectorAll('[role="radio"]')).toHaveLength(0)
  })

  it('«Empezar» lo añade al equipo y va directo a enlazar la cuenta, sin instalar ni elegir', async () => {
    await render()
    await click('Empezar')
    await act(async () => undefined)
    expect(fixture.added).toEqual(['kywai'])
    expect(text()).not.toContain('Instalamos lo que falta')
    expect(text()).not.toContain('¿Con qué agente empiezas?')
    expect(text()).toContain('Paso 2 de 4')
    expect(text()).toContain('Conéctalo y pruébalo')
    expect(text()).toContain('Enlaza tu cuenta kywai')
  })

  it('si el modelo está ocupado lo dice y deja seguir', async () => {
    fixture.online = false
    await render()
    expect(text()).toContain('está ocupado o descansando')
    fixture.online = true
  })

  it('«Prefiero empezar con otro agente» abre la lista de siempre, sin el Agente kywai ni nada elegido', async () => {
    await render()
    await click('Prefiero empezar con otro agente')
    expect(text()).toContain('¿Con qué agente empiezas?')
    expect(text()).toContain('Con tu suscripción de Claude')
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0)
    expect(fixture.added).toEqual([])
  })

  it('si el portal no lo ofrece (modelo apagado y sin cuenta que enlazar), todo como antes', async () => {
    Object.assign(fixture, { available: false, needsLink: false })
    await render()
    expect(text()).toContain('En unos minutos dejas listo tu primer agente')
    expect(text()).toContain('Paso 1 de 6')
    expect(text()).not.toContain('Prefiero empezar con otro agente')
    await click('Empezar')
    expect(text()).toContain('¿Con qué agente empiezas?')
    Object.assign(fixture, { available: true, needsLink: true })
  })
})
