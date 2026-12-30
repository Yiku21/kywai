import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BridgeClient, loopbackUrl, probeEngines } from './bridgeClient'
import type { BridgeReply } from './deviceBridge'

let server: Server | null = null
afterEach(() => {
  server?.close()
  server = null
})

/** Un «Ollama» de mentira en 127.0.0.1. */
async function fakeOllama(): Promise<{ url: string; seen: string[] }> {
  const seen: string[] = []
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      seen.push(`${req.method} ${req.url} ${body}`)
      if (req.url === '/api/tags') {
        res.end(JSON.stringify({ models: [{ name: 'qwen3:14b', size: 9e9, details: { parameter_size: '14B' } }] }))
        return
      }
      res.write('{"message":{"content":"Hola"}}\n')
      res.end('{"done":true}\n')
    })
  })
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()))
  return { url: `http://127.0.0.1:${(server!.address() as AddressInfo).port}`, seen }
}

/** Lo que el equipo manda al espacio, sin red. */
function fakeSpace(): { replies: BridgeReply[]; fetch: typeof fetch } {
  const replies: BridgeReply[] = []
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url)
    if (u.includes('/bridge/reply/')) {
      replies.push(JSON.parse(String(init?.body)) as BridgeReply)
      return new Response('{"ok":true}', { status: 200 })
    }
    return fetch(u, init)
  }) as typeof fetch
  return { replies, fetch: f }
}

describe('bridgeClient', () => {
  it('solo habla con este mismo equipo', () => {
    expect(loopbackUrl('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434')
    expect(loopbackUrl('http://localhost:1234/v1')).toBe('http://localhost:1234')
    expect(loopbackUrl('http://192.168.1.20:8000')).toBe('http://127.0.0.1:8000')
    expect(loopbackUrl('http://0.0.0.0:8000')).toBe('http://127.0.0.1:8000')
    expect(loopbackUrl('file:///etc/passwd')).toBeNull()
  })

  it('cuenta qué motores están encendidos y sus modelos', async () => {
    const o = await fakeOllama()
    const r = await probeEngines((e) => (e === 'ollama' ? o.url : 'http://127.0.0.1:1'))
    expect(r.find((e) => e.engine === 'ollama')).toEqual({ engine: 'ollama', running: true, models: [{ id: 'qwen3:14b', label: 'qwen3:14b', sizeBytes: 9e9, params: '14B' }] })
    expect(r.find((e) => e.engine === 'lmstudio')).toEqual({ engine: 'lmstudio', running: false, models: [] })
  })

  it('hace la petición al motor y devuelve código, trozos y fin', async () => {
    const o = await fakeOllama()
    const space = fakeSpace()
    const c = new BridgeClient({ server: () => null, enabled: () => true, engineUrl: () => o.url, fetch: space.fetch })
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'job123', engine: 'ollama', method: 'POST', path: '/api/chat', body: '{"model":"qwen3:14b"}' })
    expect(o.seen).toEqual(['POST /api/chat {"model":"qwen3:14b"}'])
    expect(space.replies[0]).toEqual({ status: 200 })
    expect(space.replies.filter((r) => r.chunk).map((r) => r.chunk).join('')).toBe('{"message":{"content":"Hola"}}\n{"done":true}\n')
    expect(space.replies.at(-1)).toEqual({ done: true })
  })

  it('se niega a lo que no sea una petición al modelo', async () => {
    const o = await fakeOllama()
    const space = fakeSpace()
    const c = new BridgeClient({ server: () => null, enabled: () => true, engineUrl: () => o.url, fetch: space.fetch })
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'job123', engine: 'ollama', method: 'POST', path: '/api/pull', body: '{"model":"otro:70b"}' })
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'job124', engine: 'ollama', method: 'POST', path: '/api/delete', body: '{}' })
    expect(o.seen).toEqual([])
    expect(space.replies).toEqual([{ error: 'Este equipo no hace esa petición' }, { error: 'Este equipo no hace esa petición' }])
  })

  it('motor apagado: lo dice en vez de quedarse callado', async () => {
    const space = fakeSpace()
    const c = new BridgeClient({ server: () => null, enabled: () => true, engineUrl: () => 'http://127.0.0.1:1', fetch: space.fetch })
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'job125', engine: 'ollama', method: 'GET', path: '/api/tags' })
    expect(space.replies).toEqual([{ error: 'Ollama no está encendido en este equipo' }])
  })
})

describe('bridgeClient: encender el préstamo con la consulta en marcha', () => {
  it('no espera a que acabe la consulta anterior', async () => {
    let on = false
    const bodies: { engines: unknown[] }[] = []
    const c = new BridgeClient({
      server: () => ({ origin: 'https://espacio.test', token: 't' }),
      enabled: () => on,
      computer: { enabled: () => true, run: async () => '' },
      engineUrl: () => 'http://127.0.0.1:1',
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        if (!String(url).includes('/bridge/poll')) return new Response('', { status: 500 })
        bodies.push(JSON.parse(String(init?.body)) as { engines: unknown[] })
        // Como el espacio: no contesta hasta que haya un trabajo.
        return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('cortada'))))
      }) as typeof fetch
    })
    c.start()
    await vi.waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0].engines).toEqual([])
    on = true
    c.refresh()
    await vi.waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1].engines.length).toBeGreaterThan(0)
    c.stop()
    c.refresh()
  })
})

describe('bridgeClient: el equipo que tienes delante', () => {
  it('manda cuánto lleva sin tocarse y, si el espacio es antiguo (400), repite sin ello', async () => {
    const bodies: Record<string, unknown>[] = []
    let stop: () => void = () => {}
    const f = (async (url: string | URL | Request, init?: RequestInit) => {
      if (!String(url).includes('/bridge/poll')) return new Response('{}', { status: 200 })
      const b = JSON.parse(String(init?.body)) as Record<string, unknown>
      bodies.push(b)
      if ('idleSec' in b) return new Response('{"error":"campo"}', { status: 400 })
      stop()
      return new Response('{"job":null}', { status: 200 })
    }) as typeof fetch
    const c = new BridgeClient({
      server: () => ({ origin: 'https://espacio', token: 't' }),
      enabled: () => true,
      engineUrl: () => 'http://127.0.0.1:1',
      idleSeconds: () => 3.4,
      fetch: f,
      sleep: async () => {}
    })
    await new Promise<void>((resolve) => {
      stop = () => {
        c.stop()
        resolve()
      }
      c.start()
    })
    expect(bodies[0]).toMatchObject({ idleSec: 3 })
    expect(bodies[1]).not.toHaveProperty('idleSec')
  })

  it('«Tu ordenador» desde la nube: solo con «Ratón y teclado» encendido, y devuelve la captura en trozos', async () => {
    const space = fakeSpace()
    let on = false
    const ran: unknown[] = []
    const big = 'A'.repeat(2 * 1024 * 1024)
    const c = new BridgeClient({
      server: () => null,
      enabled: () => false,
      engineUrl: () => 'http://127.0.0.1:1',
      fetch: space.fetch,
      computer: { enabled: () => on, run: async (name, args, meta) => (ran.push({ name, args, meta }), { text: 'Ventanas', image: { data: big, mimeType: 'image/png' } }) }
    })
    const call = JSON.stringify({ name: 'ordenador_usar', args: { accion: 'get_desktop_state', args: {} }, agentName: 'Claude', runId: 'run-1' })
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'cmp123', kind: 'computer', call })
    expect(ran).toEqual([])
    expect(space.replies).toEqual([{ error: 'Este equipo no deja que kywai cloud use su ratón y teclado' }])
    on = true
    space.replies.length = 0
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'cmp124', kind: 'computer', call: JSON.stringify({ name: 'rm -rf', args: {} }) })
    expect(ran).toEqual([])
    space.replies.length = 0
    await c.handle({ origin: 'https://espacio', token: 'a.b' }, { id: 'cmp125', kind: 'computer', call })
    expect(ran).toEqual([{ name: 'ordenador_usar', args: { accion: 'get_desktop_state', args: {} }, meta: { agentName: 'Claude', runId: 'run-1' } }])
    expect(space.replies[0]).toEqual({ status: 200 })
    const chunks = space.replies.filter((r) => r.chunk)
    expect(chunks.length).toBeGreaterThan(2)
    expect(chunks.every((r) => (r.chunk ?? '').length <= 900 * 1024)).toBe(true)
    expect(JSON.parse(chunks.map((r) => r.chunk).join(''))).toEqual({ result: { text: 'Ventanas', image: { data: big, mimeType: 'image/png' } } })
    expect(space.replies.at(-1)).toMatchObject({ done: true })
  })
})
