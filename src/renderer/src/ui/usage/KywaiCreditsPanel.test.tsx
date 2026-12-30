import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KywaiCreditsState } from '@shared/types'

const fixture = vi.hoisted(() => ({ state: { status: 'none' } as KywaiCreditsState, asked: [] as number[], opened: [] as string[], voice: undefined as unknown }))
vi.mock('@/lib/api', () => ({
  isWeb: false,
  api: {
    getKywaiCredits: async (since: number) => {
      fixture.asked.push(since)
      return fixture.state
    },
    liveVoiceStatus: async () => fixture.voice ?? { ready: false, source: null },
    openExternal: async (url: string) => {
      fixture.opened.push(url)
    }
  }
}))

import { KywaiCreditsPanel } from './KywaiCreditsPanel'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fixture.asked = []
  fixture.opened = []
  fixture.voice = undefined
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function show(from: number, pocket = false): Promise<void> {
  await act(async () => {
    root.render(<KywaiCreditsPanel from={from} pocket={pocket} />)
  })
}

describe('créditos kywai en «Uso y coste»', () => {
  it('sin cuenta kywai explica cómo enlazarla', async () => {
    fixture.state = { status: 'none' }
    await show(0)
    expect(host.textContent).toContain('Enlazar mi cuenta kywai')
  })

  it('la cuenta sin límite ve «Ilimitados», lo que habría gastado y sin botón de recargar', async () => {
    fixture.state = {
      status: 'ok', total: 1_000_000_000, month: 0, bought: 0, unlimited: true, plan: 'kywai Pro Max', planCredits: 2500, spent: 157, added: 0,
      byKind: [{ kind: 'aspecto', credits: 150, times: 1 }], moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos'
    }
    await show(0)
    const text = host.textContent ?? ''
    expect(text).toContain('Ilimitados')
    expect(text).toContain('157')
    expect(text).toContain('lo que habría costado')
    expect(text).not.toContain('Recargar créditos')
    expect(text).not.toContain('1.000.000.000')
  })

  it('enseña los que quedan, los gastados en el periodo y en qué, con el enlace para recargar', async () => {
    fixture.state = {
      status: 'ok', total: 143, month: 43, bought: 100, unlimited: false, plan: 'kywai Cloud', planCredits: 200, spent: 157, added: 300,
      byKind: [{ kind: 'aspecto', credits: 150, times: 1 }, { kind: 'imagen', credits: 7, times: 3 }],
      moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos'
    }
    await show(1_700_000_012_345)
    // El periodo se pide redondeado al minuto.
    expect(fixture.asked).toEqual([1_699_999_980_000])
    const text = host.textContent ?? ''
    expect(text).toContain('Créditos kywai')
    expect(text).toContain('143')
    expect(text).toContain('157')
    expect(text).toContain('Aspecto de agentes')
    expect(text).toContain('Imágenes con IA (GPU de kywai)')
    expect(text).toContain('3 veces')
    const topUp = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Recargar créditos'))
    act(() => topUp!.click())
    expect(fixture.opened).toEqual(['https://cuenta.kywai.app/cuenta/creditos'])
  })

  it('en la prueba gratis dice cuándo termina, cuánto se cobra y lleva a Mi cuenta para cancelar', async () => {
    const endsAt = Date.now() + 3 * 86_400_000 + 60_000
    fixture.state = {
      status: 'ok', total: 140, month: 40, bought: 100, unlimited: false, plan: 'kywai Cloud', planCredits: 200, spent: 0, added: 140, byKind: [], moves: [],
      topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos', trial: { endsAt, canceled: false, price: 10 }
    }
    await show(0)
    const text = host.textContent ?? ''
    expect(text).toContain('Prueba gratis de kywai Cloud')
    expect(text).toContain('Te quedan 4 días de prueba')
    expect(text).toContain('10 $ a tu tarjeta guardada')
    expect(text).toContain('No hay reembolso tras el cobro')
    const manage = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Gestionar o cancelar'))
    act(() => manage!.click())
    expect(fixture.opened).toEqual(['https://cuenta.kywai.app/cuenta/pagos'])
  })

  it('con la prueba cancelada dice que no se cobrará nada', async () => {
    fixture.state = {
      status: 'ok', total: 140, month: 40, bought: 100, unlimited: false, plan: 'kywai Cloud', planCredits: 200, spent: 0, added: 140, byKind: [], moves: [],
      topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos', trial: { endsAt: Date.now() + 86_400_000, canceled: true, price: 10 }
    }
    await show(0)
    expect(host.textContent).toContain('no se te cobrará nada')
    expect(host.textContent).toContain('Te queda 1 día de prueba')
    expect(host.textContent).not.toContain('No hay reembolso')
  })

  it('dice si aún no ha gastado nada en el periodo', async () => {
    fixture.state = { status: 'ok', total: 300, month: 200, bought: 100, unlimited: false, plan: null, planCredits: 0, spent: 0, added: 0, byKind: [], moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos' }
    await show(0)
    expect(host.textContent).toContain('No has gastado créditos kywai en este periodo.')
    expect(host.textContent).toContain('comprados o de regalo')
  })

  it('con el botón de kywai pocket enseña solo lo suyo del periodo', async () => {
    fixture.state = {
      status: 'ok', total: 143, month: 43, bought: 100, unlimited: false, plan: 'kywai Cloud', planCredits: 200, spent: 157, added: 300,
      byKind: [{ kind: 'aspecto', credits: 150, times: 1 }], moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos', pocket: { credits: 35, seconds: 1260, countedSince: 1000 }
    }
    await show(5000, true)
    const text = host.textContent ?? ''
    expect(text).toContain('21 min')
    expect(text).toContain('35 créditos')
    expect(text).not.toContain('157')
    expect(text).not.toContain('Aspecto de agentes')
  })

  it('en kywai Cloud enseña los minutos de voz de kywai pocket; sin esa cuenta no sale la tarjeta', async () => {
    fixture.state = { status: 'ok', total: 300, month: 200, bought: 100, unlimited: false, plan: null, planCredits: 0, spent: 0, added: 0, byKind: [], moves: [], topUpUrl: 'https://cuenta.kywai.app/cuenta/creditos' }
    await show(0)
    expect(host.textContent).not.toContain('Voz de kywai pocket')
    act(() => root.unmount())
    root = createRoot(host)
    fixture.voice = { ready: true, source: 'kywai', kywai: { usedMinutes: 12, freeMinutes: 60, minutePrice: 5 } }
    await show(0)
    expect(host.textContent).toContain('Voz de kywai pocket')
    expect(host.textContent).toContain('12 de 60 min')
  })
})
