import { describe, expect, it, vi } from 'vitest'
import { AppTriggers, portalFrom } from './appTriggers'

describe('disparadores de apps', () => {
  it('saca el portal y el token de la extensión «Apps conectadas»', () => {
    expect(portalFrom({ url: 'https://cuenta.kywai.app/mcp/apps', headers: { Authorization: 'Bearer kyl_x' } })).toEqual({ base: 'https://cuenta.kywai.app', headers: { Authorization: 'Bearer kyl_x' } })
    expect(portalFrom({ url: 'http://cuenta.kywai.app/mcp/apps', headers: { Authorization: 'x' } })).toBeNull()
    expect(portalFrom({ url: 'https://cuenta.kywai.app/mcp/apps' })).toBeNull()
    expect(portalFrom(null)).toBeNull()
  })

  it('habla con el portal y explica sus errores', async () => {
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/api/apps/eventos')) return new Response(JSON.stringify({ events: [{ id: 'm', triggerId: 'ti', slug: 'S', data: '{}', at: 1 }, { bad: true }] }))
      if (init?.method === 'POST') return new Response('<p>Conecta antes esa app en Mi cuenta → Apps conectadas.</p>', { status: 409 })
      return new Response(JSON.stringify({ types: [{ slug: 'GMAIL_NEW_GMAIL_MESSAGE', name: 'Nuevo correo' }] }))
    })
    const t = new AppTriggers(() => ({ base: 'https://p', headers: { Authorization: 'Bearer t' } }), fetchFn as unknown as typeof fetch)
    expect(await t.options('gmail')).toEqual([{ slug: 'GMAIL_NEW_GMAIL_MESSAGE', name: 'Nuevo correo' }])
    expect(await t.events()).toHaveLength(1)
    await expect(t.create('GMAIL_NEW_GMAIL_MESSAGE')).rejects.toThrow('Conecta antes esa app')
    expect(await new AppTriggers(() => null, fetchFn as unknown as typeof fetch).events()).toEqual([])
  })
})
