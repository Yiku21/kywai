// kywai cloud, lado del espacio: deja pasar, hasta el panel real de OmniRoute del propio espacio, lo que le llega por el
// túnel de la app de escritorio. Solo escucha dentro del contenedor (127.0.0.1:20128); aquí
// kywai le pone la «llave de la terminal» (x-omniroute-cli-token) para que entre sin pedir contraseña. Esa llave nunca
// sale del espacio ni se ve en el navegador: quien llama solo trae su llave de dispositivo (Authorization: Bearer).
import { request as httpRequest, type IncomingMessage, type OutgoingHttpHeaders, type ServerResponse } from 'node:http'
import { injectHelper, wantsHtml } from './omniRouteOAuthHelper'

/** Todo lo que cuelga de aquí va al panel de OmniRoute: /api/omniroute-panel/home → 127.0.0.1:20128/home. */
export const PANEL_PREFIX = '/api/omniroute-panel/'

/**
 * La dirección propia del panel en el navegador (panel-<uid>.<dominio>): Mi cuenta da un pase, el portal pone una cookie
 * solo para esa dirección y Caddy llega aquí con la llave del espacio. Todo lo que pide esa dirección va al panel.
 */
export const PANEL_HOST_RE = /^panel-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.[a-z0-9.-]+$/i

export function isPanelHost(host: string | undefined): boolean {
  return PANEL_HOST_RE.test(String(host ?? '').replace(/:\d+$/, ''))
}

/** En esa dirección, lo que cambia algo (POST, PUT…) solo vale si viene de la propia página del panel. */
export function panelHostWriteAllowed(method: string | undefined, host: string | undefined, origin: string | undefined): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes((method ?? 'GET').toUpperCase())) return true
  return !!host && origin === `https://${host}`
}

const CLI_TOKEN_HEADER = 'x-omniroute-cli-token'
/** Lo único de la petición que se reenvía al panel (nada de cookies ni de la llave de dispositivo). */
const FORWARD = [
  'accept',
  'accept-encoding',
  'accept-language',
  'cache-control',
  'content-length',
  'content-type',
  'if-modified-since',
  'if-none-match',
  'range',
  'user-agent',
  'x-requested-with'
]
/** Lo que no se devuelve: las cookies del panel (se quedarían pegadas al 127.0.0.1 de quien mira) y lo propio de cada salto. */
const DROP_RESPONSE = new Set(['set-cookie', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade'])

/** «/api/omniroute-panel/home?x=1» → «/home?x=1»; null si no es del panel. */
export function panelUpstreamPath(url: string): string | null {
  if (!url.startsWith(PANEL_PREFIX)) return null
  const rest = url.slice(PANEL_PREFIX.length - 1)
  return rest.startsWith('/') && !/[\r\n]/.test(rest) ? rest : null
}

/** Las cabeceras de la petición al panel: lo permitido de la original más la llave de la terminal. */
export function panelRequestHeaders(incoming: IncomingMessage['headers'], upstream: { host: string; port: number }, cliToken: string): OutgoingHttpHeaders {
  const headers: OutgoingHttpHeaders = {}
  for (const name of FORWARD) if (incoming[name] !== undefined) headers[name] = incoming[name]
  const origin = `http://${upstream.host}:${upstream.port}`
  headers.host = `${upstream.host}:${upstream.port}`
  // El panel comprueba que la petición sea de su propia página: se la hacemos pasar por tal.
  if (incoming.origin) headers.origin = origin
  if (typeof incoming.referer === 'string') headers.referer = incoming.referer.replace(/^https?:\/\/[^/]+/i, origin)
  headers[CLI_TOKEN_HEADER] = cliToken
  return headers
}

/** Las cabeceras de la respuesta del panel: sin cookies, y las redirecciones a su dirección vuelven a ser relativas. */
export function panelResponseHeaders(raw: IncomingMessage['headers'], upstream: { host: string; port: number }): OutgoingHttpHeaders {
  const headers: OutgoingHttpHeaders = {}
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined || DROP_RESPONSE.has(name)) continue
    headers[name] = value
  }
  const location = headers.location
  if (typeof location === 'string') headers.location = location.replace(new RegExp(`^https?://(?:127\\.0\\.0\\.1|localhost|\\[::1\\]):${upstream.port}(?=/|$)`, 'i'), '') || '/'
  headers['x-content-type-options'] = 'nosniff'
  // Ninguna otra página puede meter el panel en un marco (clics engañosos).
  headers['x-frame-options'] = 'SAMEORIGIN'
  return headers
}

/** Reenvía una petición al panel de OmniRoute del espacio y le devuelve la respuesta tal cual (también las que van por trozos). */
export function proxyToPanel(req: IncomingMessage, res: ServerResponse, upstreamPath: string, cliToken: string, upstream = { host: '127.0.0.1', port: 20128 }): void {
  // Las páginas llevan el guion de kywai que conecta las cuentas sin copiar direcciones (omniRouteOAuthHelper.ts): se
  // piden sin comprimir para poder meterlo.
  const page = wantsHtml(req)
  const headers = panelRequestHeaders(req.headers, upstream, cliToken)
  if (page) delete headers['accept-encoding']
  const out = httpRequest(
    { host: upstream.host, port: upstream.port, method: req.method, path: upstreamPath, headers },
    (back) => {
      const outHeaders = panelResponseHeaders(back.headers, upstream)
      const inject = page && /^text\/html/i.test(String(back.headers['content-type'] ?? '')) && !back.headers['content-encoding']
      if (inject) {
        delete outHeaders['content-length']
        delete outHeaders.etag
      }
      res.writeHead(back.statusCode ?? 502, outHeaders)
      if (inject) back.pipe(injectHelper()).pipe(res)
      else back.pipe(res)
      back.on('error', () => res.destroy())
    }
  )
  out.on('error', () => {
    if (res.headersSent) res.destroy()
    else {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
      res.end('OmniRoute no contesta en tu espacio')
    }
  })
  res.on('close', () => out.destroy())
  req.pipe(out)
}
