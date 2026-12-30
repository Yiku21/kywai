import { describe, expect, it } from 'vitest'
import { NubeCliente, pistaEnlace, readSavedKey, readSavedOrigin } from './nubeCliente'

const PORTAL = 'https://cuenta.test'
const DOMAIN = 'nube.test'
const SECRET = 'a'.repeat(43)

type Reply = { status: number; body: unknown }

function setup(replies: Record<string, Reply | Reply[]>, vuelta?: string) {
  let origin: string | null = null
  let key: string | null = null
  const opened: string[] = []
  const calls: { url: string; body: unknown }[] = []
  const nube = new NubeCliente({
    portal: PORTAL,
    domain: DOMAIN,
    deviceName: 'PC de prueba',
    platform: 'win32',
    lang: 'es',
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init?.body ?? '{}')) })
      const path = url.slice(PORTAL.length)
      const r = replies[path]
      const reply = Array.isArray(r) ? r.shift()! : r
      return new Response(JSON.stringify(reply.body), { status: reply.status })
    }) as typeof fetch,
    saved: { get: () => origin, key: () => key, set: (v, k) => ((origin = v), (key = v ? k ?? null : null)) },
    openExternal: (url) => opened.push(url),
    ...(vuelta ? { vuelta } : {}),
    sleep: async () => undefined
  })
  return { nube, opened, calls, origin: () => origin, key: () => key }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
}

describe('Usar kywai Cloud en esta app', () => {
  it('enlaza sin llevar nada: abre Mi cuenta en el navegador y guarda el espacio al confirmarlo', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': [
        { status: 200, body: { status: 'pending' } },
        { status: 200, body: { status: 'ready', origin: 'https://abc.nube.test', pass: SECRET } }
      ]
    })
    const first = await t.nube.link()
    expect(first).toMatchObject({ waiting: true, code: 'BCDF-GHJK' })
    expect(t.opened).toEqual([`${PORTAL}/conectar?c=BCDF-GHJK&lang=es`])
    expect(t.calls[0].body).toEqual({ name: 'PC de prueba', kind: 'client', platform: 'win32' })
    await settle()
    expect(t.origin()).toBe('https://abc.nube.test')
    expect(t.nube.status()).toEqual({ origin: 'https://abc.nube.test' })
  })

  it('con correo y contraseña en la app también pide el código del correo antes de entrar', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': Array.from({ length: 400 }, () => ({ status: 200, body: { status: 'pending' } })),
      '/api/equipo/entrar-con-correo': [
        { status: 200, body: { status: 'code' } },
        { status: 401, body: { error: 'credentials' } },
        { status: 409, body: { error: 'no_space' } }
      ]
    })
    expect(await t.nube.signIn('ana@ejemplo.com', 'secreta')).toMatchObject({ waiting: true, correo: 'ana@ejemplo.com' })
    expect(t.calls.find((c) => c.url.endsWith('/entrar-con-correo'))!.body).toEqual({ email: 'ana@ejemplo.com', password: 'secreta', secret: SECRET })
    expect(t.opened).toEqual([])
    expect(t.key()).toBe(null)
    expect(await t.nube.signIn('ana@ejemplo.com', 'mala')).toEqual({ problem: 'credentials' })
    expect(await t.nube.signIn('ana@ejemplo.com', 'secreta')).toEqual({ problem: 'no_space' })
    expect((await t.nube.signIn('', 'x')).problem).toBe('credentials')
  })

  it('con el correo llega un enlace y un código, como Claude: el código entra sin navegador', async () => {
    const VUELTA = 'http://127.0.0.1:18787/__kywai/vuelta-nube'
    const ticket = 'T'.repeat(43)
    const pending = { status: 200, body: { status: 'pending' } }
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK`, interval: 3, expiresIn: 600 } },
      '/api/conectar/estado': Array.from({ length: 400 }, () => pending),
      '/api/equipo/enviar-correo': { status: 200, body: { ok: true } },
      '/api/equipo/entrar-con-codigo': [
        { status: 401, body: { error: 'code' } },
        { status: 200, body: { status: 'ready', origin: 'https://abc.nube.test', enter: `${PORTAL}/entrar-equipo?t=${ticket}`, key: SECRET } }
      ]
    }, VUELTA)
    expect((await t.nube.sendEmail('no-es-correo')).problem).toBe('email')
    const sent = await t.nube.sendEmail(' ana@ejemplo.com ')
    expect(sent).toMatchObject({ waiting: true, correo: 'ana@ejemplo.com', vuelta: true })
    expect(t.opened).toEqual([])
    expect(t.calls.find((c) => c.url.endsWith('/enviar-correo'))!.body).toEqual({ secret: SECRET, email: 'ana@ejemplo.com' })
    // Un código que no vale: sigue esperando (el enlace del correo aún sirve) y dice qué pasó.
    expect(await t.nube.signInCode('000000')).toMatchObject({ waiting: true, correo: 'ana@ejemplo.com', problem: 'code' })
    expect((await t.nube.signInCode('abc')).problem).toBe('code')
    expect(await t.nube.signInCode('123 456')).toEqual({ enter: `${PORTAL}/entrar-equipo?t=${ticket}`, origin: 'https://abc.nube.test' })
    expect(t.calls.filter((c) => c.url.endsWith('/entrar-con-codigo')).at(-1)!.body).toEqual({ secret: SECRET, code: '123456' })
    expect(t.key()).toBe(SECRET)
  })

  it('si el enlace del correo entra mientras se comprueba un código, no se queda en «Revisa tu correo»', async () => {
    let release: () => void = () => undefined
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': [{ status: 200, body: { status: 'ready', origin: 'https://abc.nube.test' } }],
      '/api/equipo/enviar-correo': { status: 200, body: { ok: true } },
      '/api/equipo/entrar-con-codigo': { status: 401, body: { error: 'code' } }
    })
    const gate = new Promise<void>((r) => (release = r))
    const original = (t.nube as unknown as { post: (p: string, b: unknown) => Promise<unknown> }).post.bind(t.nube)
    ;(t.nube as unknown as { post: (p: string, b: unknown) => Promise<unknown> }).post = async (path, body) => {
      if (path.endsWith('/entrar-con-codigo')) await gate
      return original(path, body)
    }
    await t.nube.sendEmail('ana@ejemplo.com')
    const pending = t.nube.signInCode('000000')
    await settle()
    expect(t.origin()).toBe('https://abc.nube.test')
    release()
    expect(await pending).toEqual({ origin: 'https://abc.nube.test' })
  })

  it('si Mi cuenta no puede mandar el correo, lo dice', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/equipo/enviar-correo': [{ status: 429, body: { error: 'busy' } }, { status: 503, body: { error: 'offline' } }]
    })
    expect(await t.nube.sendEmail('ana@ejemplo.com')).toEqual({ problem: 'busy' })
    expect(await t.nube.sendEmail('ana@ejemplo.com')).toEqual({ problem: 'offline' })
  })

  it('con Google o Microsoft, Mi cuenta vuelve a esta app y no hay código que confirmar', async () => {
    const VUELTA = 'http://127.0.0.1:18787/__kywai/vuelta-nube'
    const token = 'p'.repeat(43)
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': [
        { status: 200, body: { status: 'pending' } },
        { status: 200, body: { status: 'ready', origin: 'https://abc.nube.test' } }
      ]
    }, VUELTA)
    const first = await t.nube.link({ con: 'google' })
    expect(first).toMatchObject({ waiting: true, vuelta: true })
    expect(t.calls[0].body).toMatchObject({ kind: 'client', vuelta: VUELTA })
    // La vuelta de otra petición o con un permiso que no vale no cuenta.
    expect(t.nube.vuelta('ZZZZ-ZZZZ', token)).toBe(false)
    expect(t.nube.vuelta('BCDF-GHJK', 'corto')).toBe(false)
    expect(t.nube.vuelta('BCDF-GHJK', token)).toBe(true)
    await settle()
    expect(t.calls.filter((c) => c.url.endsWith('/estado')).at(-1)!.body).toEqual({ secret: SECRET, token })
    expect(t.origin()).toBe('https://abc.nube.test')
  })

  it('la pantalla «Inicia sesión» pasa a Mi cuenta si quiere entrar con Google, Microsoft o su correo', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': { status: 200, body: { status: 'pending' } }
    })
    await t.nube.link({ con: 'google' })
    expect(t.opened).toEqual([`${PORTAL}/conectar?c=BCDF-GHJK&lang=es&con=google`])
    expect(pistaEnlace({ con: 'azure' })).toBe('&con=azure')
    expect(pistaEnlace({ correo: ' ana+1@ejemplo.com ' })).toBe('&correo=ana%2B1%40ejemplo.com')
    // Lo que no vale no se pasa: Mi cuenta enseña su pantalla de siempre.
    for (const mala of [{ con: 'github' }, { correo: 'no-es-correo' }, { correo: 'a@b.c&x=1' }, 'google', null, undefined]) expect(pistaEnlace(mala)).toBe('')
  })

  it('con el pase de Mi cuenta, la ventana entra en el espacio sin volver a iniciar sesión (y solo uno de Mi cuenta)', async () => {
    const ticket = 'T'.repeat(43)
    for (const [enter, expected] of [
      [`${PORTAL}/entrar-equipo?t=${ticket}`, `${PORTAL}/entrar-equipo?t=${ticket}`],
      [`https://malo.example/entrar-equipo?t=${ticket}`, undefined],
      [`${PORTAL}/entrar-equipo?t=${ticket}&ir=/x`, undefined]
    ]) {
      const t = setup({
        '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
        '/api/conectar/estado': { status: 200, body: { status: 'ready', origin: 'https://abc.nube.test', pass: SECRET, enter } }
      })
      await t.nube.link()
      await settle()
      expect(t.nube.status()).toEqual({ origin: 'https://abc.nube.test', ...(expected ? { enter: expected } : {}) })
    }
  })

  it('guarda la llave de la app y con ella pide un pase nuevo cada vez que entra; al dejarlo la olvida en Mi cuenta', async () => {
    const KEY = 'K'.repeat(43)
    const enter = `${PORTAL}/entrar-equipo?t=${'T'.repeat(43)}`
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': { status: 200, body: { status: 'ready', origin: 'https://abc.nube.test', pass: SECRET, key: KEY } },
      '/api/equipo/entrar': [
        { status: 200, body: { enter } },
        { status: 200, body: { enter: 'https://malo.example/' } },
        { status: 401, body: { error: 'unknown' } },
        { status: 401, body: { error: 'unknown' } }
      ],
      '/api/equipo/olvidar': { status: 200, body: { ok: true } }
    })
    await t.nube.link()
    await settle()
    expect(t.key()).toBe(KEY)
    expect(await t.nube.enter(true)).toBe(enter)
    expect(t.calls.at(-1)).toEqual({ url: `${PORTAL}/api/equipo/entrar`, body: { key: KEY } })
    // Respuesta rara o llave que ya no vale: al abrir la app, el espacio; si la entrada ya caducó, Mi cuenta (sin bucle).
    expect(await t.nube.enter(true)).toBe('https://abc.nube.test')
    expect(await t.nube.enter(true)).toBe('https://abc.nube.test')
    expect(await t.nube.enter(false)).toBe(`${PORTAL}/`)
    t.nube.leave()
    await settle()
    expect(t.calls.at(-1)).toEqual({ url: `${PORTAL}/api/equipo/olvidar`, body: { key: KEY } })
    expect(t.key()).toBeNull()
    expect(await t.nube.enter(true)).toBe('/')
  })

  it('lee la llave guardada solo si tiene la forma de una llave', () => {
    expect(readSavedKey(JSON.stringify({ origin: 'https://abc.nube.test', llave: 'K'.repeat(43) }))).toBe('K'.repeat(43))
    expect(readSavedKey(JSON.stringify({ origin: 'https://abc.nube.test' }))).toBeNull()
    expect(readSavedKey(JSON.stringify({ llave: 'corta' }))).toBeNull()
    expect(readSavedKey('no es json')).toBeNull()
  })

  it('no guarda una dirección que no es de un espacio de kywai Cloud', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': { status: 200, body: { status: 'ready', origin: 'https://malo.example', pass: SECRET } }
    })
    await t.nube.link()
    await settle()
    expect(t.origin()).toBeNull()
    expect(t.nube.status()).toEqual({ problem: 'failed' })
    expect(() => t.nube.use('https://malo.example')).toThrow()
    expect(t.nube.use('https://abc.nube.test').origin).toBe('https://abc.nube.test')
    expect(t.nube.leave()).toEqual({})
    expect(t.origin()).toBeNull()
  })

  it('dice por qué no salió: rechazado en Mi cuenta o sin conexión', async () => {
    const t = setup({
      '/api/conectar': { status: 200, body: { code: 'BCDF-GHJK', secret: SECRET, url: `${PORTAL}/conectar?c=BCDF-GHJK` } },
      '/api/conectar/estado': { status: 200, body: { status: 'denied' } }
    })
    await t.nube.link()
    await settle()
    expect(t.nube.status()).toEqual({ problem: 'denied' })
    const off = new NubeCliente({ portal: PORTAL, domain: DOMAIN, deviceName: 'x', platform: 'win32', lang: 'es', fetch: (async () => Promise.reject(new TypeError('sin red'))) as typeof fetch, saved: { get: () => null, key: () => null, set: () => undefined }, openExternal: () => undefined })
    expect(await off.link()).toEqual({ problem: 'offline' })
  })

  it('lee nube-cliente.json solo si es de un espacio', () => {
    expect(readSavedOrigin(JSON.stringify({ origin: 'https://abc.nube.test' }), DOMAIN)).toBe('https://abc.nube.test')
    expect(readSavedOrigin(JSON.stringify({ origin: 'https://abc.nube.test/otra' }), DOMAIN)).toBeNull()
    expect(readSavedOrigin('no es json', DOMAIN)).toBeNull()
    expect(readSavedOrigin(null, DOMAIN)).toBeNull()
  })
})
