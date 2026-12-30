import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage, CoworkEvent } from '@shared/types'
import { BOT_MARK, TeamsBridge, fromTeams, toTeams, type Tokens } from './teams'

const CLIENT = '11111111-2222-3333-4444-555555555555'

function setup(opts: { client?: string | null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'teams-'))
  let tokens: Tokens | null = null
  let clock = Date.parse('2026-11-22T10:00:00Z')
  const inbox: Array<Record<string, unknown>> = []
  const calls: Array<{ url: string; method: string; body: unknown }> = []
  let tokenReplies: Array<Record<string, unknown>> = [{ error: 'authorization_pending' }, { access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }]
  let posted = 0
  const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? (init.body.startsWith('{') ? JSON.parse(init.body) : Object.fromEntries(new URLSearchParams(init.body))) : init?.body
    calls.push({ url, method, body })
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
    if (url.endsWith('/devicecode')) return json({ device_code: 'DEV', user_code: 'ABCD-EFGH', verification_uri: 'https://microsoft.com/devicelogin', expires_in: 900, interval: 5 })
    if (url.endsWith('/token')) {
      if ((body as Record<string, string>).grant_type === 'refresh_token') return json({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600 })
      return json(tokenReplies.shift() ?? { error: 'expired_token' }, 400)
    }
    if (url.endsWith('/me')) return json({ id: 'UYIL', displayName: 'Noa' })
    if (url.includes('/me/chats')) return json({ value: [{ id: '19:grupo@thread.v2', topic: 'Tienda', chatType: 'group', members: [] }] })
    if (url.includes('/messages') && method === 'GET') return json({ value: [...inbox] })
    if (url.includes('/messages') && method === 'POST') return json({ id: `mine-${++posted}` })
    if (url.includes('/me/drive/root:')) return json({ webUrl: 'https://onedrive.test/informe.md', name: 'informe.md', eTag: '"{6B9D0E3A-0000-4000-8000-000000000001},1"' })
    return json({})
  })
  const listeners: Array<(e: CoworkEvent) => void> = []
  const send = vi.fn(async () => ({ runId: 'run-1' }))
  const art = join(dir, 'informe.md')
  writeFileSync(art, '# hola')
  const bridge = new TeamsBridge({
    fetch: fetchFn as unknown as typeof fetch,
    clientId: () => (opts.client === undefined ? CLIENT : opts.client),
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
    now: () => clock
  })
  const msg = (id: string, text: string, from = 'UYIL', at = '2026-11-22T10:05:00Z') => ({ id, createdDateTime: at, messageType: 'message', from: { user: { id: from } }, body: { contentType: 'html', content: `<p>${text}</p>` } })
  const posts = () => calls.filter((c) => c.url.includes('/messages') && c.method === 'POST').map((c) => (c.body as { body: { content: string }; attachments?: unknown[] }))
  return { bridge, send, calls, inbox, msg, posts, listeners, tick: (ms: number) => (clock += ms), setTokenReplies: (r: Array<Record<string, unknown>>) => (tokenReplies = r), getTokens: () => tokens }
}

async function signedIn() {
  const t = setup()
  await t.bridge.signIn()
  expect(await t.bridge.pollLogin()).toBe('pending')
  expect(await t.bridge.pollLogin()).toBe('done')
  return t
}

describe('teams', () => {
  it('pasa el HTML de Teams a texto y el Markdown a HTML', () => {
    expect(fromTeams('<p><at id="0">kywai</at> mira&nbsp;esto &amp; <b>eso</b></p><p>y más</p>')).toBe('mira esto & eso\ny más')
    expect(toTeams('## Hecho\n**listo** en [la web](https://a.com) <b>')).toBe('<b>Hecho</b><br><b>listo</b> en <a href="https://a.com">la web</a> &lt;b&gt;')
  })

  it('sin app de Entra no deja entrar, y valida el id que se pega', async () => {
    const { bridge } = setup({ client: null })
    expect(bridge.status().available).toBe(false)
    await expect(bridge.signIn()).rejects.toThrow(/no está disponible/)
    expect(() => bridge.setClientId('hola')).toThrow(/00000000/)
    expect(bridge.setClientId(CLIENT)).toMatchObject({ available: true, ownApp: true })
  })

  it('entra con un código y guarda la cuenta', async () => {
    const t = setup()
    const st = await t.bridge.signIn()
    expect(st).toMatchObject({ loginCode: 'ABCD-EFGH', loginUrl: 'https://microsoft.com/devicelogin' })
    await t.bridge.pollLogin()
    await t.bridge.pollLogin()
    expect(t.bridge.status()).toMatchObject({ signedIn: true, account: 'Noa' })
    expect(t.calls.find((c) => c.url.endsWith('/devicecode'))?.body).toMatchObject({ client_id: CLIENT, scope: expect.stringContaining('Chat.ReadWrite') })
  })

  it('pone primero tu chat contigo mismo', async () => {
    const t = await signedIn()
    const chats = await t.bridge.chats()
    expect(chats[0]).toEqual({ id: '48:notes', name: 'Tú (chat contigo mismo)' })
    expect(chats[1]).toEqual({ id: '19:grupo@thread.v2', name: 'Tienda' })
  })

  it('lee solo lo nuevo y tuyo, lo manda al proyecto y contesta con los archivos', async () => {
    const t = await signedIn()
    await t.bridge.setChat('48:notes', 'Tú')
    t.bridge.stop()
    expect(t.posts()[0].body.content).toContain(BOT_MARK)
    t.inbox.push(t.msg('viejo', 'antiguo', 'UYIL', '2026-11-22T09:00:00Z'))
    t.inbox.push(t.msg('m1', 'haz el informe'))
    t.inbox.push(t.msg('m2', 'de otra persona', 'UOTRO', '2026-11-22T10:06:00Z'))
    t.inbox.push(t.msg('m3', `${BOT_MARK} mi propia respuesta`, 'UYIL', '2026-11-22T10:07:00Z'))
    await t.bridge.poll()
    expect(t.send).toHaveBeenCalledTimes(1)
    expect(t.send).toHaveBeenCalledWith({ projectId: 'p1', text: 'haz el informe', filePaths: [] })
    // Lo ya visto no se repite.
    await t.bridge.poll()
    expect(t.send).toHaveBeenCalledTimes(1)
    const reply = { id: 'r1', projectId: 'p1', runId: 'run-1', author: { type: 'agent', agentId: 'claude' }, text: '**Listo**', createdAt: 1, artifactIds: ['a1'] } as ChatMessage
    t.listeners.forEach((fn) => fn({ kind: 'message.upsert', message: reply } as CoworkEvent))
    await vi.waitFor(() => expect(t.posts()).toHaveLength(2))
    const last = t.posts()[1] as { body: { content: string }; attachments: Array<{ id: string; contentUrl: string }> }
    expect(last.body.content).toContain('<b>Listo</b>')
    expect(last.body.content).toContain('<attachment id="6B9D0E3A-0000-4000-8000-000000000001"></attachment>')
    expect(last.attachments[0]).toMatchObject({ contentType: 'reference', contentUrl: 'https://onedrive.test/informe.md' })
  })

  it('abierto a todo el chat, también lee a los demás; y renueva el token caducado', async () => {
    const t = await signedIn()
    await t.bridge.setChat('19:grupo@thread.v2', 'Tienda')
    t.bridge.stop()
    t.bridge.setAllowAll(true)
    t.inbox.push(t.msg('m2', 'de otra persona', 'UOTRO', '2026-11-22T10:06:00Z'))
    t.tick(2 * 3600 * 1000)
    await t.bridge.poll()
    expect(t.send).toHaveBeenCalledTimes(1)
    expect(t.getTokens()?.access).toBe('AT2')
  })
})
