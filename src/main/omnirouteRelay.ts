// kywai cloud: el Hermes del espacio puede usar el OmniRoute de tu equipo. Hermes habla con una dirección web
// (http://127.0.0.1:20129/v1; el 20128 es el OmniRoute del propio espacio), así que aquí escucha un relevo en esa
// dirección, solo dentro del espacio, que pasa cada petición por el puente (deviceBridge.ts) a la app de escritorio
// que presta sus modelos.
// Solo deja pasar lo de BRIDGE_ROUTES.omniroute: la lista de modelos y conversar.
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { Readable } from 'node:stream'
import { deviceBridge, type DeviceBridge } from './deviceBridge'
import { OMNIROUTE_RELAY_PORT } from './omniroute'

const MAX_BODY = 4 * 1024 * 1024

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const parts: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      parts.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')))
    req.on('error', reject)
  })
}

/** ¿Pide la respuesta a trozos? (entonces llega como «text/event-stream», que es lo que espera el cliente de OpenAI). */
export function wantsStream(body: string): boolean {
  try {
    return (JSON.parse(body) as { stream?: unknown }).stream === true
  } catch {
    return false
  }
}

function json(res: import('node:http').ServerResponse, status: number, message: string): void {
  if (res.headersSent) return void res.destroy()
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ error: { message, type: 'kywai_bridge' } }))
}

/** El relevo (sin encender: `listen` lo hace). */
export function createOmniRouteRelay(bridge: DeviceBridge = deviceBridge): Server {
  return createServer((req, res) => {
    void (async () => {
      const method = req.method === 'POST' ? 'POST' : req.method === 'GET' ? 'GET' : null
      const path = (req.url ?? '').split('?')[0]
      if (!method || !((method === 'GET' && path === '/v1/models') || (method === 'POST' && path === '/v1/chat/completions'))) return json(res, 404, 'Not found')
      let body: string | undefined
      if (method === 'POST') {
        try {
          body = await readBody(req)
        } catch {
          return json(res, 413, 'Request too large')
        }
      }
      const ctl = new AbortController()
      res.on('close', () => {
        if (!res.writableFinished) ctl.abort()
      })
      let answer: Response
      try {
        answer = await bridge.fetch('omniroute', path, { method, ...(body !== undefined ? { body } : {}), signal: ctl.signal })
      } catch (e) {
        // Sin equipo conectado: como «conexión rechazada», así Hermes dice que su proveedor no responde.
        return json(res, 503, (e as Error).message || 'Your computer is not connected')
      }
      const stream = body !== undefined && wantsStream(body) && answer.ok
      res.writeHead(answer.status, { 'content-type': stream ? 'text/event-stream' : 'application/json', 'cache-control': 'no-cache' })
      if (!answer.body) return void res.end()
      Readable.fromWeb(answer.body as import('node:stream/web').ReadableStream).on('error', () => res.destroy()).pipe(res)
    })().catch(() => json(res, 502, 'Bridge error'))
  })
}

let relay: Server | null = null

/** Lo enciende en 127.0.0.1 (solo dentro del espacio). Si el puerto está ocupado, se deja como está. */
export function startOmniRouteRelay(): void {
  if (relay) return
  relay = createOmniRouteRelay()
  relay.on('error', (e) => {
    console.warn('[omniroute] no se pudo abrir el relevo', (e as Error).message)
    relay = null
  })
  relay.listen(OMNIROUTE_RELAY_PORT, '127.0.0.1')
}

export function stopOmniRouteRelay(): void {
  relay?.close()
  relay = null
}
