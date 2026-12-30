// Cliente pequeño de un servidor MCP remoto (HTTP con respuesta JSON o por eventos): saluda, lee sus herramientas y las
// usa. El permiso lo da quien lo crea (appsDirectas.ts), que también lo renueva si el servicio dice que caducó.
import type { HerramientaMcp } from '@shared/appsDirectas'
import { PermisoCaducado, type FetchLike } from './mcpOAuth'

const VERSION = '2025-06-18'
const MAX_RESPUESTA = 8 * 1024 * 1024
const ESPERA_LISTA = 30_000
const ESPERA_USO = 180_000

interface Rpc {
  id?: unknown
  result?: Record<string, unknown>
  error?: { message?: string }
}

/** Lee la respuesta con ese número: del JSON o del flujo de eventos (sin esperar a que el servidor lo cierre). */
async function leer(res: Response, id: number): Promise<Rpc | null> {
  const reader = res.body?.getReader()
  if (!reader) return null
  const eventos = (res.headers.get('content-type') ?? '').includes('text/event-stream')
  const dec = new TextDecoder()
  let buf = ''
  let total = 0
  const mira = (texto: string): Rpc | null => {
    try {
      const v = JSON.parse(texto) as Rpc | Rpc[]
      return (Array.isArray(v) ? v : [v]).find((m) => m?.id === id && (m.result !== undefined || m.error !== undefined)) ?? null
    } catch {
      return null
    }
  }
  const evento = (bloque: string): Rpc | null =>
    mira(bloque.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n'))
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (value) {
        total += value.byteLength
        if (total > MAX_RESPUESTA) throw new Error('respuesta-enorme')
        buf += dec.decode(value, { stream: true })
      }
      if (eventos) {
        buf = buf.replace(/\r\n/g, '\n')
        let fin: number
        while ((fin = buf.indexOf('\n\n')) >= 0) {
          const m = evento(buf.slice(0, fin))
          buf = buf.slice(fin + 2)
          if (m) return m
        }
      }
      if (done) return eventos ? evento(buf) : mira(buf)
    }
  } finally {
    void reader.cancel().catch(() => undefined)
  }
}

export class McpRemoto {
  private sesion: string | null = null
  private version = VERSION
  private saludo: Promise<void> | null = null
  private n = 1

  constructor(
    private readonly url: string,
    /** El permiso de ahora; con `otra`, uno renovado porque el servicio rechazó el anterior. */
    private readonly permiso: (otra: boolean) => Promise<string>,
    private readonly f: FetchLike
  ) {}

  private async enviar(cuerpo: object, permiso: string, espera: number, saludando: boolean): Promise<Response> {
    return this.f(this.url, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${permiso}`,
        ...(this.sesion && !saludando ? { 'mcp-session-id': this.sesion } : {}),
        ...(saludando ? {} : { 'mcp-protocol-version': this.version })
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(espera)
    })
  }

  /** Una petición; si el permiso caducó, lo renueva y repite una vez. */
  private async pedir(method: string, params: object, espera: number): Promise<{ res: Response; rpc: Rpc | null }> {
    const id = ++this.n
    const cuerpo = { jsonrpc: '2.0', id, method, params }
    const saludando = method === 'initialize'
    let res = await this.enviar(cuerpo, await this.permiso(false), espera, saludando)
    if (res.status === 401) {
      await res.body?.cancel().catch(() => undefined)
      res = await this.enviar(cuerpo, await this.permiso(true), espera, saludando)
      if (res.status === 401) {
        await res.body?.cancel().catch(() => undefined)
        throw new PermisoCaducado('401')
      }
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined)
      return { res, rpc: null }
    }
    return { res, rpc: await leer(res, id) }
  }

  private async saludar(): Promise<void> {
    this.sesion = null
    const { res, rpc } = await this.pedir('initialize', { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'kywai', version: '1.0' } }, ESPERA_LISTA)
    if (!rpc?.result) throw new Error(rpc?.error?.message ?? `HTTP ${res.status}`)
    this.sesion = res.headers.get('mcp-session-id')
    if (typeof rpc.result.protocolVersion === 'string') this.version = rpc.result.protocolVersion
    const r = await this.enviar({ jsonrpc: '2.0', method: 'notifications/initialized' }, await this.permiso(false), ESPERA_LISTA, false).catch(() => null)
    await r?.body?.cancel().catch(() => undefined)
  }

  private listo(): Promise<void> {
    return (this.saludo ??= this.saludar().catch((e: unknown) => {
      this.saludo = null
      throw e
    }))
  }

  private async llamar(method: string, params: object, espera: number): Promise<Record<string, unknown>> {
    await this.listo()
    let r = await this.pedir(method, params, espera)
    // La sesión se acabó (404): se saluda otra vez y se repite. El servidor no llegó a hacer nada.
    if (r.res.status === 404 && this.sesion) {
      this.saludo = null
      await this.listo()
      r = await this.pedir(method, params, espera)
    }
    if (!r.rpc) throw new Error(r.res.ok ? 'sin-respuesta' : `HTTP ${r.res.status}`)
    if (r.rpc.error) throw new Error(r.rpc.error.message ?? '?')
    return r.rpc.result ?? {}
  }

  async herramientas(): Promise<HerramientaMcp[]> {
    const out: HerramientaMcp[] = []
    let cursor: string | undefined
    for (let i = 0; i < 20; i++) {
      const r = await this.llamar('tools/list', cursor ? { cursor } : {}, ESPERA_LISTA)
      for (const t of Array.isArray(r.tools) ? (r.tools as HerramientaMcp[]) : []) if (typeof t?.name === 'string') out.push(t)
      cursor = typeof r.nextCursor === 'string' && r.nextCursor ? r.nextCursor : undefined
      if (!cursor) break
    }
    return out
  }

  usar(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.llamar('tools/call', { name, arguments: args }, ESPERA_USO)
  }
}
