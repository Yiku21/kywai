import { afterEach, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { DeviceBridge } from './deviceBridge'
import { createOmniRouteRelay, wantsStream } from './omnirouteRelay'

let server: Server | null = null
afterEach(() => {
  server?.close()
  server = null
})

/** Un equipo de mentira que presta OmniRoute: contesta lo que le llegue por el puente. */
async function lend(bridge: DeviceBridge, answer: (job: { path: string; body?: string }) => string): Promise<void> {
  const { job } = bridge.poll('pc', 'Mi PC', [{ engine: 'omniroute', running: true, models: [{ id: 'auto/smart', label: 'auto/smart' }] }], 2000)
  const j = await job
  if (!j || 'kind' in j) return
  bridge.reply('pc', j.id, { status: 200, chunk: answer(j) })
  bridge.reply('pc', j.id, { done: true })
}

async function start(bridge: DeviceBridge): Promise<string> {
  server = createOmniRouteRelay(bridge)
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r))
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
}

describe('relevo de OmniRoute en kywai cloud', () => {
  it('sabe si se pide la respuesta a trozos', () => {
    expect(wantsStream('{"stream":true}')).toBe(true)
    expect(wantsStream('{"stream":false}')).toBe(false)
    expect(wantsStream('no es json')).toBe(false)
  })

  it('pasa la lista de modelos y la conversación por el puente', async () => {
    const bridge = new DeviceBridge()
    const base = await start(bridge)
    // El equipo tiene que haber consultado antes (si no, no hay a quién pedírselo).
    bridge.poll('pc', 'Mi PC', [{ engine: 'omniroute', running: true, models: [] }], 1).cancel()
    const models = fetch(`${base}/v1/models`)
    await lend(bridge, () => '{"data":[{"id":"auto/smart"}]}')
    const r = await models
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ data: [{ id: 'auto/smart' }] })

    const chat = fetch(`${base}/v1/chat/completions`, { method: 'POST', body: '{"model":"auto/smart","stream":true,"messages":[]}' })
    let seen = ''
    await lend(bridge, (j) => {
      seen = `${j.path} ${j.body}`
      return 'data: {"choices":[]}\n\ndata: [DONE]\n\n'
    })
    const c = await chat
    expect(seen).toContain('/v1/chat/completions')
    expect(c.headers.get('content-type')).toBe('text/event-stream')
    expect(await c.text()).toContain('[DONE]')
  })

  it('no deja pasar nada más, y sin tu equipo dice que no llega', async () => {
    const bridge = new DeviceBridge()
    const base = await start(bridge)
    expect((await fetch(`${base}/api/keys`)).status).toBe(404)
    expect((await fetch(`${base}/v1/models`, { method: 'DELETE' })).status).toBe(404)
    expect((await fetch(`${base}/v1/models`)).status).toBe(503)
  })
})
