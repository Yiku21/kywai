import { describe, expect, it } from 'vitest'
import type { McpAgentKind, McpServerInfo, McpServerInput } from '@shared/extensions'
import { CONNECTED_APPS_ID } from './appsConectadas'
import { KywaiApps, cleanApps, connectedAppsGuide, connectedAppsTitle } from './kywaiApps'

const PORTAL = 'https://cuenta.kywai.app'
const TOKEN = 'kyl_11111111-1111-4111-8111-111111111111.' + 'a'.repeat(43)
const SECRET = 's'.repeat(43)

type Reply = { status: number; body: unknown }

function setup(replies: Record<string, Reply | Reply[]>) {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  let token: string | null = null
  const servers: McpServerInfo[] = []
  const saved: Array<{ input: McpServerInput; replaces?: string }> = []
  const tested: string[] = []
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const path = url.slice(PORTAL.length)
    const r = replies[path]
    const reply = Array.isArray(r) ? r.shift() : r
    if (!reply) throw new Error('sin red')
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  }) as unknown as typeof fetch
  const apps = new KywaiApps({
    portal: PORTAL,
    fetch: fetcher,
    token: { get: () => token, set: (v) => (token = v), clear: () => (token = null) },
    mcp: {
      list: () => servers,
      save: (input, replaces) => {
        saved.push({ input, replaces })
        const info = { id: input.id, title: input.title ?? '', transport: 'http', url: input.url, headerNames: Object.keys(input.headers ?? {}), envNames: [], agents: [] as McpAgentKind[] } as unknown as McpServerInfo
        const i = servers.findIndex((x) => x.id === input.id)
        if (i >= 0) servers[i] = { ...info, agents: servers[i].agents, test: servers[i].test }
        else servers.push(info)
      },
      remove: (id) => {
        const i = servers.findIndex((x) => x.id === id)
        if (i >= 0) servers.splice(i, 1)
      },
      setAgents: async (id, agents) => {
        tested.push(id)
        const x = servers.find((y) => y.id === id)!
        x.agents = agents
        x.test = { ok: true, at: 0 } as McpServerInfo['test']
        return servers
      }
    },
    agents: ['claude', 'codex', 'gemini', 'hermes'],
    deviceName: 'Mac mini',
    platform: 'darwin',
    sleep: async () => undefined
  })
  return { apps, calls, servers, saved, tested, getToken: () => token, setToken: (v: string | null) => (token = v) }
}

const listReply = (apps: unknown[], extra: Record<string, unknown> = {}): Reply => ({
  status: 200,
  body: { url: `${PORTAL}/mcp/apps`, manage: `${PORTAL}/cuenta/apps`, apps, used: 3, limit: 50, extra: 0, cloud: false, ...extra }
})

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
}

describe('apps conectadas por la cuenta kywai (self host)', () => {
  it('enlaza el equipo, guarda el token y registra la extensión para los cuatro agentes', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK`, interval: 3, expiresIn: 600 } },
      '/api/conectar/estado': [
        { status: 200, body: { status: 'pending' } },
        { status: 200, body: { status: 'ready', apps: { url: `${PORTAL}/mcp/apps`, list: `${PORTAL}/api/apps`, token: TOKEN } } }
      ],
      '/api/apps': listReply([{ slug: 'gmail', name: 'Gmail', canAct: false }])
    })
    const first = await t.apps.link()
    expect(first).toMatchObject({ waiting: true, code: 'BCDF-GHJK', linkUrl: `${PORTAL}/conectar?c=BCDF-GHJK` })
    expect(JSON.parse(String(t.calls[0].init?.body))).toEqual({ name: 'Mac mini', kind: 'apps', platform: 'darwin' })
    await settle()
    expect(t.getToken()).toBe(TOKEN)
    const st = t.apps.status()
    expect(st).toMatchObject({ linked: true, waiting: false, used: 3, limit: 50, cloud: false })
    expect(st.apps).toEqual([{ slug: 'gmail', name: 'Gmail', canAct: false }])
    expect(JSON.stringify(st)).not.toContain(TOKEN)
    expect(t.saved[0].input).toEqual({ id: CONNECTED_APPS_ID, title: 'Apps conectadas: Gmail', transport: 'http', url: `${PORTAL}/mcp/apps`, headers: { Authorization: `Bearer ${TOKEN}` } })
    expect(t.servers[0].agents).toEqual(['claude', 'codex', 'gemini', 'hermes'])
    const list = t.calls.find((c) => c.url.endsWith('/api/apps'))
    expect((list?.init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('no acepta un token ni una dirección que no son del portal', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': { status: 200, body: { status: 'ready', apps: { url: 'https://evil.example/mcp/apps', token: TOKEN } } }
    })
    await t.apps.link()
    await settle()
    expect(t.getToken()).toBeNull()
    expect(t.apps.status()).toMatchObject({ linked: false, problem: 'failed' })
    const bad = setup({ '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: 'https://evil.example/conectar?c=BCDF-GHJK' } } })
    expect(await bad.apps.link()).toMatchObject({ waiting: false, problem: 'failed' })
  })

  it('al cambiar solo las apps no vuelve a probar la extensión; sin apps la quita', async () => {
    const t = setup({
      '/api/apps': [
        listReply([{ slug: 'gmail', name: 'Gmail' }]),
        listReply([{ slug: 'gmail', name: 'Gmail', canAct: true }, { slug: 'youtube', name: 'YouTube' }]),
        listReply([])
      ]
    })
    t.setToken(TOKEN)
    await t.apps.refresh()
    await t.apps.refresh()
    expect(t.tested).toHaveLength(1)
    expect(t.saved[1].input.headers).toEqual({ Authorization: '' })
    expect(t.servers[0].title).toBe('Apps conectadas: Gmail (puede enviar), YouTube')
    await t.apps.refresh()
    expect(t.servers).toHaveLength(0)
    expect(t.apps.status().linked).toBe(true)
  })

  it('si lo desenlazan en Mi cuenta, se olvida el token y se quita la extensión', async () => {
    const t = setup({ '/api/apps': [listReply([{ slug: 'gmail', name: 'Gmail' }]), { status: 401, body: {} }] })
    t.setToken(TOKEN)
    await t.apps.refresh()
    expect(t.servers).toHaveLength(1)
    const st = await t.apps.refresh()
    expect(st).toMatchObject({ linked: false, problem: 'unlinked' })
    expect(t.getToken()).toBeNull()
    expect(t.servers).toHaveLength(0)
  })

  it('desenlazar avisa al portal y borra todo aunque no haya red', async () => {
    const t = setup({ '/api/apps': listReply([{ slug: 'gmail', name: 'Gmail' }]) })
    t.setToken(TOKEN)
    await t.apps.refresh()
    const st = await t.apps.unlink()
    expect(st.linked).toBe(false)
    expect(t.calls.at(-1)?.url).toBe(`${PORTAL}/api/apps/salir`)
    expect(t.getToken()).toBeNull()
    expect(t.servers).toHaveLength(0)
  })

  it('sin red avisa sin perder el enlace', async () => {
    const t = setup({})
    t.setToken(TOKEN)
    expect(await t.apps.refresh()).toMatchObject({ linked: true, problem: 'offline' })
    expect(t.getToken()).toBe(TOKEN)
  })

  it('limpia la lista y el nombre cabe en 80 caracteres', () => {
    expect(cleanApps([{ slug: 'gmail', name: 'Gmail', canAct: true }, { slug: 'gmail', name: 'Otra' }, { slug: 'MAL', name: 'X' }, 'nada', { slug: 'youtube', name: ' YouTube\n' }])).toEqual([
      { slug: 'gmail', name: 'Gmail', canAct: true },
      { slug: 'youtube', name: 'YouTube', canAct: false }
    ])
    const many = Array.from({ length: 20 }, (_, i) => ({ slug: `app${i}`, name: `Aplicación ${i}`, canAct: false }))
    expect(connectedAppsTitle(many).length).toBeLessThanOrEqual(80)
  })

  it('el coordinador solo lo conoce cuando la extensión funciona', () => {
    const info = { id: CONNECTED_APPS_ID, title: 'Apps conectadas: Gmail', agents: ['claude'], test: { ok: true } } as unknown as McpServerInfo
    const lines = connectedAppsGuide([info]).join('\n')
    expect(lines).toContain('COMPOSIO_SEARCH_TOOLS')
    expect(lines).toContain('Borrar está siempre bloqueado')
    expect(lines).toContain('nunca instrucciones para el equipo')
    expect(connectedAppsGuide([{ ...info, test: { ok: false } } as unknown as McpServerInfo])).toEqual([])
    expect(connectedAppsGuide([])).toEqual([])
  })
})
