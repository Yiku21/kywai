// «Añadir un agente»: el Agente kywai (el modelo propio de kywai) sale donde se puede usar: en kywai Cloud o en la app
// del equipo con la cuenta kywai (también antes de enlazarla), y solo con el modelo encendido en el portal.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fixture = vi.hoisted(() => ({ available: false, cloud: true, needsLink: false }))
vi.mock('@/lib/api', () => ({
  isWeb: true,
  enEsteEquipo: false,
  clientBridge: () => null,
  api: {
    getVerifiedAgents: async () => null,
    getKywaiAgent: async () => ({ available: fixture.available, online: fixture.available, perCredit: 20, perMinute: 30, credits: 7, leftInBlock: 0, cloud: fixture.cloud, needsLink: fixture.needsLink })
  }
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

async function open(): Promise<string> {
  await act(async () => root.render(<AddAgent existing={[]} onClose={() => undefined} onAdded={() => undefined} />))
  await act(async () => undefined)
  return document.body.textContent ?? ''
}

describe('Añadir un agente: Agente kywai', () => {
  it('con el modelo apagado en el portal el catálogo no lo enseña', async () => {
    Object.assign(fixture, { available: false, cloud: true, needsLink: false })
    const text = await open()
    expect(text).toContain('Diseño, textos y código de calidad.')
    expect(text).not.toContain('Incluido en kywai Cloud')
  })

  it('en kywai Cloud sale con «Incluido en kywai Cloud» y que se paga con créditos kywai', async () => {
    Object.assign(fixture, { available: true, cloud: true, needsLink: false })
    const text = await open()
    expect(text).toContain('El modelo propio de kywai')
    expect(text).toContain('Incluido en kywai Cloud')
    expect(text).toContain('Créditos kywai')
  })

  it('en la app del equipo sale con «Con tu cuenta kywai», esté ya enlazada o falte enlazarla', async () => {
    Object.assign(fixture, { available: true, cloud: false, needsLink: false })
    let text = await open()
    expect(text).toContain('Con tu cuenta kywai')
    expect(text).not.toContain('Incluido en kywai Cloud')
    await act(async () => root.unmount())
    root = createRoot(host)
    Object.assign(fixture, { available: false, cloud: false, needsLink: true })
    text = await open()
    expect(text).toContain('El modelo propio de kywai')
    expect(text).toContain('Con tu cuenta kywai')
  })

  it('en la app del equipo con la cuenta enlazada pero el modelo apagado no sale', async () => {
    Object.assign(fixture, { available: false, cloud: false, needsLink: false })
    expect(await open()).not.toContain('Con tu cuenta kywai')
  })
})
