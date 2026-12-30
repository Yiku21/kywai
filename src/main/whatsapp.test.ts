// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage, CoworkEvent } from '@shared/types'
import { clipForWhatsApp, isSelfChat, jidUser, MAX_TEXT, PREFIX, WhatsAppBridge, type WaHandlers, type WaTransport } from './whatsapp'

const ME = { id: '34600111222:7@s.whatsapp.net', lid: '99887766@lid', name: 'Yo' }
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'wa-'))
  let h: WaHandlers | null = null
  const sent: Array<{ jid: string; text?: string; file?: string }> = []
  let n = 0
  const transport: WaTransport = {
    start: async (_dir, handlers) => {
      h = handlers
    },
    sendText: async (jid, text) => {
      sent.push({ jid, text })
      return `k${++n}`
    },
    sendFile: async (jid, file) => {
      sent.push({ jid, file })
      return `k${++n}`
    },
    logout: vi.fn(async () => undefined),
    stop: vi.fn()
  }
  const listeners: Array<(e: CoworkEvent) => void> = []
  const send = vi.fn(async () => ({ runId: 'run-1' }))
  const art = join(dir, 'informe.md')
  writeFileSync(art, '# hola')
  const bridge = new WhatsAppBridge({
    transport: () => transport,
    dataDir: () => dir,
    projects: () => [
      { id: 'p1', name: 'Web' },
      { id: 'p2', name: 'Tienda' }
    ],
    send,
    artifactFile: (_p, id) => (id === 'a1' ? art : null),
    tap: (fn) => {
      listeners.push(fn)
      return () => undefined
    },
    qrImage: async (text) => `data:image/png;base64,${text}`,
    retryMs: () => 0
  })
  return { dir, bridge, transport, sent, send, emit: (e: CoworkEvent) => listeners.forEach((l) => l(e)), h: () => h! }
}

describe('WhatsApp', () => {
  it('reconoce tu chat contigo mismo por el número o por el id oculto, y nada más', () => {
    expect(jidUser('34600111222:7@s.whatsapp.net')).toBe('34600111222')
    expect(isSelfChat('34600111222@s.whatsapp.net', ME)).toBe(true)
    expect(isSelfChat('99887766@lid', ME)).toBe(true)
    expect(isSelfChat('34999999999@s.whatsapp.net', ME)).toBe(false)
    expect(isSelfChat('34600111222-123@g.us', ME)).toBe(false)
    expect(isSelfChat('34600111222@s.whatsapp.net', null)).toBe(false)
    expect(clipForWhatsApp('x'.repeat(MAX_TEXT + 50))).toHaveLength(MAX_TEXT)
  })

  it('vincula con QR, manda tus mensajes al proyecto y te contesta en tu chat', async () => {
    const { bridge, sent, send, emit, h } = setup()
    await bridge.enable()
    expect(bridge.status().state).toBe('connecting')
    h().onQr('QRDATA')
    await flush()
    expect(bridge.status()).toMatchObject({ enabled: true, state: 'qr', qr: 'data:image/png;base64,QRDATA' })
    h().onOpen(ME)
    expect(bridge.status()).toMatchObject({ state: 'open', phone: '+34600111222', projectId: 'p1' })
    expect(bridge.status().qr).toBeUndefined()

    // Lo de otras personas, los grupos y lo que no escribes tú no cuenta.
    h().onMessage({ id: 'x1', chat: '34999999999@s.whatsapp.net', fromMe: false, text: 'hola' })
    h().onMessage({ id: 'x2', chat: '34999999999@s.whatsapp.net', fromMe: true, text: 'te escribo yo' })
    h().onMessage({ id: 'x3', chat: '34600111222-1@g.us', fromMe: true, text: 'grupo' })
    await flush()
    expect(send).not.toHaveBeenCalled()

    h().onMessage({ id: 'm1', chat: '99887766@lid', fromMe: true, text: 'Haz un informe' })
    h().onMessage({ id: 'm1', chat: '99887766@lid', fromMe: true, text: 'Haz un informe' })
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({ projectId: 'p1', text: 'Haz un informe', filePaths: [] })

    const reply = { id: 'r1', projectId: 'p1', runId: 'run-1', author: { type: 'agent', agentId: 'hermes' }, text: 'Hecho', artifactIds: ['a1'], createdAt: 1 } as unknown as ChatMessage
    emit({ kind: 'message.upsert', message: reply } as CoworkEvent)
    emit({ kind: 'message.upsert', message: reply } as CoworkEvent)
    await flush()
    await flush()
    expect(sent).toEqual([
      { jid: '34600111222@s.whatsapp.net', text: `${PREFIX}Hecho` },
      { jid: '34600111222@s.whatsapp.net', file: expect.stringContaining('informe.md') }
    ])
    // Lo que manda kywai vuelve como tuyo: no se relee como petición.
    h().onMessage({ id: 'k1', chat: '34600111222@s.whatsapp.net', fromMe: true, text: `${PREFIX}Hecho` })
    h().onMessage({ id: 'otro', chat: '34600111222@s.whatsapp.net', fromMe: true, text: `${PREFIX}Hecho` })
    await flush()
    expect(send).toHaveBeenCalledTimes(1)

    h().onMessage({ id: 'm2', chat: '34600111222@s.whatsapp.net', fromMe: true, text: '/proyecto 2' })
    await flush()
    expect(bridge.status().projectId).toBe('p2')
    expect(sent.at(-1)?.text).toContain('Tienda')
  })

  it('si quitas el dispositivo en el móvil, se apaga y borra la sesión; si se corta, vuelve a conectar', async () => {
    const { dir, bridge, transport, h } = setup()
    await bridge.enable()
    h().onOpen(ME)
    const start = vi.spyOn(transport, 'start')
    h().onClose(false, 'Connection Closed')
    await new Promise((r) => setTimeout(r, 10))
    expect(start).toHaveBeenCalledTimes(1)
    mkdirSync(join(dir, 'whatsapp-sesion'), { recursive: true })
    h().onClose(true)
    expect(bridge.status()).toMatchObject({ enabled: false, state: 'off' })
    expect(bridge.status().error).toMatch(/desde el móvil/)
    expect(existsSync(join(dir, 'whatsapp-sesion'))).toBe(false)
  })

  it('desvincular cierra la sesión y la borra', async () => {
    const { dir, bridge, transport, h } = setup()
    await bridge.enable()
    h().onOpen(ME)
    const st = await bridge.disable()
    expect(transport.logout).toHaveBeenCalled()
    expect(st).toMatchObject({ enabled: false, state: 'off' })
    expect(st.phone).toBeUndefined()
    expect(existsSync(join(dir, 'whatsapp-sesion'))).toBe(false)
  })
})
