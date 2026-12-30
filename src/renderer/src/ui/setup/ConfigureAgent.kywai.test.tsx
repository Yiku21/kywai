// «Configura Agente kywai»: en kywai Cloud viene incluido; en la app del equipo usa la cuenta kywai enlazada y, si
// falta, se enlaza desde esta misma ventana (el enlace de Ajustes → Conectores).
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fixture = vi.hoisted(() => ({
  info: { available: true, online: true, perCredit: 20, perMinute: 30, credits: 7, leftInBlock: 0, cloud: true, needsLink: false },
  status: { linked: false, apps: [] } as Record<string, unknown>,
  asked: [] as unknown[],
  opened: [] as string[],
  linkCalls: 0
}))
vi.mock('@/lib/api', () => ({
  isWeb: false,
  enEsteEquipo: true,
  clientBridge: () => null,
  api: {
    getKywaiAgent: async (fresh?: boolean) => {
      fixture.asked.push(fresh)
      return fixture.info
    },
    kywaiAppsStatus: async () => fixture.status,
    kywaiAppsLink: async () => {
      fixture.linkCalls++
      return { linked: false, apps: [], waiting: true, code: 'ABCD-1234', linkUrl: 'https://cuenta.kywai.app/conectar?c=ABCD-1234' }
    },
    kywaiAppsCancel: async () => ({ linked: false, apps: [] }),
    openExternal: async (url: string) => void fixture.opened.push(url)
  }
}))

import { KywaiIncluded } from './ConfigureAgent'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.useFakeTimers()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  Object.assign(fixture, { status: { linked: false, apps: [] }, asked: [], opened: [], linkCalls: 0 })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

async function open(): Promise<string> {
  await act(async () => root.render(<KywaiIncluded />))
  await act(async () => undefined)
  return host.textContent ?? ''
}

describe('Configura Agente kywai', () => {
  it('en kywai Cloud dice que viene incluido, lo que cuesta y los créditos que quedan', async () => {
    fixture.info = { ...fixture.info, available: true, cloud: true, needsLink: false }
    const text = await open()
    expect(text).toContain('Ya viene incluido en tu espacio de kywai Cloud')
    expect(text).toContain('Cuesta 1 crédito kywai cada 20 respuestas')
    expect(text).toContain('Te quedan 7 créditos.')
    expect(text).not.toContain('Enlazar con mi cuenta kywai')
  })

  it('en la app del equipo con la cuenta enlazada dice que usa esa cuenta, sin pedir nada más', async () => {
    fixture.info = { ...fixture.info, available: true, cloud: false, needsLink: false }
    const text = await open()
    expect(text).toContain('Usa tu cuenta kywai, ya enlazada con este equipo')
    expect(text).toContain('Te quedan 7 créditos.')
    expect(text).not.toContain('Enlazar con mi cuenta kywai')
  })

  it('sin la cuenta enlazada se enlaza desde aquí: abre Mi cuenta, enseña el código y al confirmar queda listo', async () => {
    fixture.info = { ...fixture.info, available: false, online: false, cloud: false, needsLink: true }
    expect(await open()).toContain('Funciona con tu cuenta kywai')
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Enlazar con mi cuenta kywai'))
    expect(button).toBeTruthy()
    await act(async () => button!.click())
    expect(fixture.linkCalls).toBe(1)
    expect(fixture.opened).toEqual(['https://cuenta.kywai.app/conectar?c=ABCD-1234'])
    expect(host.textContent).toContain('ABCD-1234')
    // La persona confirma en el navegador: al siguiente vistazo ya está enlazada y se pregunta al portal de nuevo.
    fixture.status = { linked: true, apps: [] }
    fixture.info = { ...fixture.info, available: true, online: true, needsLink: false }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600)
    })
    expect(fixture.asked).toContain(true)
    expect(host.textContent).toContain('Usa tu cuenta kywai, ya enlazada con este equipo')
    expect(host.textContent).not.toContain('ABCD-1234')
  })

  it('en «Tu primer agente» se prueba solo, una vez, en cuanto el agente se puede usar (no antes)', async () => {
    const ready = vi.fn()
    fixture.info = { ...fixture.info, available: false, online: false, cloud: false, needsLink: true }
    await act(async () => root.render(<KywaiIncluded onReady={ready} />))
    await act(async () => undefined)
    expect(ready).not.toHaveBeenCalled()
    // Enlaza la cuenta desde aquí: el portal ya lo acepta.
    fixture.info = { ...fixture.info, available: true, online: true, needsLink: false }
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Enlazar con mi cuenta kywai'))
    await act(async () => button!.click())
    // La persona confirma en el navegador: al mirar el estado, ya está enlazada y se pregunta al portal.
    fixture.status = { linked: true, apps: [] }
    await act(async () => void (await vi.advanceTimersByTimeAsync(2600)))
    await act(async () => undefined)
    expect(ready).toHaveBeenCalledTimes(1)
    // Volver a pintar no lo repite.
    await act(async () => root.render(<KywaiIncluded onReady={ready} />))
    expect(ready).toHaveBeenCalledTimes(1)
  })
})
