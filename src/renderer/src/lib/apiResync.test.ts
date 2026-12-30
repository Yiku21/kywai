import { afterEach, describe, expect, it, vi } from 'vitest'
import { resyncConfig } from './api'

// Un agente añadido o quitado en Mi cuenta mientras la app no recibía eventos (red cortada, ventana dormida)
// tiene que aparecer igual: la app vuelve a pedir la configuración y la aplica como un config.updated.
describe('resyncConfig', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('pide getConfig y lo entrega como config.updated', async () => {
    const config = { agents: [{ id: 'opencode-nvidia', name: 'NVIDIA', enabled: true }] }
    const fetch = vi.fn(async () => new Response(JSON.stringify({ result: config }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const cb = vi.fn()
    await resyncConfig(cb)
    expect(fetch).toHaveBeenCalledWith('/api/call/getConfig', expect.objectContaining({ method: 'POST' }))
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ kind: 'config.updated', config }))
  })

  it('sin conexión no rompe nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const cb = vi.fn()
    await resyncConfig(cb)
    expect(cb).not.toHaveBeenCalled()
  })
})
