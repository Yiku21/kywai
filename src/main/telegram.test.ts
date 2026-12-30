import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMessage, CoworkEvent } from '@shared/types'
import { PAIR_CODE_TTL, PAIR_LOCK_MS, PAIR_MAX_FAILS, TelegramBridge, clipForTelegram, findProject, parseProjectTarget, isReplyForTelegram, outboxDelay, MAX_TEXT, OUTBOX_MAX_AGE, type TgMessage } from './telegram'

const TOKEN = '123456789\u003aAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

function setup(opts: { dir?: string; token?: string; fail?: () => Response | null; now?: () => number } = {}) {
  const dir = opts.dir ?? mkdtempSync(join(tmpdir(), 'tg-'))
  let token: string | null = opts.token ?? null
  const calls: Array<{ method: string; body: unknown }> = []
  const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = String(url).split('/').pop() ?? ''
    calls.push({ method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body })
    const bad = method === 'sendMessage' || method === 'sendDocument' ? opts.fail?.() : null
    if (bad) return bad
    // getUpdates se queda esperando hasta que se para la escucha (como la espera larga de verdad).
    if (method === 'getUpdates')
      return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('abort'))))
    const result = method === 'getMe' ? { username: 'mi_kywai_bot' } : true
    return new Response(JSON.stringify({ ok: true, result }))
  })
  const listeners: Array<(e: CoworkEvent) => void> = []
  const send = vi.fn(async () => ({ runId: 'run-1' }))
  const art = join(dir, 'informe.md')
  writeFileSync(art, '# hola')
  const bridge = new TelegramBridge({
    fetch: fetchFn as unknown as typeof fetch,
    getToken: () => token,
    setToken: (v) => (token = v),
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
    ...(opts.now ? { now: opts.now } : {})
  })
  // En un chat privado el id del chat es el de la persona; en un grupo (id negativo) escribe alguien con su id.
  const msg = (text: string, chatId = 42, userId = chatId > 0 ? chatId : 42): TgMessage => ({
    message_id: 1,
    chat: chatId > 0 ? { id: chatId, type: 'private', first_name: 'Noa' } : { id: chatId, type: 'group', title: 'Familia' },
    from: { id: userId },
    text
  })
  const sent = (method = 'sendMessage') => calls.filter((c) => c.method === method)
  return { bridge, send, calls, sent, msg, listeners, dir }
}

describe('telegram', () => {
  it('recorta los textos largos', () => {
    expect(clipForTelegram('x'.repeat(MAX_TEXT + 50))).toHaveLength(MAX_TEXT)
    expect(clipForTelegram('  hola ')).toBe('hola')
  })

  it('solo reenvía las respuestas terminadas de sus peticiones', () => {
    const runs = new Set(['r'])
    const base: ChatMessage = { id: 'm', projectId: 'p', author: { type: 'agent', agentId: 'claude' }, text: 'Hecho', createdAt: 1, runId: 'r' } as ChatMessage
    expect(isReplyForTelegram(base, runs)).toBe(true)
    expect(isReplyForTelegram({ ...base, streaming: true }, runs)).toBe(false)
    expect(isReplyForTelegram({ ...base, runId: 'otra' }, runs)).toBe(false)
    expect(isReplyForTelegram({ ...base, author: { type: 'user' } }, runs)).toBe(false)
  })

  it('rechaza un token que no es de Telegram', async () => {
    const { bridge } = setup()
    await expect(bridge.setToken('hola')).rejects.toThrow()
  })

  it('enlaza solo el chat que manda el código y pasa sus mensajes al proyecto', async () => {
    const { bridge, send, sent, msg, listeners } = setup()
    const st = await bridge.setToken(TOKEN)
    expect(st.botName).toBe('mi_kywai_bot')
    expect(st.pairCode).toMatch(/^\d{6}$/)
    bridge.stop()

    // Sin código no entra nada.
    await bridge.onMessage(msg('hazme una web'))
    expect(send).not.toHaveBeenCalled()
    expect(sent().at(-1)?.body).toMatchObject({ chat_id: 42 })

    await bridge.onMessage(msg(`/start ${st.pairCode}`))
    expect(bridge.status()).toMatchObject({ paired: true, chatName: 'Noa' })

    // Otro chat no puede usarlo.
    await bridge.onMessage(msg('soy otro', 7))
    expect(send).not.toHaveBeenCalled()

    await bridge.onMessage(msg('/proyecto 2'))
    await bridge.onMessage(msg('hazme una web'))
    expect(send).toHaveBeenCalledWith({ projectId: 'p2', text: 'hazme una web', filePaths: [] })

    // La respuesta del equipo vuelve una sola vez, con su archivo.
    const reply = { id: 'm1', projectId: 'p2', author: { type: 'agent', agentId: 'claude' }, text: 'Lista', createdAt: 1, runId: 'run-1', artifactIds: ['a1'] } as ChatMessage
    listeners.forEach((l) => l({ kind: 'message.upsert', message: reply } as CoworkEvent))
    listeners.forEach((l) => l({ kind: 'message.upsert', message: reply } as CoworkEvent))
    await vi.waitFor(() => expect(sent('sendDocument')).toHaveLength(1))
    expect(sent().filter((c) => (c.body as { text?: string }).text === 'Lista')).toHaveLength(1)
  })

  it('entiende a qué proyecto va un encargo suelto', () => {
    expect(parseProjectTarget('/proyecto 2 haz una web')).toEqual({ ref: '2', body: 'haz una web', explicit: true })
    expect(parseProjectTarget('/proyecto Tienda: sube el precio\ny avísame')).toEqual({ ref: 'Tienda', body: 'sube el precio\ny avísame', explicit: true })
    expect(parseProjectTarget('En el proyecto Tienda: sube el precio')).toEqual({ ref: 'Tienda', body: 'sube el precio', explicit: false })
    expect(parseProjectTarget('para proyecto 3 haz esto')).toEqual({ ref: '3', body: 'haz esto', explicit: false })
    for (const no of ['/proyecto 2', '/proyectos', 'hazme una web', 'en el proyecto', 'en el proyecto Tienda sube el precio', '/proyecto Tienda']) expect(parseProjectTarget(no)).toBeUndefined()
    const ps = [{ id: 'a', name: 'Web de Ángela' }, { id: 'b', name: 'Tienda' }, { id: 'c', name: 'Tienda vieja' }]
    expect(findProject(ps, '1')).toBe(ps[0])
    expect(findProject(ps, '9')).toBeUndefined()
    expect(findProject(ps, 'angela')).toBe(ps[0])
    expect(findProject(ps, 'TIENDA')).toBe(ps[1])
    expect(findProject(ps, 'tienda v')).toBe(ps[2])
    expect(findProject(ps, 'tie')).toBe('ambiguous')
    expect(findProject(ps, 'zapatos')).toBeUndefined()
  })

  it('un encargo para otro proyecto no cambia el elegido y su respuesta vuelve a Telegram', async () => {
    const { bridge, send, sent, msg, listeners } = setup()
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    await bridge.onMessage(msg(`/start ${st.pairCode}`))
    await bridge.onMessage(msg('/proyecto 2 sube el precio'))
    expect(send).toHaveBeenLastCalledWith({ projectId: 'p2', text: 'sube el precio', filePaths: [] })
    expect(sent().some((c) => String((c.body as { text?: string }).text).includes('Enviado al proyecto «Tienda»'))).toBe(true)
    // El proyecto elegido sigue siendo el primero.
    await bridge.onMessage(msg('hola'))
    expect(send).toHaveBeenLastCalledWith({ projectId: 'p1', text: 'hola', filePaths: [] })
    await bridge.onMessage(msg('en el proyecto tienda: pon rebajas'))
    expect(send).toHaveBeenLastCalledWith({ projectId: 'p2', text: 'pon rebajas', filePaths: [] })
    const reply = { id: 'm9', projectId: 'p2', author: { type: 'agent', agentId: 'claude' }, text: 'Rebajas puestas', createdAt: 1, runId: 'run-1' } as ChatMessage
    listeners.forEach((l) => l({ kind: 'message.upsert', message: reply } as CoworkEvent))
    await vi.waitFor(() => expect(sent().some((c) => (c.body as { text?: string }).text === 'Rebajas puestas')).toBe(true))
  })

  it('un proyecto que no existe: con /proyecto se avisa y en una frase corriente va al proyecto elegido', async () => {
    const { bridge, send, sent, msg } = setup()
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    await bridge.onMessage(msg(`/start ${st.pairCode}`))
    send.mockClear()
    await bridge.onMessage(msg('/proyecto 9 haz esto'))
    await bridge.onMessage(msg('/proyecto Zapatos: haz esto'))
    expect(send).not.toHaveBeenCalled()
    expect(sent().at(-1)?.body).toMatchObject({ text: expect.stringContaining('No hay un proyecto') })
    await bridge.onMessage(msg('en el proyecto de ayer: usa React'))
    expect(send).toHaveBeenCalledWith({ projectId: 'p1', text: 'en el proyecto de ayer: usa React', filePaths: [] })
  })

  it('el código caduca a los 10 minutos y sale uno nuevo', async () => {
    let t = 1_000_000
    const { bridge, send, sent, msg } = setup({ now: () => t })
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    expect(st.pairCodeExpiresAt).toBe(t + PAIR_CODE_TTL)
    t += PAIR_CODE_TTL + 1
    await bridge.onMessage(msg(`/start ${st.pairCode}`))
    expect(bridge.status().paired).toBe(false)
    expect(String((sent().at(-1)?.body as { text?: string }).text)).toMatch(/caduc/)
    const now = bridge.status()
    expect(now.pairCode).toMatch(/^\d{6}$/)
    await bridge.onMessage(msg(now.pairCode!))
    expect(bridge.status().paired).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })

  it('tras 5 códigos mal puestos el enlace se bloquea un rato y el código cambia', async () => {
    let t = 1_000_000
    const { bridge, msg } = setup({ now: () => t })
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    const wrong = st.pairCode === '111111' ? '222222' : '111111'
    // Cada intento desde otro chat cuenta igual: no se esquiva cambiando de chat.
    for (let i = 0; i < PAIR_MAX_FAILS; i++) await bridge.onMessage(msg(wrong, 100 + i))
    const locked = bridge.status()
    expect(locked.pairLockedUntil).toBe(t + PAIR_LOCK_MS)
    expect(locked.pairCode).toBeUndefined()
    // Ni el código bueno de antes vale mientras dura el bloqueo.
    await bridge.onMessage(msg(st.pairCode!))
    expect(bridge.status().paired).toBe(false)
    t += PAIR_LOCK_MS + 1
    const after = bridge.status()
    expect(after.pairLockedUntil).toBeUndefined()
    expect(after.pairCode).not.toBe(st.pairCode)
    await bridge.onMessage(msg(after.pairCode!))
    expect(bridge.status().paired).toBe(true)
  })

  it('no se enlaza desde un grupo: avisa en Ajustes y cambia el código', async () => {
    const { bridge, send, msg } = setup()
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    await bridge.onMessage(msg(`/start ${st.pairCode}`, -500))
    const now = bridge.status()
    expect(now.paired).toBe(false)
    expect(now.groupAttempt?.title).toBe('Familia')
    expect(now.pairCode).not.toBe(st.pairCode)
    // Desde el chat privado con el código nuevo, sí; el aviso desaparece.
    await bridge.onMessage(msg(now.pairCode!))
    expect(bridge.status()).toMatchObject({ paired: true })
    expect(bridge.status().groupAttempt).toBeUndefined()
    expect(send).not.toHaveBeenCalled()
  })

  it('solo da órdenes la persona que enlazó, no otra que escriba en ese chat', async () => {
    const { bridge, send, msg } = setup()
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    await bridge.onMessage(msg(st.pairCode!))
    await bridge.onMessage(msg('borra todo', 42, 99))
    expect(send).not.toHaveBeenCalled()
    await bridge.onMessage({ message_id: 2, chat: { id: 42, type: 'private' }, text: 'sin remitente' })
    expect(send).not.toHaveBeenCalled()
    await bridge.onMessage(msg('hazme una web'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('un grupo enlazado antes se desenlaza; un chat privado de antes sigue enlazado con su persona', async () => {
    const group = mkdtempSync(join(tmpdir(), 'tg-'))
    writeFileSync(join(group, 'telegram.json'), JSON.stringify({ chatId: -500, chatName: 'Familia', projectId: 'p2' }))
    const a = setup({ dir: group, token: TOKEN })
    expect(a.bridge.status()).toMatchObject({ paired: false, projectId: 'p2', groupAttempt: { title: 'Familia' } })
    await a.bridge.onMessage(a.msg('hola', -500))
    expect(a.send).not.toHaveBeenCalled()

    const priv = mkdtempSync(join(tmpdir(), 'tg-'))
    writeFileSync(join(priv, 'telegram.json'), JSON.stringify({ chatId: 42, chatName: 'Noa' }))
    const b = setup({ dir: priv, token: TOKEN })
    expect(b.bridge.status().paired).toBe(true)
    await b.bridge.onMessage(b.msg('hazme una web'))
    expect(b.send).toHaveBeenCalledTimes(1)
  })

  it('al quitar el token se olvida el chat', async () => {
    const { bridge, msg } = setup()
    const st = await bridge.setToken(TOKEN)
    await bridge.onMessage(msg(st.pairCode!))
    expect(bridge.status().paired).toBe(true)
    const off = await bridge.setToken(null)
    expect(off).toMatchObject({ configured: false, paired: false, running: false })
  })

  it('espera cada vez más entre reintentos, o lo que pide Telegram', () => {
    expect(outboxDelay(1)).toBe(5000)
    expect(outboxDelay(2)).toBe(10000)
    expect(outboxDelay(30)).toBe(10 * 60 * 1000)
    expect(outboxDelay(1, 7)).toBe(7000)
  })

  it('no pierde una respuesta si Telegram falla: la guarda y la manda después, también tras reiniciar', async () => {
    let down = true
    let now = 1_000_000
    const fail = () => (down ? new Response(JSON.stringify({ ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 3 } }), { status: 429 }) : null)
    const a = setup({ fail, now: () => now })
    const st = await a.bridge.setToken(TOKEN)
    a.bridge.stop()
    await a.bridge.onMessage(a.msg(st.pairCode!))
    await a.bridge.onMessage(a.msg('hazme un informe'))
    const reply = { id: 'm1', projectId: 'p1', author: { type: 'agent', agentId: 'claude' }, text: 'Aquí está', createdAt: 1, runId: 'run-1' } as ChatMessage
    a.listeners.forEach((l) => l({ kind: 'message.upsert', message: reply } as CoworkEvent))
    await vi.waitFor(() => expect(a.bridge.pending().some((i) => i.text === 'Aquí está')).toBe(true))
    expect(a.bridge.pending()[0]!.nextAt).toBe(now + 3000)
    expect(a.bridge.status().pending).toBeGreaterThan(0)

    // kywai se cierra y vuelve a abrir: la cola y la petición siguen ahí.
    down = false
    now += 5000
    const b = setup({ dir: a.dir, token: TOKEN, fail, now: () => now })
    expect(b.bridge.pending().length).toBeGreaterThan(0)
    b.bridge.start()
    await b.bridge.flush()
    expect(b.bridge.pending()).toHaveLength(0)
    expect(b.sent().map((c) => (c.body as { text: string }).text)).toContain('Aquí está')
    // La misma respuesta no sale dos veces aunque llegue otra vez.
    b.listeners.forEach((l) => l({ kind: 'message.upsert', message: reply } as CoworkEvent))
    // Y una respuesta nueva a la petición de antes del reinicio también llega.
    b.listeners.forEach((l) => l({ kind: 'message.upsert', message: { ...reply, id: 'm2', text: 'Y otra cosa' } } as CoworkEvent))
    await vi.waitFor(() => expect(b.sent().map((c) => (c.body as { text: string }).text)).toContain('Y otra cosa'))
    expect(b.sent().filter((c) => (c.body as { text: string }).text === 'Aquí está')).toHaveLength(1)
    b.bridge.stop()
  })

  it('descarta lo que Telegram no aceptará nunca y lo muy viejo', async () => {
    let now = 5_000_000
    let code = 403
    const fail = () => new Response(JSON.stringify({ ok: false, error_code: code, description: 'Forbidden: bot was blocked by the user' }), { status: code })
    const a = setup({ fail, now: () => now })
    const st = await a.bridge.setToken(TOKEN)
    a.bridge.stop()
    await a.bridge.onMessage(a.msg(st.pairCode!))
    expect(a.bridge.pending()).toHaveLength(0)
    code = 502
    await a.bridge.onMessage(a.msg('/proyectos'))
    expect(a.bridge.pending()).toHaveLength(1)
    now += OUTBOX_MAX_AGE + 1
    await a.bridge.flush()
    expect(a.bridge.pending()).toHaveLength(0)
  })

  it('manda la nota de voz de un aviso y «/avisos no» la quita', async () => {
    const { bridge, sent, msg, dir } = setup()
    const st = await bridge.setToken(TOKEN)
    bridge.stop()
    expect(bridge.canCall()).toBe(false)
    await bridge.onMessage(msg(`/start ${st.pairCode}`))
    expect(bridge.canCall()).toBe(true)
    const ogg = join(dir, 'aviso.ogg')
    writeFileSync(ogg, 'OggS')
    expect(bridge.notifyByVoice('Te espera algo', ogg)).toBe(true)
    await vi.waitFor(() => expect(sent().at(-1)?.body).toMatchObject({ text: 'Te espera algo' }))
    expect(sent('sendVoice')).toHaveLength(1)
    await bridge.onMessage(msg('/avisos no'))
    expect(bridge.canCall()).toBe(false)
    expect(bridge.notifyByVoice('otra', ogg)).toBe(false)
    await bridge.onMessage(msg('/avisos sí'))
    expect(bridge.canCall()).toBe(true)
  })
})
