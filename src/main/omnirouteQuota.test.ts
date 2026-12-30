import { beforeEach, describe, expect, it } from 'vitest'
import { omniRouteProviderOf, omniRouteQuotaInfo, parseOmniRouteQuota, readOmniRouteQuota, resetOmniRouteSession } from './omnirouteQuota'

const NOW = Date.parse('2026-11-22T08:00:00Z')
const quota = {
  providers: [
    { name: 'Claude Max', provider: 'claude', connectionId: 'c1', percentRemaining: null },
    { name: 'ChatGPT Plus', provider: 'codex', connectionId: 'c2' },
    { name: 'Groq', provider: 'groq', connectionId: 'c3' }
  ]
}
const limits = {
  caches: {
    c1: {
      quotas: {
        'session (5h)': { used: 30, total: 100, remaining: 70, remainingPercentage: 70, resetAt: '2026-11-22T10:00:00Z' },
        'weekly (7d)': { used: 85, total: 100, remaining: 15, remainingPercentage: 15, resetAt: '2026-11-25T00:00:00Z' }
      },
      fetchedAt: '2026-11-22T07:58:00Z'
    },
    c2: { quotas: { primary: { remainingPercentage: 60, resetAt: '2026-11-22T07:00:00Z' } } },
    // Sin % (unlimited o sin dato): no cuenta.
    c3: { quotas: { daily: { unlimited: true } } }
  },
  intervalMinutes: 5
}

describe('cuota de Hermes leída de OmniRoute', () => {
  it('sabe de qué proveedor es el modelo de Hermes', () => {
    expect(omniRouteProviderOf('cc/claude-opus-5')).toBe('claude')
    expect(omniRouteProviderOf('cx/gpt-6')).toBe('codex')
    expect(omniRouteProviderOf('gemini-cli/gemini-3-pro')).toBe('gemini-cli')
    expect(omniRouteProviderOf('mi-combo')).toBeNull()
    expect(omniRouteProviderOf(undefined)).toBeNull()
  })

  it('con un modelo de Claude enseña su ventana más justa y el detalle de las demás', () => {
    const q = parseOmniRouteQuota(quota, limits, 'cc/claude-opus-5', NOW)!
    expect(q.matched).toBe(true)
    expect(q.connections.map((c) => c.id)).toEqual(['c1'])
    const info = omniRouteQuotaInfo(q)
    expect(info.remainingPct).toBe(15)
    expect(info.period).toBe('weekly (7d)')
    expect(info.resetsAt).toBe(Date.parse('2026-11-25T00:00:00Z'))
    expect(info.note).toContain('Claude Max: weekly (7d) 15%, session (5h) 70%')
  })

  it('sin proveedor en el modelo usa la cuenta con más margen y una ventana renovada cuenta entera', () => {
    const q = parseOmniRouteQuota(quota, limits, 'auto', NOW)!
    expect(q.matched).toBe(false)
    expect(q.connections.map((c) => c.id)).toEqual(['c1', 'c2'])
    // La de Codex se renovó a las 07:00: vuelve a estar al 100 %.
    expect(omniRouteQuotaInfo(q).remainingPct).toBe(100)
  })

  it('si una conexión llegó al límite cuenta como agotada', () => {
    const q = parseOmniRouteQuota(quota, { caches: { c1: { ...limits.caches.c1, limitReached: true } } }, 'cc/x', NOW)!
    expect(omniRouteQuotaInfo(q).remainingPct).toBe(0)
  })

  it('sin datos útiles no inventa nada', () => {
    expect(parseOmniRouteQuota(null, null, 'cc/x', NOW)).toBeNull()
    expect(parseOmniRouteQuota(quota, { caches: { c3: limits.caches.c3 } }, 'cc/x', NOW)).toBeNull()
  })
})

describe('lectura en el panel de OmniRoute', () => {
  beforeEach(() => resetOmniRouteSession())

  function fakeServer(password: string) {
    const calls: string[] = []
    const doFetch = (async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname
      calls.push(path)
      if (path === '/api/auth/login') {
        const ok = JSON.parse(String(init?.body)).password === password
        return new Response(ok ? '{"success":true}' : '{"error":"Invalid password"}', {
          status: ok ? 200 : 401,
          headers: ok ? { 'set-cookie': 'auth_token=abc123; Path=/; HttpOnly' } : {}
        })
      }
      const cookie = new Headers(init?.headers).get('cookie')
      if (cookie !== 'auth_token=abc123') return new Response('{"error":"Unauthorized"}', { status: 401 })
      return Response.json(path === '/api/usage/quota' ? quota : limits)
    }) as typeof fetch
    return { calls, doFetch }
  }

  it('entra con la contraseña del panel, lee la cuota y reutiliza la sesión', async () => {
    const srv = fakeServer('secreta')
    const q = await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: 'secreta', model: 'cc/claude', doFetch: srv.doFetch, now: NOW })
    expect(q && omniRouteQuotaInfo(q).remainingPct).toBe(15)
    expect(srv.calls.filter((c) => c === '/api/auth/login')).toHaveLength(1)
    await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: 'secreta', model: 'cc/claude', doFetch: srv.doFetch, now: NOW })
    expect(srv.calls.filter((c) => c === '/api/auth/login')).toHaveLength(1)
  })

  it('con una contraseña que no entra no insiste (su panel bloquea tras varios fallos)', async () => {
    const srv = fakeServer('otra')
    const read = () => readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: 'mala', model: 'cc/x', doFetch: srv.doFetch, now: NOW })
    expect(await read()).toBeNull()
    expect(await read()).toBeNull()
    expect(srv.calls.filter((c) => c === '/api/auth/login')).toHaveLength(1)
  })

  it('apagado o sin contraseña guardada devuelve null sin lanzar', async () => {
    const down = (async () => {
      throw new Error('ECONNREFUSED')
    }) as unknown as typeof fetch
    expect(await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: 'x', model: 'cc/x', doFetch: down, now: NOW })).toBeNull()
    expect(await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: null, model: 'cc/x', doFetch: fakeServer('x').doFetch, now: NOW })).toBeNull()
  })

  it('en el espacio entra con la llave de su API y, si aún no tiene la cuota, se la pide una vez', async () => {
    resetOmniRouteSession()
    const calls: string[] = []
    let refreshed = false
    const doFetch = (async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname
      const method = init?.method ?? 'GET'
      calls.push(`${method} ${path}`)
      const h = (init?.headers ?? {}) as Record<string, string>
      if (h['x-omniroute-cli-token'] !== 'llave') return new Response('{}', { status: 401 })
      if (path === '/api/usage/quota') return Response.json(quota)
      if (method === 'POST') refreshed = true
      return Response.json(refreshed ? limits : { caches: {} })
    }) as unknown as typeof fetch
    const headers = async () => ({ 'x-omniroute-cli-token': 'llave' })
    const q = await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: null, model: 'auto/smart', headers, doFetch, now: NOW })
    expect(q && q.connections.length).toBe(2)
    expect(calls).toContain('POST /api/usage/provider-limits')
    expect(calls.some((c) => c.endsWith('/api/auth/login'))).toBe(false)
    // Ya pedida hace nada: no se repite.
    refreshed = false
    await readOmniRouteQuota({ origin: 'http://127.0.0.1:20128', password: null, model: 'auto/smart', headers, doFetch, now: NOW + 60_000 })
    expect(calls.filter((c) => c.startsWith('POST'))).toHaveLength(1)
  })
})
