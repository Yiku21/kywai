import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentLookSaved } from '@shared/agentLook'
import {
  applyCommunityLook,
  clearAgentLook,
  communityLooks,
  lookJob,
  MissingMeshyKey,
  restoreAgentLook,
  setLookDeps,
  shareAgentLook,
  startAgentLook,
  startAgentLook3d
} from './agentLook'

const choices = { shape: 'estrella', color: 'menta', eyes: 'grandes', mouth: 'abierta', pattern: 'liso', extra: 'corona' }

function setup(opts: { key?: string | null; failState?: string; clock?: () => number } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
  const style = join(root, 'estilo.jpg')
  writeFileSync(style, 'jpg')
  const saved: Record<string, AgentLookSaved | null> = {}
  const calls: { url: string; body?: Record<string, unknown> }[] = []
  let n = 0
  const prompts = new Map<string, string>()
  const fetchMock = vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
    calls.push({ url, body })
    const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
    if (url.startsWith('https://cdn/')) return new Response(Buffer.from(`png:${url.slice(12)}`), { status: 200 })
    if (init?.method === 'POST' && url.endsWith('/image-to-image')) {
      const id = `t${++n}`
      prompts.set(id, String(body?.prompt))
      return ok({ result: id })
    }
    if (init?.method === 'POST' && url.endsWith('/image-to-3d')) return ok({ result: 'm1' })
    const id = url.slice(url.lastIndexOf('/') + 1)
    if (url.includes('/image-to-3d/')) return ok({ id, status: 'SUCCEEDED', model_urls: { glb: 'https://cdn/glb' } })
    const fail = opts.failState && prompts.get(id)?.includes(opts.failState)
    return ok({ id, status: fail ? 'FAILED' : 'SUCCEEDED', image_urls: [`https://cdn/${id}`] })
  })
  setLookDeps({
    dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
    key: () => (opts.key === undefined ? 'msy_prueba123' : opts.key),
    styleImage: style,
    save: (id, look) => (saved[id] = look),
    current: (id) => saved[id] ?? undefined,
    fetch: fetchMock as unknown as typeof fetch,
    pollMs: 1,
    now: opts.clock ?? (() => 42)
  })
  return { root, saved, calls }
}

async function finish(id: string): Promise<void> {
  await vi.waitFor(() => expect(['hecho', 'error']).toContain(lookJob(id)?.step), { timeout: 3000 })
}

afterEach(() => setLookDeps(null))

describe('aspecto de los agentes con Meshy', () => {
  it('sin clave no empieza', () => {
    setup({ key: null })
    expect(() => startAgentLook('claude', choices)).toThrow(MissingMeshyKey)
  })

  it('dibuja el personaje con la referencia y sus 7 expresiones a partir de su tarea', async () => {
    const { root, saved, calls } = setup()
    startAgentLook('claude', choices)
    expect(() => startAgentLook('claude', choices)).toThrow(/Ya se está/)
    await finish('claude')
    expect(lookJob('claude')?.step).toBe('hecho')
    const posts = calls.filter((c) => c.body)
    expect(posts[0].body?.reference_image_urls).toEqual(['data:image/jpeg;base64,' + Buffer.from('jpg').toString('base64')])
    expect(posts[0].body?.ai_model).toBe('nano-banana-2')
    expect(posts.slice(1).every((c) => c.body?.input_task_id === 't1')).toBe(true)
    expect(posts).toHaveLength(8)
    expect(saved.claude?.states).toHaveLength(8)
    expect(saved.claude?.version).toBe(42)
    expect(readFileSync(join(root, 'claude', 'reposo.png'), 'utf8')).toBe('png:t1')
  })

  it('si una expresión falla, se guarda el resto', async () => {
    const { saved } = setup({ failState: 'asleep' })
    startAgentLook('gemini', choices)
    await finish('gemini')
    expect(saved.gemini?.states).toHaveLength(7)
    expect(saved.gemini?.states).not.toContain('duerme')
  })

  it('3D desde la imagen de reposo; volver al de siempre quita el diseño de en medio', async () => {
    const { root, saved, calls } = setup()
    expect(() => startAgentLook3d('codex')).toThrow(/Primero/)
    startAgentLook('codex', choices)
    await finish('codex')
    startAgentLook3d('codex')
    await finish('codex')
    expect(saved.codex?.model3d).toBe(true)
    expect(calls.find((c) => c.url.endsWith('/image-to-3d') && c.body)?.body?.image_url).toMatch(/^data:image\/png;base64,/)
    expect(existsSync(join(root, 'codex', 'modelo.glb'))).toBe(true)
    clearAgentLook('codex')
    expect(saved.codex?.states).toEqual([])
    expect(saved.codex?.previous?.[0].model3d).toBe(true)
    expect(existsSync(join(root, 'codex'))).toBe(false)
    expect(existsSync(join(root, 'codex.anteriores', '42', 'modelo.glb'))).toBe(true)
  })

  it('un diseño nuevo guarda el anterior, y se puede volver a él sin gastar', async () => {
    let t = 100
    const { root, saved, calls } = setup({ clock: () => ++t })
    startAgentLook('claude', choices)
    await finish('claude')
    const first = saved.claude!.version
    startAgentLook('claude', { ...choices, color: 'rosa' })
    await finish('claude')
    expect(saved.claude?.choices.color).toBe('rosa')
    expect(saved.claude?.previous?.map((p) => p.version)).toEqual([first])
    expect(readFileSync(join(root, 'claude.anteriores', String(first), 'reposo.png'), 'utf8')).toBe('png:t1')
    expect(readFileSync(join(root, 'claude', 'reposo.png'), 'utf8')).toBe('png:t9')
    const asked = calls.length
    restoreAgentLook('claude', first)
    expect(calls.length).toBe(asked)
    expect(saved.claude?.choices.color).toBe('menta')
    expect(readFileSync(join(root, 'claude', 'reposo.png'), 'utf8')).toBe('png:t1')
    expect(saved.claude?.previous).toHaveLength(1)
    expect(saved.claude?.previous?.[0].choices.color).toBe('rosa')
    expect(() => restoreAgentLook('claude', 1)).toThrow(/ya no está guardado/)
  })

  it('volver al de siempre no pierde el diseño: queda entre los anteriores', async () => {
    let t = 100
    const { root, saved } = setup({ clock: () => ++t })
    startAgentLook('qwen', choices)
    await finish('qwen')
    const v = saved.qwen!.version
    clearAgentLook('qwen')
    expect(saved.qwen?.states).toEqual([])
    expect(saved.qwen?.previous?.[0].version).toBe(v)
    expect(existsSync(join(root, 'qwen'))).toBe(false)
    restoreAgentLook('qwen', v)
    expect(saved.qwen?.states).toHaveLength(8)
    expect(saved.qwen?.previous).toBeUndefined()
  })
})

describe('aspecto pagado por kywai Cloud', () => {
  it('sin clave propia va por el portal con su secreto y el nombre del agente', async () => {
    const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
    const style = join(root, 'estilo.jpg')
    writeFileSync(style, 'jpg')
    const saved: Record<string, AgentLookSaved | null> = {}
    const calls: { url: string; auth?: string; body?: Record<string, unknown> }[] = []
    let n = 0
    const f = vi.fn(async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
      calls.push({ url, auth: init?.headers?.Authorization, body: init?.body ? JSON.parse(init.body) : undefined })
      if (url.startsWith('https://cdn/')) return new Response(Buffer.from('png'), { status: 200 })
      if (init?.method === 'POST') return new Response(JSON.stringify({ result: `t${++n}` }), { status: 200 })
      return new Response(JSON.stringify({ id: 'x', status: 'SUCCEEDED', image_urls: ['https://cdn/x'] }), { status: 200 })
    })
    setLookDeps({
      dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
      key: () => null,
      portal: () => ({ url: 'https://cuenta.test/api/aspecto', token: 'uid.firma' }),
      styleImage: style,
      save: (id, look) => (saved[id] = look),
      current: (id) => saved[id] ?? undefined,
      fetch: f as unknown as typeof fetch,
      pollMs: 1
    })
    startAgentLook('cli:kimi', choices)
    await finish('cli:kimi')
    expect(lookJob('cli:kimi')?.step).toBe('hecho')
    const posts = calls.filter((c) => c.body)
    expect(posts[0].url).toBe('https://cuenta.test/api/aspecto/imagen')
    expect(posts[0].auth).toBe('Bearer uid.firma')
    expect(posts[0].body?.agente).toBe('cli_kimi')
    expect(String(posts[0].body?.referencia)).toMatch(/^data:image\/jpeg;base64,/)
    expect(posts.slice(1).every((c) => c.body?.tarea === 't1' && !('ai_model' in (c.body ?? {})))).toBe(true)
    expect(calls.some((c) => c.url.startsWith('https://cuenta.test/api/aspecto/imagen/t'))).toBe(true)
    expect(saved['cli:kimi']?.states).toHaveLength(8)
  })

  it('el mensaje del portal (cupo gastado) llega tal cual', async () => {
    const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
    writeFileSync(join(root, 'e.jpg'), 'jpg')
    const f = vi.fn(async () => new Response(JSON.stringify({ error: 'Ya has usado el aspecto gratis de este agente y su reintento.' }), { status: 402 }))
    setLookDeps({
      dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
      key: () => null,
      portal: () => ({ url: 'https://cuenta.test/api/aspecto', token: 'uid.firma' }),
      styleImage: join(root, 'e.jpg'),
      save: () => {},
      current: () => undefined,
      fetch: f as unknown as typeof fetch,
      pollMs: 1
    })
    startAgentLook('claude', choices)
    await finish('claude')
    expect(lookJob('claude')?.error).toMatch(/aspecto gratis/)
  })

  it('una página de error del portal (413 en HTML) no llega tal cual: sale un mensaje claro', async () => {
    const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
    writeFileSync(join(root, 'e.jpg'), 'jpg')
    const html = '<!doctype html><title>413 Request Entity Too Large</title><h1>Request Entity Too Large</h1>'
    const f = vi.fn(async () => new Response(html, { status: 413, headers: { 'Content-Type': 'text/html' } }))
    setLookDeps({
      dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
      key: () => null,
      portal: () => ({ url: 'https://cuenta.test/api/aspecto', token: 'uid.firma' }),
      styleImage: join(root, 'e.jpg'),
      save: () => {},
      current: () => undefined,
      fetch: f as unknown as typeof fetch,
      pollMs: 1
    })
    startAgentLook('claude', choices)
    await finish('claude')
    expect(lookJob('claude')?.error).toBe('La imagen es demasiado grande para enviarla. No se ha gastado nada.')
  })

  it('cualquier otra página de error del portal tampoco se enseña', async () => {
    const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
    writeFileSync(join(root, 'e.jpg'), 'jpg')
    const f = vi.fn(async () => new Response('<html><body>502 Bad Gateway</body></html>', { status: 502 }))
    setLookDeps({
      dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
      key: () => null,
      portal: () => ({ url: 'https://cuenta.test/api/aspecto', token: 'uid.firma' }),
      styleImage: join(root, 'e.jpg'),
      save: () => {},
      current: () => undefined,
      fetch: f as unknown as typeof fetch,
      pollMs: 1
    })
    startAgentLook('claude', choices)
    await finish('claude')
    expect(lookJob('claude')?.error).toBe('kywai Cloud no respondió bien. Vuelve a intentarlo en un momento.')
  })
})

describe('diseños de la comunidad', () => {
  function community(opts: { portal?: boolean } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'aspecto-'))
    const saved: Record<string, AgentLookSaved | null> = {}
    const calls: { url: string; method?: string; auth?: string; body?: Record<string, unknown> }[] = []
    const f = vi.fn(async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
      calls.push({ url, method: init?.method, auth: init?.headers?.Authorization, body: init?.body ? JSON.parse(init.body) : undefined })
      if (url.endsWith('/comunidad') && init?.method === 'POST') return new Response(JSON.stringify({ id: 7 }), { status: 200 })
      if (url.endsWith('/comunidad'))
        return new Response(JSON.stringify({ disenos: [{ id: 3, nombre: 'Estrella menta', piezas: choices, estados: ['reposo', 'piensa'], firma: '99.abc' }] }), { status: 200 })
      return new Response(Buffer.from(`png:${url.split('/').slice(-2).join('/')}`), { status: 200 })
    })
    setLookDeps({
      dir: (id) => join(root, id.replace(/[^a-zA-Z0-9_-]/g, '_')),
      key: () => 'msy_propia',
      ...(opts.portal ? { portal: () => ({ url: 'https://cuenta.test/api/aspecto', token: 'uid.firma' }) } : {}),
      styleImage: join(root, 'x.jpg'),
      save: (id, look) => (saved[id] = look),
      current: (id) => saved[id] ?? undefined,
      fetch: f as unknown as typeof fetch,
      now: () => 5
    })
    return { root, saved, calls }
  }

  it('sin la nube no hay galería: es de kywai Cloud y no se pide nada al portal', async () => {
    const { calls } = community()
    await expect(communityLooks()).rejects.toThrow(/kywai Cloud/)
    await expect(applyCommunityLook('kimi', 3)).rejects.toThrow(/kywai Cloud/)
    await expect(shareAgentLook('kimi', 'x')).rejects.toThrow(/kywai Cloud/)
    expect(calls).toEqual([])
  })

  it('con kywai Cloud la galería pide el secreto del espacio y usar un diseño baja sus caras firmadas sin pedir nada a Meshy', async () => {
    const { root, saved, calls } = community({ portal: true })
    const g = await communityLooks()
    expect(g.base).toBe('https://cuenta.test/api/aspecto/comunidad')
    expect(calls[0].auth).toBe('Bearer uid.firma')
    await applyCommunityLook('kimi', 3)
    expect(saved.kimi?.states).toEqual(['reposo', 'piensa'])
    expect(saved.kimi?.choices.shape).toBe('estrella')
    expect(readFileSync(join(root, 'kimi', 'piensa.png'), 'utf8')).toBe('png:3/piensa.png?f=99.abc')
    expect(calls.some((c) => c.url.includes('meshy'))).toBe(false)
    await expect(applyCommunityLook('kimi', 99)).rejects.toThrow(/ya no está en la galería/)
  })

  it('compartir manda las caras al portal con el secreto del espacio y queda marcado', async () => {
    const { saved, calls } = community({ portal: true })
    await applyCommunityLook('kimi', 3)
    expect(await shareAgentLook('kimi', 'Estrella menta')).toBe(7)
    const post = calls.find((c) => c.method === 'POST')!
    expect(post.url).toBe('https://cuenta.test/api/aspecto/comunidad')
    expect(post.auth).toBe('Bearer uid.firma')
    expect(Object.keys(post.body?.imagenes as object)).toEqual(['reposo', 'piensa'])
    expect(saved.kimi?.shared).toBe(7)
  })
})
