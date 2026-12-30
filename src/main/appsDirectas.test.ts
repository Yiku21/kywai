// Conexión directa con un servicio de mentira: inicio de sesión (OAuth 2.1) y servidor MCP, todo por el `fetch` que se le
// da. El navegador es otro `fetch` a la dirección de vuelta de este equipo.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getAppPath: () => tmpdir(), getPath: () => tmpdir() } }))

import type { AppDirecta } from '@shared/appsDirectas'
import { APPS_DIRECTAS_ID, AppsDirectas, guiaDirectas, notaDirectas, tituloDirectas, type AppsDirectasDeps } from './appsDirectas'
import { McpRegistry, initExtensions, listMcp, removeMcp, saveMcp, setMcpAgents } from './extensions'

const APP: AppDirecta = { slug: 'notas', name: 'Notas', url: 'https://mcp.notas.test/mcp', cat: 'documentos', modo: 'navegador', composio: ['notas'] }
const CLAVE: AppDirecta = { ...APP, slug: 'conclave', name: 'Con clave', modo: 'clave' }
const PROPIA: AppDirecta = { ...APP, slug: 'propia', name: 'Propia', modo: 'propia' }
const rot = { available: () => true, encrypt: (s: string) => Buffer.from(s).toString('base64'), decrypt: (s: string) => Buffer.from(s, 'base64').toString() }
const LOCAL: AppDirecta = { ...APP, slug: 'solo-local', vuelta: 'local' }
const HTTPS: AppDirecta = { ...APP, slug: 'solo-https', vuelta: 'https' }
const HERRAMIENTAS = [
  { name: 'search_notes', description: 'Search notes', inputSchema: { type: 'object' } },
  { name: 'create_note', description: 'Create a note', inputSchema: { type: 'object' } },
  { name: 'delete_note', description: 'Delete a note', inputSchema: { type: 'object' } },
  { name: 'run_sql', description: 'Run a query', annotations: { readOnlyHint: false } }
]

/** El servicio: da de alta, comprueba PKCE, da permisos que caducan y atiende sus herramientas. */
function servicio(o: { sse?: boolean; soloLocal?: boolean; recurso?: string } = {}) {
  const s = {
    vale: 'a0',
    renovar: 'r0',
    renovaciones: 0,
    rechazaRenovar: false,
    dura: 3600,
    altas: [] as Array<Record<string, unknown>>,
    canjes: [] as URLSearchParams[],
    revocados: [] as string[],
    usadas: [] as unknown[],
    reto: '',
    caido: false
  }
  const json = (v: unknown, status = 200, h: Record<string, string> = {}): Response => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', ...h } })
  const fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(url)
    const h = new Headers(init.headers)
    if (url === APP.url) {
      if (s.caido) throw new Error('sin red')
      if (h.get('authorization') !== `Bearer ${s.vale}` && h.get('authorization') !== 'Bearer clave-buena')
        return new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer resource_metadata="https://mcp.notas.test/.well-known/oauth-protected-resource/mcp"' } })
      const m = JSON.parse(String(init.body)) as { id?: number; method: string; params: { name: string; arguments: unknown } }
      if (m.id === undefined) return new Response(null, { status: 202 })
      let result: unknown = { protocolVersion: '2025-06-18', capabilities: {} }
      if (m.method === 'tools/list') result = { tools: HERRAMIENTAS }
      if (m.method === 'tools/call') {
        s.usadas.push(m.params)
        result = { content: [{ type: 'text', text: `hecho ${m.params.name}` }] }
      }
      const r = { jsonrpc: '2.0', id: m.id, result }
      return o.sse ? new Response(`event: message\r\ndata: ${JSON.stringify(r)}\r\n\r\n`, { headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 's1' } }) : json(r)
    }
    if (u.pathname === '/.well-known/oauth-protected-resource/mcp') return json({ resource: o.recurso ?? APP.url, authorization_servers: ['https://auth.notas.test'], scopes_supported: ['notes'] })
    if (url === 'https://auth.notas.test/.well-known/oauth-authorization-server')
      return json({
        issuer: 'https://auth.notas.test',
        authorization_endpoint: 'https://auth.notas.test/authorize',
        token_endpoint: 'https://auth.notas.test/token',
        registration_endpoint: 'https://auth.notas.test/register',
        revocation_endpoint: 'https://auth.notas.test/revoke',
        token_endpoint_auth_methods_supported: ['none'],
        code_challenge_methods_supported: ['S256']
      })
    if (u.pathname === '/register') {
      const b = JSON.parse(String(init.body)) as Record<string, unknown>
      s.altas.push(b)
      if (o.soloLocal && !String((b.redirect_uris as string[])[0]).startsWith('http://localhost')) return json({ error: 'invalid_redirect_uri' }, 400)
      return json({ client_id: 'c1' }, 201)
    }
    if (u.pathname === '/token') {
      const b = new URLSearchParams(String(init.body))
      s.canjes.push(b)
      if (b.get('grant_type') === 'refresh_token') {
        await new Promise((ok) => setTimeout(ok, 10))
        if (s.rechazaRenovar || b.get('refresh_token') !== s.renovar) return json({ error: 'invalid_grant' }, 400)
        s.renovaciones++
      } else if (createHash('sha256').update(b.get('code_verifier') ?? '').digest('base64url') !== s.reto) return json({ error: 'invalid_grant' }, 400)
      const n = s.renovaciones + 1
      s.vale = `acceso-secreto-${n}`
      s.renovar = `renovar-secreto-${n}`
      return json({ access_token: s.vale, refresh_token: s.renovar, expires_in: s.dura, token_type: 'bearer' })
    }
    if (u.pathname === '/revoke') {
      s.revocados.push(new URLSearchParams(String(init.body)).get('token') ?? '')
      return json({})
    }
    return new Response('', { status: 404 })
  }
  return { s, fetch }
}

const puertoLibre = (): Promise<number> =>
  new Promise((ok) => {
    const x = createServer().listen(0, () => {
      const p = (x.address() as { port: number }).port
      x.close(() => ok(p))
    })
  })

const abiertas: AppsDirectas[] = []
afterEach(() => abiertas.splice(0).forEach((a) => a.cerrar()))

async function montar(o: Parameters<typeof servicio>[0] & { nube?: string; dir?: string } = {}, con: Partial<AppsDirectasDeps> = {}) {
  const serv = servicio(o)
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), 'kywai-directas-'))
  const reg = new McpRegistry(join(dir, 'mcp.json'), rot)
  initExtensions(reg, { geminiDir: join(dir, 'gemini') })
  const puerto = await puertoLibre()
  const d = new AppsDirectas({
    file: join(dir, 'apps.json'),
    cipher: rot,
    fetch: serv.fetch,
    mcp: { list: listMcp, save: saveMcp, remove: removeMcp, setAgents: setMcpAgents },
    agents: ['claude', 'codex'],
    origen: () => o.nube ?? null,
    idioma: () => 'es',
    buscarApp: (x) => [APP, CLAVE, PROPIA, LOCAL, HTTPS].find((a) => a.slug === x) ?? null,
    puerto,
    ...con
  })
  abiertas.push(d)
  return { ...serv, d, reg, dir, puerto }
}

/** Lo que hace la persona: abre la página, autoriza y el servicio la devuelve. */
function autoriza(s: { reto: string }, url: string, cambia: Record<string, string> = {}): string {
  const p = new URL(url).searchParams
  s.reto = p.get('code_challenge') ?? ''
  const v = new URL(p.get('redirect_uri')!)
  for (const [k, x] of Object.entries({ code: 'codigo', state: p.get('state')!, ...cambia })) v.searchParams.set(k, x)
  return v.href
}

async function conectada(o: Parameters<typeof montar>[0] = {}) {
  const m = await montar(o)
  const r = await m.d.conectar('notas')
  if (!('url' in r)) throw new Error(JSON.stringify(r))
  expect(await m.d.vuelta(autoriza(m.s, r.url))).toBe(true)
  return m
}

describe('conectar iniciando sesión en el navegador', () => {
  it('de principio a fin: vuelve a este equipo, queda en verde y los agentes la tienen', async () => {
    const m = await montar()
    const r = (await m.d.conectar('notas')) as { url: string }
    const p = new URL(r.url).searchParams
    expect(new URL(r.url).origin).toBe('https://auth.notas.test')
    expect([p.get('resource'), p.get('scope'), p.get('code_challenge_method')]).toEqual([APP.url, 'notes', 'S256'])
    expect(m.s.altas[0]).toMatchObject({ client_name: 'kywai', redirect_uris: [`http://localhost:${m.puerto}/__kywai/vuelta-app`] })
    expect(m.d.estado().waiting).toEqual({ slug: 'notas', url: r.url })
    const pagina = await fetch(autoriza(m.s, r.url))
    expect(pagina.status).toBe(200)
    await vi.waitFor(() => expect(m.d.estado().connected).toEqual([{ slug: 'notas', status: 'active', canAct: false, tools: 4 }]))
    expect(m.d.estado()).toMatchObject({ waiting: null, error: null })
    await vi.waitFor(() => expect(m.reg.get(APPS_DIRECTAS_ID)?.agents).toEqual(['claude', 'codex']))
    expect(m.reg.get(APPS_DIRECTAS_ID)).toMatchObject({ title: 'Apps directas: Notas', test: { ok: true } })
  })

  it('el permiso se guarda cifrado y no llega a la interfaz ni a la extensión de los agentes', async () => {
    const m = await conectada()
    expect(readFileSync(join(m.dir, 'apps.json'), 'utf8')).not.toContain('secreto')
    expect(JSON.stringify(m.d.estado()) + JSON.stringify(m.reg.resolved())).not.toContain('secreto')
  })

  it('una vuelta con otro «state», o usada dos veces, no vale', async () => {
    const m = await montar()
    const r = (await m.d.conectar('notas')) as { url: string }
    expect(await m.d.vuelta(autoriza(m.s, r.url, { state: 'otro' }))).toBe(false)
    expect(m.d.estado().waiting).not.toBeNull()
    expect(await m.d.vuelta(autoriza(m.s, r.url, { iss: 'https://malo.test' }))).toBe(false)
    const buena = autoriza(m.s, r.url)
    expect(await m.d.vuelta(buena)).toBe(true)
    expect(await m.d.vuelta(buena)).toBe(false)
  })

  it('si la persona no da permiso, lo dice y no conecta nada', async () => {
    const m = await montar()
    const r = (await m.d.conectar('notas')) as { url: string }
    const u = new URL(autoriza(m.s, r.url, { error: 'access_denied' }))
    u.searchParams.delete('code')
    expect(await m.d.vuelta(u.href)).toBe(false)
    expect(m.d.estado().error).toContain('Notas')
    expect(m.d.estado().connected).toEqual([])
  })

  it('en kywai Cloud vuelve al espacio; si el servicio no lo admite, al equipo y se pega la dirección', async () => {
    const nube = 'https://yo.nube.kywai.app'
    const a = await montar({ nube })
    await a.d.conectar('notas')
    expect(a.s.altas[0].redirect_uris).toEqual([`${nube}/__kywai/vuelta-app`])
    const b = await montar({ nube, soloLocal: true })
    const r = (await b.d.conectar('notas')) as { url: string }
    expect(b.s.altas).toHaveLength(2)
    const pegada = autoriza(b.s, r.url)
    expect(pegada).toMatch(/^http:\/\/localhost:/)
    expect(await b.d.vuelta(`  ${pegada} `)).toBe(true)
  })

  it('respeta adónde deja volver cada servicio: solo al equipo, o solo a https', async () => {
    const nube = await montar({ nube: 'https://yo.nube.kywai.app' })
    await nube.d.conectar('solo-local')
    expect(nube.s.altas.map((a) => (a.redirect_uris as string[])[0])).toEqual([`http://localhost:${nube.puerto}/__kywai/vuelta-app`])
    expect(await nube.d.conectar('solo-https')).toHaveProperty('url')
    const casa = await montar()
    expect(await casa.d.conectar('solo-https')).toEqual({ error: expect.stringContaining('kywai Cloud') })
    expect(casa.s.altas).toEqual([])
  })

  it('si el servicio declara otra dirección, no la pide al iniciar sesión ni al canjear', async () => {
    const m = await conectada({ recurso: 'https://mcp.notas.test' })
    expect(m.s.canjes.map((c) => c.has('resource'))).toEqual([false])
  })

  it('sin dónde cifrar no se conecta', async () => {
    const m = await montar({}, { cipher: { ...rot, available: () => false } })
    expect(await m.d.conectar('notas')).toHaveProperty('error')
  })

  it('con una clave: se prueba antes de guardarla', async () => {
    const m = await montar()
    expect(await m.d.conectar('conclave', { token: 'clave-mala' })).toHaveProperty('error')
    expect(m.d.estado().connected).toEqual([])
    expect(await m.d.conectar('conclave', { token: 'clave-buena' })).toEqual({ ok: true })
    expect(m.d.estado().connected[0].slug).toBe('conclave')
  })

  it('con una app propia usa sus datos y no se da de alta', async () => {
    const m = await montar()
    expect(await m.d.conectar('propia')).toHaveProperty('error')
    const r = (await m.d.conectar('propia', { clientId: 'mi-app', clientSecret: 'mi-secreto' })) as { url: string }
    expect(new URL(r.url).searchParams.get('client_id')).toBe('mi-app')
    expect(m.s.altas).toEqual([])
  })
})

describe('lo que pueden hacer los agentes', () => {
  it('«Solo leer» lee y no escribe; con «Puede actuar» escribe; borrar, nunca', async () => {
    const m = await conectada({ sse: true })
    expect(await m.d.usar('notas', 'search_notes', { q: 'x' })).toEqual({ content: [{ type: 'text', text: 'hecho search_notes' }] })
    await expect(m.d.usar('notas', 'create_note', {})).rejects.toThrow('Solo leer')
    await m.d.permitir('notas', true)
    expect(m.reg.get(APPS_DIRECTAS_ID)?.title).toBe('Apps directas: Notas (puede enviar)')
    await m.d.usar('notas', 'create_note', { t: 1 })
    await expect(m.d.usar('notas', 'delete_note', {})).rejects.toThrow('Borrar')
    await expect(m.d.usar('notas', 'run_sql', { query: 'DROP TABLE notas' })).rejects.toThrow('Borrar')
    expect(m.s.usadas).toEqual([
      { name: 'search_notes', arguments: { q: 'x' } },
      { name: 'create_note', arguments: { t: 1 } }
    ])
  })

  it('busca la herramienta que toca, sin enseñar las que borran', async () => {
    const m = await conectada()
    const r = await m.d.buscar('create note')
    expect((JSON.parse(r) as { herramientas: Array<{ herramienta: string; permitida: unknown }> }).herramientas[0]).toMatchObject({ herramienta: 'create_note', permitida: expect.stringContaining('Solo leer') })
    expect(r).not.toContain('delete_note')
    await expect(m.d.buscar('x', 'gmail')).rejects.toThrow('no está conectada')
  })

  it('el servidor local pide su llave y no habla con páginas web', async () => {
    const m = await conectada()
    const s = m.reg.get(APPS_DIRECTAS_ID)!
    const pide = (headers: Record<string, string>): Promise<Response> => fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
    expect((await pide({})).status).toBe(401)
    expect((await pide({ ...s.headers, origin: 'https://malo.test' })).status).toBe(401)
    const r = (await (await pide(s.headers)).json()) as { result: { tools: Array<{ name: string }> } }
    expect(r.result.tools.map((t) => t.name)).toEqual(['apps_buscar', 'apps_usar'])
  })
})

describe('el permiso con el tiempo', () => {
  it('se renueva una sola vez aunque lo pidan varias tareas a la vez', async () => {
    const m = await conectada()
    m.s.vale = 'ya-no-vale-el-anterior'
    const r = await Promise.all([1, 2, 3].map(() => m.d.usar('notas', 'search_notes', {})))
    expect(r).toHaveLength(3)
    expect(m.s.renovaciones).toBe(1)
    expect(m.d.estado().connected[0].status).toBe('active')
  })

  it('si el servicio ya no lo renueva, pide volver a conectarla y los agentes dejan de tenerla', async () => {
    const m = await conectada()
    m.s.vale = 'otro'
    m.s.rechazaRenovar = true
    await expect(m.d.usar('notas', 'search_notes', {})).rejects.toThrow('vuelva a conectar')
    expect(m.d.estado().connected[0].status).toBe('broken')
    await vi.waitFor(() => expect(m.reg.get(APPS_DIRECTAS_ID)).toBeNull())
    const r = (await m.d.conectar('notas')) as { url: string }
    m.s.rechazaRenovar = false
    expect(await m.d.vuelta(autoriza(m.s, r.url))).toBe(true)
    expect(m.d.estado().connected[0].status).toBe('active')
  })

  it('un corte de red no la da por caducada', async () => {
    const m = await conectada()
    m.s.caido = true
    await expect(m.d.usar('notas', 'search_notes', {})).rejects.toThrow('sin red')
    expect(m.d.estado().connected[0].status).toBe('active')
  })

  it('al reiniciar kywai sigue conectada, con dirección y llave nuevas y los agentes que eligió la persona', async () => {
    const a = await conectada()
    a.reg.setAgents(APPS_DIRECTAS_ID, ['codex'])
    const antes = a.reg.get(APPS_DIRECTAS_ID)!
    a.d.cerrar()
    const b = await montar({ dir: a.dir }, { fetch: a.fetch })
    await b.d.registrar()
    const ahora = b.reg.get(APPS_DIRECTAS_ID)!
    expect(ahora.agents).toEqual(['codex'])
    expect(ahora.headers.Authorization).not.toBe(antes.headers.Authorization)
    expect(await b.d.usar('notas', 'search_notes', {})).toBeTruthy()
  })

  it('desconectar la quita de los agentes y le dice al servicio que olvide el permiso', async () => {
    const m = await conectada()
    const { renovar } = m.s
    expect((await m.d.desconectar('notas')).connected).toEqual([])
    expect(m.reg.get(APPS_DIRECTAS_ID)).toBeNull()
    await vi.waitFor(() => expect(m.s.revocados).toEqual([renovar]))
  })
})

describe('lo que se le cuenta al equipo', () => {
  it('el título cabe siempre y la guía dice que se use antes que Composio', async () => {
    const muchas = Array.from({ length: 20 }, (_, i) => ({ name: `Aplicación ${i}`, canAct: true }))
    expect(tituloDirectas(muchas).length).toBeLessThanOrEqual(80)
    expect(tituloDirectas(muchas)).toMatch(/ y \d+ más$/)
    await conectada()
    expect(guiaDirectas(listMcp()).join('\n')).toContain('Notas')
    expect(guiaDirectas([])).toEqual([])
    expect(notaDirectas('Apps directas: Notas')).toContain('Tienes: Notas')
  })
})
