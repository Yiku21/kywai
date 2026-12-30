// Iniciar sesión en el navegador en un servidor MCP oficial (OAuth 2.1, como pide el protocolo MCP): se averigua dónde se
// inicia sesión (RFC 9728 y RFC 8414), kywai se da de alta solo (RFC 7591), la persona autoriza en la página del
// servicio con PKCE y se canjea el código por el permiso, que se renueva solo. kywai nunca ve la contraseña.
import { createHash, randomBytes } from 'node:crypto'

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

/** El servidor dijo que el permiso ya no vale: hay que volver a iniciar sesión. */
export class PermisoCaducado extends Error {}

export interface ServidorDeSesion {
  authorizationEndpoint: string
  tokenEndpoint: string
  registrationEndpoint?: string
  revocationEndpoint?: string
  authMethods: string[]
  scopes?: string[]
  /** A quién va el permiso (RFC 8707): solo si el servicio declara justo esta dirección. */
  resource?: string
  issuer?: string
  /** El servicio devuelve siempre quién es (`iss`) en la vuelta (RFC 9207). */
  issEnVuelta: boolean
}

export interface ClienteOAuth {
  clientId: string
  clientSecret?: string
  authMethod: 'none' | 'client_secret_post' | 'client_secret_basic'
}

export interface Permiso {
  access: string
  refresh?: string
  /** Cuándo caduca (ms); sin él, no se sabe. */
  expiresAt?: number
}

const ESPERA = 20_000
const señal = (): AbortSignal => AbortSignal.timeout(ESPERA)

function https(u: unknown): string | undefined {
  if (typeof u !== 'string') return undefined
  try {
    const x = new URL(u)
    return x.protocol === 'https:' && !x.username && !x.password ? x.href : undefined
  } catch {
    return undefined
  }
}

const textos = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined)

async function leerJson(f: FetchLike, url: string): Promise<Record<string, unknown> | null> {
  try {
    const r = await f(url, { headers: { accept: 'application/json' }, signal: señal() })
    if (!r.ok) return null
    const d = (await r.json()) as unknown
    return d && typeof d === 'object' && !Array.isArray(d) ? (d as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Dónde y cómo se inicia sesión en este servidor MCP. */
export async function descubrir(mcpUrl: string, f: FetchLike): Promise<ServidorDeSesion> {
  const mcp = new URL(mcpUrl)
  const ruta = mcp.pathname.replace(/\/$/, '')
  // El 401 de una petición sin permiso dice dónde están los datos y qué permisos pide.
  let pista: string | undefined
  let scopePedido: string[] | undefined
  try {
    const r = await f(mcpUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kywai', version: '1.0' } } }),
      signal: señal()
    })
    const www = r.headers.get('www-authenticate') ?? ''
    pista = https(/resource_metadata="?([^",\s]+)"?/i.exec(www)?.[1])
    scopePedido = /\bscope="([^"]+)"/i.exec(www)?.[1]?.split(/\s+/).filter(Boolean)
    await r.body?.cancel().catch(() => undefined)
  } catch {
    /* se prueba con las direcciones de siempre */
  }
  let recurso: Record<string, unknown> | null = null
  for (const u of [pista, `${mcp.origin}/.well-known/oauth-protected-resource${ruta}`, `${mcp.origin}/.well-known/oauth-protected-resource`]) {
    if (u && (recurso = await leerJson(f, u))) break
  }
  // Los datos tienen que ser de este mismo servidor (que nadie pida permiso para otro sitio).
  const declarado = https(recurso?.resource)
  if (recurso && declarado && new URL(declarado).origin !== mcp.origin) recurso = null
  const base = https(textos(recurso?.authorization_servers)?.[0]) ?? mcp.origin
  const b = new URL(base)
  const rb = b.pathname.replace(/\/$/, '')
  let meta: Record<string, unknown> | null = null
  for (const u of new Set([
    `${b.origin}/.well-known/oauth-authorization-server${rb}`,
    `${b.origin}/.well-known/openid-configuration${rb}`,
    `${b.origin}${rb}/.well-known/openid-configuration`,
    `${b.origin}/.well-known/oauth-authorization-server`
  ])) {
    meta = await leerJson(f, u)
    if (meta && https(meta.authorization_endpoint) && https(meta.token_endpoint)) break
    meta = null
  }
  if (!meta) throw new Error('sin-datos')
  const pkce = textos(meta.code_challenge_methods_supported)
  if (pkce && !pkce.includes('S256')) throw new Error('sin-pkce')
  const delServidor = textos(meta.scopes_supported)
  const scopes = scopePedido ?? textos(recurso?.scopes_supported)
  return {
    authorizationEndpoint: https(meta.authorization_endpoint)!,
    tokenEndpoint: https(meta.token_endpoint)!,
    registrationEndpoint: https(meta.registration_endpoint),
    revocationEndpoint: https(meta.revocation_endpoint),
    authMethods: textos(meta.token_endpoint_auth_methods_supported) ?? ['client_secret_basic'],
    // «offline_access» es lo que da un permiso que se renueva solo, si el servicio lo tiene.
    scopes: scopes?.length ? [...new Set([...scopes, ...(delServidor?.includes('offline_access') ? ['offline_access'] : [])])] : undefined,
    // Si no la declara (Cloudflare) o declara otra (Semgrep, su raíz), pedirla hace que rechace el inicio de sesión.
    resource: declarado && recurso && declarado.replace(/\/+$/, '') === mcp.href.replace(/\/+$/, '') ? (recurso.resource as string) : undefined,
    issuer: typeof meta.issuer === 'string' ? meta.issuer : undefined,
    issEnVuelta: meta.authorization_response_iss_parameter_supported === true
  }
}

const METODOS = ['none', 'client_secret_post', 'client_secret_basic'] as const

function metodo(admitidos: string[], conSecreto: boolean): ClienteOAuth['authMethod'] {
  if (!conSecreto) return 'none'
  return admitidos.includes('client_secret_post') ? 'client_secret_post' : 'client_secret_basic'
}

/** kywai se da de alta en el servicio (con su propio nombre). */
export async function darseDeAlta(s: ServidorDeSesion, redirect: string, f: FetchLike): Promise<ClienteOAuth> {
  if (!s.registrationEndpoint) throw new Error('sin-alta')
  const pedido = s.authMethods.includes('none') ? 'none' : metodo(s.authMethods, true)
  const r = await f(s.registrationEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_name: 'kywai',
      client_uri: 'https://kywai.app',
      redirect_uris: [redirect],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: pedido,
      ...(s.scopes ? { scope: s.scopes.join(' ') } : {})
    }),
    signal: señal()
  })
  const d = (await r.json().catch(() => null)) as Record<string, unknown> | null
  if (!r.ok || typeof d?.client_id !== 'string' || !d.client_id) throw new Error('alta-rechazada')
  const clientSecret = typeof d.client_secret === 'string' && d.client_secret ? d.client_secret : undefined
  const dado = METODOS.find((m) => m === d.token_endpoint_auth_method)
  const authMethod = !clientSecret ? 'none' : (dado ?? (pedido === 'none' ? metodo(s.authMethods, true) : pedido))
  return { clientId: d.client_id, ...(clientSecret ? { clientSecret } : {}), authMethod }
}

export function clientePropio(s: ServidorDeSesion, clientId: string, clientSecret?: string): ClienteOAuth {
  return { clientId, ...(clientSecret ? { clientSecret } : {}), authMethod: metodo(s.authMethods, !!clientSecret) }
}

/** La página donde la persona inicia sesión, con el código secreto (PKCE) y el `state` que identifican esta petición. */
export function paginaDeSesion(s: ServidorDeSesion, c: ClienteOAuth, redirect: string): { url: string; state: string; verifier: string } {
  const verifier = randomBytes(48).toString('base64url')
  const state = randomBytes(32).toString('base64url')
  const u = new URL(s.authorizationEndpoint)
  const p = u.searchParams
  p.set('response_type', 'code')
  p.set('client_id', c.clientId)
  p.set('redirect_uri', redirect)
  p.set('state', state)
  p.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'))
  p.set('code_challenge_method', 'S256')
  if (s.resource) p.set('resource', s.resource)
  if (s.scopes) p.set('scope', s.scopes.join(' '))
  if (s.scopes?.includes('offline_access')) p.set('prompt', 'consent')
  // Google solo da un permiso que se renueva si se le pide así.
  if (/(^|\.)google\.com$/.test(u.hostname)) {
    p.set('access_type', 'offline')
    p.set('prompt', 'consent')
  }
  return { url: u.href, state, verifier }
}

async function pedirPermiso(tokenEndpoint: string, c: ClienteOAuth, campos: Record<string, string>, f: FetchLike): Promise<Permiso> {
  const body = new URLSearchParams(campos)
  const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }
  if (c.authMethod === 'client_secret_basic' && c.clientSecret) {
    headers.authorization = `Basic ${Buffer.from(`${encodeURIComponent(c.clientId)}:${encodeURIComponent(c.clientSecret)}`).toString('base64')}`
  } else {
    body.set('client_id', c.clientId)
    if (c.authMethod === 'client_secret_post' && c.clientSecret) body.set('client_secret', c.clientSecret)
  }
  const r = await f(tokenEndpoint, { method: 'POST', headers, body: body.toString(), signal: señal() })
  const d = (await r.json().catch(() => null)) as Record<string, unknown> | null
  if (!r.ok || typeof d?.access_token !== 'string' || !d.access_token) {
    const codigo = typeof d?.error === 'string' ? d.error : `HTTP ${r.status}`
    if (/^(invalid_grant|invalid_client|unauthorized_client)$/.test(codigo)) throw new PermisoCaducado(codigo)
    throw new Error(codigo)
  }
  const dura = Number(d.expires_in)
  return {
    access: d.access_token,
    ...(typeof d.refresh_token === 'string' && d.refresh_token ? { refresh: d.refresh_token } : {}),
    ...(Number.isFinite(dura) && dura > 0 ? { expiresAt: Date.now() + dura * 1000 } : {})
  }
}

export function canjear(s: ServidorDeSesion, c: ClienteOAuth, code: string, verifier: string, redirect: string, f: FetchLike): Promise<Permiso> {
  return pedirPermiso(s.tokenEndpoint, c, { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect, ...(s.resource ? { resource: s.resource } : {}) }, f)
}

export async function renovar(tokenEndpoint: string, resource: string | undefined, c: ClienteOAuth, refresh: string, f: FetchLike): Promise<Permiso> {
  const p = await pedirPermiso(tokenEndpoint, c, { grant_type: 'refresh_token', refresh_token: refresh, ...(resource ? { resource } : {}) }, f)
  // Algunos servicios no mandan otro para renovar: sigue valiendo el de antes.
  return { ...p, refresh: p.refresh ?? refresh }
}

/** Le dice al servicio que olvide el permiso (si tiene cómo). Nunca falla. */
export async function revocar(endpoint: string | undefined, c: ClienteOAuth, token: string, f: FetchLike): Promise<void> {
  if (!endpoint) return
  const body = new URLSearchParams({ token, client_id: c.clientId, ...(c.clientSecret ? { client_secret: c.clientSecret } : {}) })
  await f(endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString(), signal: señal() }).catch(() => undefined)
}
