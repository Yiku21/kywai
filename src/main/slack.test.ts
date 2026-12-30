import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage, CoworkEvent } from '@shared/types'
import { SLACK_CREATE_URL, SLACK_MANIFEST, SlackBridge, fromSlack, isReplyForSlack, toSlack, type SlackEvent, type SocketLike } from './slack'

const BOT = '\u0078oxb-1111111111-2222222222-AAAAAAAAAAAAAAAAAAAAAAAA'
const APP = '\u0078app-1-A0000000000-3333333333333-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'slack-'))
  let tokens: { bot: string; app: string } | null = null
  const calls: Array<{ method: string; body: unknown; auth?: string }> = []
  const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = String(url).replace('https://slack.com/api/', '')
    const auth = (init?.headers as Record<string, string> | undefined)?.authorization
    calls.push({ method, body: typeof init?.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init?.body, auth })
    if (method === 'auth.test') return new Response(JSON.stringify({ ok: true, user_id: 'UBOT', team: 'Mi equipo' }))
    if (method === 'apps.connections.open') return new Response(JSON.stringify({ ok: true, url: 'wss://slack.test/link' }))
    if (method === 'conversations.info') return new Response(JSON.stringify({ ok: true, channel: { name: 'general' } }))
    if (method === 'files.getUploadURLExternal') return new Response(JSON.stringify({ ok: true, upload_url: 'https://files.slack.test/up', file_id: 'F1' }))
    if (String(url).startsWith('https://files.slack.test')) return new Response('OK')
    return new Response(JSON.stringify({ ok: true }))
  })
  const sockets: Array<SocketLike & { sent: string[] }> = []
  const openSocket = (): SocketLike => {
    const s = { onmessage: null, onclose: null, onerror: null, sent: [] as string[], send(d: string) { this.sent.push(d) }, close: vi.fn() }
    sockets.push(s)
    return s
  }
  const listeners: Array<(e: CoworkEvent) => void> = []
  const answered: Array<{ id: string; action: string }> = []
  const chats: Array<{ projectId: string; title: string }> = []
  const send = vi.fn(async () => ({ runId: 'run-1' }))
  const art = join(dir, 'informe.md')
  writeFileSync(art, '# hola')
  const bridge = new SlackBridge({
    fetch: fetchFn as unknown as typeof fetch,
    openSocket,
    getTokens: () => tokens,
    setTokens: (v) => (tokens = v),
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
    answerInbox: async (id, action) => {
      answered.push({ id, action })
      return 'Permitido una vez'
    },
    newChat: (projectId, title) => {
      chats.push({ projectId, title })
      return `c${chats.length}`
    }
  })
  const posts = () => calls.filter((c) => c.method === 'chat.postMessage').map((c) => c.body as { channel: string; thread_ts: string; text: string })
  const dm = (text: string, user = 'UYIL'): SlackEvent => ({ type: 'message', channel: 'D1', channel_type: 'im', user, text, ts: '100.1' })
  const mention = (text: string, user = 'UYIL', channel = 'C1'): SlackEvent => ({ type: 'app_mention', channel, user, text: `<@UBOT> ${text}`, ts: '200.1' })
  return { bridge, send, calls, posts, dm, mention, listeners, sockets, answered, chats }
}

describe('slack', () => {
  it('pasa el texto de Slack a texto normal y el Markdown a mrkdwn', () => {
    expect(fromSlack('<@UBOT> mira <https://a.com|esto> &amp; <https://b.com>')).toBe('mira esto (https://a.com) & https://b.com')
    expect(toSlack('## Hecho\n**listo** en [la web](https://a.com) <b>')).toBe('*Hecho*\n*listo* en <https://a.com|la web> &lt;b&gt;')
  })

  it('el manifiesto usa Socket Mode y solo los permisos necesarios', () => {
    expect(SLACK_MANIFEST.settings.socket_mode_enabled).toBe(true)
    expect(SLACK_MANIFEST.settings.event_subscriptions.bot_events).toEqual(['app_mention', 'message.im'])
    expect(SLACK_MANIFEST.oauth_config.scopes.bot).not.toContain('channels:history')
    expect(SLACK_CREATE_URL).toMatch(/^https:\/\/api\.slack\.com\/apps\?new_app=1&manifest_json=/)
  })

  it('solo reenvía las respuestas terminadas de sus peticiones', () => {
    const runs = new Map([['r', {}]])
    const base = { id: 'm', projectId: 'p', author: { type: 'agent', agentId: 'claude' }, text: 'Hecho', createdAt: 1, runId: 'r' } as ChatMessage
    expect(isReplyForSlack(base, runs)).toBe(true)
    expect(isReplyForSlack({ ...base, streaming: true }, runs)).toBe(false)
    expect(isReplyForSlack({ ...base, runId: 'otra' }, runs)).toBe(false)
  })

  it('rechaza tokens que no son de Slack', async () => {
    const { bridge } = setup()
    await expect(bridge.setTokens({ bot: 'hola', app: APP })).rejects.toThrow(/xoxb-/)
    await expect(bridge.setTokens({ bot: BOT, app: 'xoxb-123' })).rejects.toThrow(/xapp-/)
  })

  it('conecta, se enlaza con el código y responde en el hilo con los archivos', async () => {
    const { bridge, send, calls, posts, dm, listeners, sockets } = setup()
    const st = await bridge.setTokens({ bot: BOT, app: APP })
    expect(st.configured && st.team === 'Mi equipo' && /^\d{6}$/.test(st.pairCode ?? '')).toBe(true)
    await vi.waitFor(() => expect(sockets).toHaveLength(1))
    // Cada sobre de Slack se confirma.
    await bridge.onFrame(JSON.stringify({ type: 'events_api', envelope_id: 'E1', payload: { event: dm('hola') } }))
    expect(sockets[0].sent).toContain(JSON.stringify({ envelope_id: 'E1' }))
    expect(posts().at(-1)?.text).toMatch(/privado/)
    await bridge.onMessage(dm(st.pairCode as string))
    expect(bridge.status()).toMatchObject({ paired: true, channelName: 'mensaje directo' })
    await bridge.onMessage(dm('haz el informe'))
    expect(send).toHaveBeenCalledWith({ projectId: 'p1', text: 'haz el informe', filePaths: [], conversationId: 'c1' })
    expect(calls.some((c) => c.method === 'reactions.add')).toBe(true)
    const reply = { id: 'm1', projectId: 'p1', runId: 'run-1', author: { type: 'agent', agentId: 'claude' }, text: '**Listo**', createdAt: 1, artifactIds: ['a1'] } as ChatMessage
    listeners.forEach((fn) => fn({ kind: 'message.upsert', message: reply } as CoworkEvent))
    await vi.waitFor(() => expect(calls.some((c) => c.method === 'files.completeUploadExternal')).toBe(true))
    expect(posts().at(-1)).toMatchObject({ channel: 'D1', thread_ts: '100.1', text: '*Listo*' })
    const done = calls.find((c) => c.method === 'files.completeUploadExternal')?.body as { channel_id: string; thread_ts: string }
    expect(done).toMatchObject({ channel_id: 'D1', thread_ts: '100.1' })
    bridge.stop()
  })

  it('en un canal solo cuenta la mención y, si no se abre, solo quien enlazó', async () => {
    const { bridge, send, posts, mention } = setup()
    const st = await bridge.setTokens({ bot: BOT, app: APP })
    await bridge.onMessage(mention(st.pairCode as string))
    expect(bridge.status().channelName).toBe('#general')
    await bridge.onMessage({ type: 'message', channel: 'C1', user: 'UYIL', text: 'sin mención', ts: '1.1' })
    expect(send).not.toHaveBeenCalled()
    await bridge.onMessage(mention('arregla la web', 'UOTRO'))
    expect(send).not.toHaveBeenCalled()
    expect(posts().at(-1)?.text).toMatch(/Solo quien conectó/)
    bridge.setAllowAll(true)
    await bridge.onMessage(mention('arregla la web', 'UOTRO'))
    expect(send).toHaveBeenCalledTimes(1)
    // Otro canal no entra, y los mensajes de bots se ignoran.
    await bridge.onMessage(mention('hola', 'UYIL', 'C2'))
    await bridge.onMessage({ ...mention('hola'), bot_id: 'B1' })
    expect(send).toHaveBeenCalledTimes(1)
    bridge.stop()
  })

  it('cambia de proyecto desde Slack', async () => {
    const { bridge, posts, dm } = setup()
    const st = await bridge.setTokens({ bot: BOT, app: APP })
    await bridge.onMessage(dm(st.pairCode as string))
    await bridge.onMessage(dm('proyectos'))
    expect(posts().at(-1)?.text).toMatch(/1\. Web ✓\n2\. Tienda/)
    await bridge.onMessage(dm('proyecto 2'))
    expect(bridge.status().projectId).toBe('p2')
    bridge.stop()
  })

  it('cada hilo es su propio chat y los permisos se contestan en el hilo', async () => {
    const { bridge, send, posts, dm, listeners, answered, chats } = setup()
    const st = await bridge.setTokens({ bot: BOT, app: APP })
    await bridge.onMessage(dm(st.pairCode as string))
    await bridge.onMessage({ ...dm('primer encargo'), ts: '300.1' })
    await bridge.onMessage({ ...dm('sigue con esto'), ts: '300.2', thread_ts: '300.1' })
    await bridge.onMessage({ ...dm('otro encargo'), ts: '400.1' })
    expect(chats.map((c) => c.title)).toEqual(['Slack: primer encargo', 'Slack: otro encargo'])
    expect(send.mock.calls.map((c) => (c as unknown as [{ conversationId?: string }])[0].conversationId)).toEqual(['c1', 'c1', 'c2'])
    // Un permiso de su petición sale en el hilo con número y se contesta con «sí N».
    const item = { id: 'i1', kind: 'permission', title: 'Claude pide permiso para ejecutar un comando', detail: 'npm install', runId: 'run-1', actions: [{ id: 'perm-deny', label: 'Denegar' }, { id: 'perm-once', label: 'Permitir una vez' }], createdAt: 1 }
    listeners.forEach((fn) => fn({ kind: 'inbox.updated', items: [item] } as unknown as CoworkEvent))
    await vi.waitFor(() => expect(posts().at(-1)?.text).toMatch(/npm install[\s\S]*sí 1/))
    const thread = posts().at(-1)!.thread_ts
    await bridge.onMessage({ ...dm('sí 1'), ts: '500.1', thread_ts: thread })
    expect(answered).toEqual([{ id: 'i1', action: 'perm-once' }])
    expect(send).toHaveBeenCalledTimes(3)
    bridge.stop()
  })
})
