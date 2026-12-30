// App de escritorio: recoge la vuelta de un inicio de sesión que se hizo para el OmniRoute de tu espacio (ver
// shared/omniRouteOAuth.ts). Escucha solo en este ordenador (127.0.0.1 y ::1), solo en el puerto y la ruta que pidió el
// proveedor y solo hasta que llega la vuelta con el mismo «state» o pasa el tiempo. Al llegar, enseña una página
// «Listo» en vez del error del navegador y devuelve la dirección para que el espacio termine de conectar la cuenta.
import { createServer, type Server } from 'node:http'
import { matchOAuthCallback, type OAuthCallbackTarget } from '@shared/omniRouteOAuth'

export class OAuthPortBusyError extends Error {}

export interface CatchOptions {
  target: OAuthCallbackTarget
  state: string
  timeoutMs: number
  signal?: AbortSignal
  /** La página que ve la persona al volver (ya traducida). */
  donePage: string
  /** Direcciones donde escuchar (las pruebas usan solo 127.0.0.1). */
  hosts?: string[]
}

/** Espera la vuelta del inicio de sesión. Falla con OAuthPortBusyError si otro programa usa ya ese puerto. */
export function catchOAuthCallback(opts: CatchOptions): Promise<string> {
  const hosts = opts.hosts ?? ['127.0.0.1', '::1']
  return new Promise<string>((resolve, reject) => {
    const servers: Server[] = []
    let settled = false
    const finish = (err: Error | null, url?: string): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onAbort)
      // Se deja terminar la respuesta en curso y luego se cierra todo.
      for (const s of servers) {
        s.close()
        setTimeout(() => s.closeAllConnections?.(), 1_000).unref?.()
      }
      if (err) reject(err)
      else resolve(url as string)
    }
    const onAbort = (): void => finish(Object.assign(new Error('Cancelada'), { name: 'AbortError' }))
    const timer = setTimeout(() => finish(new Error('timeout')), opts.timeoutMs)
    timer.unref?.()
    if (opts.signal?.aborted) return onAbort()
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    const handler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse): void => {
      const url = req.method === 'GET' ? matchOAuthCallback(opts.target, opts.state, req.url ?? '') : null
      if (!url || settled) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end('Not found')
        return
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' })
      res.end(opts.donePage)
      finish(null, url)
    }

    let pending = hosts.length
    let anyUp = false
    for (const host of hosts) {
      const s = createServer(handler)
      servers.push(s)
      s.once('error', (e: NodeJS.ErrnoException) => {
        // ::1 puede no existir (sin IPv6): basta con 127.0.0.1.
        if (host === '127.0.0.1' || host === hosts[0]) {
          finish(e.code === 'EADDRINUSE' ? new OAuthPortBusyError(String(opts.target.port)) : e)
          return
        }
        if (--pending === 0 && !anyUp) finish(e)
      })
      s.listen({ host, port: opts.target.port, exclusive: true }, () => {
        anyUp = true
        pending--
      })
    }
  })
}

/** La página «Listo» (sin nada de fuera: ni guiones externos, ni fuentes, ni imágenes). */
export function oauthDonePage(lang: string, title: string, text: string): string {
  const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>kywai</title><style>
html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#111110;color:#ecebe8;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:420px;padding:32px;text-align:center}.ok{width:56px;height:56px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;background:rgba(201,150,108,.16);color:#d4a27f;font-size:28px}
h1{font-size:20px;font-weight:600;margin:0 0 8px}p{margin:0;color:#a8a6a1}</style></head>
<body><main><div class="ok" aria-hidden="true">✓</div><h1>${esc(title)}</h1><p>${esc(text)}</p></main>
<script>setTimeout(function(){try{window.close()}catch(e){}},1500)</script></body></html>`
}
