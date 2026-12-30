import { createServer } from 'node:net'
import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { matchOAuthCallback, oauthCallbackTarget, validOAuthState } from '@shared/omniRouteOAuth'
import { catchOAuthCallback, OAuthPortBusyError, oauthDonePage } from './oauthCatcher'
import { CODEX_CLIENT_ID, injectHelper, panelHelperScript, startDeviceCode, waitDeviceCode, waitForOAuth } from './omniRouteOAuthHelper'
import { DeviceBridge, isOAuthJob } from './deviceBridge'

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = createServer()
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })
}

describe('la vuelta de los inicios de sesión de OmniRoute', () => {
  it('solo acepta las direcciones de vuelta conocidas', () => {
    expect(oauthCallbackTarget('http://localhost:1455/auth/callback')).toEqual({ host: 'localhost', port: 1455, path: '/auth/callback' })
    expect(oauthCallbackTarget('http://127.0.0.1:56121/callback')).toEqual({ host: '127.0.0.1', port: 56121, path: '/callback' })
    expect(oauthCallbackTarget('http://localhost:1455/callback')).toBeNull()
    expect(oauthCallbackTarget('http://localhost:22/auth/callback')).toBeNull()
    expect(oauthCallbackTarget('https://localhost:1455/auth/callback')).toBeNull()
    expect(oauthCallbackTarget('http://evil.com:1455/auth/callback')).toBeNull()
    expect(oauthCallbackTarget(42)).toBeNull()
    expect(validOAuthState('abc_DEF-123.~')).toBe(true)
    expect(validOAuthState('a b')).toBe(false)
  })

  it('reconoce la vuelta del mismo inicio de sesión', () => {
    const t = { host: 'localhost' as const, port: 1455, path: '/auth/callback' }
    expect(matchOAuthCallback(t, 'S1', '/auth/callback?code=ac.1&scope=x&state=S1')).toBe('http://localhost:1455/auth/callback?code=ac.1&scope=x&state=S1')
    expect(matchOAuthCallback(t, 'S1', '/auth/callback?code=ac.1&state=OTRO')).toBeNull()
    expect(matchOAuthCallback(t, 'S1', '/otra?code=1&state=S1')).toBeNull()
    expect(matchOAuthCallback(t, 'S1', '/auth/callback?state=S1')).toBeNull()
    expect(matchOAuthCallback(t, '', '/auth/callback?code=1')).toBe('http://localhost:1455/auth/callback?code=1')
  })

  it('el equipo recoge la vuelta, enseña «Listo» y deja de escuchar', async () => {
    const port = await freePort()
    const target = { host: '127.0.0.1' as const, port, path: '/callback' }
    const got = catchOAuthCallback({ target, state: 'S1', timeoutMs: 5_000, donePage: oauthDonePage('es', 'Cuenta conectada', 'Vuelve'), hosts: ['127.0.0.1'] })
    await new Promise((r) => setTimeout(r, 50))
    const wrong = await fetch(`http://127.0.0.1:${port}/callback?code=x&state=OTRO`)
    expect(wrong.status).toBe(404)
    const ok = await fetch(`http://127.0.0.1:${port}/callback?code=abc&state=S1`)
    expect(ok.status).toBe(200)
    expect(await ok.text()).toContain('Cuenta conectada')
    await expect(got).resolves.toBe(`http://127.0.0.1:${port}/callback?code=abc&state=S1`)
    await new Promise((r) => setTimeout(r, 50))
    await expect(fetch(`http://127.0.0.1:${port}/callback?code=abc&state=S1`)).rejects.toThrow()
  })

  it('si otro programa usa el puerto, lo dice', async () => {
    const port = await freePort()
    const other = createServer().listen(port, '127.0.0.1')
    await new Promise((r) => other.once('listening', r))
    try {
      await expect(catchOAuthCallback({ target: { host: '127.0.0.1', port, path: '/callback' }, state: '', timeoutMs: 2_000, donePage: '', hosts: ['127.0.0.1'] })).rejects.toBeInstanceOf(OAuthPortBusyError)
    } finally {
      other.close()
    }
  })

  it('el espacio pide la vuelta a los equipos que saben recogerla y devuelve la primera', async () => {
    const b = new DeviceBridge()
    // Sin ningún equipo que sepa hacerlo: lo dice enseguida.
    expect(await waitForOAuth({ redirectUri: 'http://localhost:1455/auth/callback', state: 'S1' }, undefined, b)).toEqual({ ok: false, reason: 'sin-equipo' })
    expect(await waitForOAuth({ redirectUri: 'http://localhost:9999/x', state: 'S1' }, undefined, b)).toEqual({ ok: false, reason: 'no-valido' })

    await b.poll('d1', 'PC', [], 10).job
    b.setOAuth('d1', true)
    const result = waitForOAuth({ redirectUri: 'http://localhost:1455/auth/callback', state: 'S1' }, undefined, b)
    const poll = b.poll('d1', 'PC', [], 1_000)
    const job = await poll.job
    expect(isOAuthJob(job)).toBe(true)
    if (!isOAuthJob(job)) return
    expect(job).toMatchObject({ redirectUri: 'http://localhost:1455/auth/callback', state: 'S1' })
    b.reply('d1', job.id, { status: 200 })
    b.reply('d1', job.id, { chunk: '{"url":"http://localhost:1455/auth/callback?code=ok&state=S1"}\n', done: true })
    expect(await result).toEqual({ ok: true, url: 'http://localhost:1455/auth/callback?code=ok&state=S1' })
  })

  it('no acepta del equipo una dirección distinta de la que pidió', async () => {
    const b = new DeviceBridge()
    await b.poll('d1', 'PC', [], 10).job
    b.setOAuth('d1', true)
    const result = waitForOAuth({ redirectUri: 'http://localhost:1455/auth/callback', state: 'S1' }, undefined, b)
    const job = await b.poll('d1', 'PC', [], 1_000).job
    if (!job) throw new Error('sin trabajo')
    b.reply('d1', job.id, { chunk: '{"url":"https://otra.web/robar?code=x"}\n', done: true })
    expect(await result).toEqual({ ok: false, reason: 'fallo' })
  })

  it('mete el guion de kywai justo después de <head>', async () => {
    const src = new PassThrough()
    const out: string[] = []
    const t = src.pipe(injectHelper('<script>X</script>'))
    t.on('data', (c: Buffer) => out.push(c.toString()))
    src.write('<!doctype html><html><he')
    src.end('ad lang="es"><title>p</title></head><body></body></html>')
    await new Promise((r) => t.on('end', r))
    expect(out.join('')).toBe('<!doctype html><html><head lang="es"><script>X</script><title>p</title></head><body></body></html>')
    // Es JavaScript válido y no cierra la etiqueta antes de tiempo.
    const script = panelHelperScript()
    expect(() => new Function(script)).not.toThrow()
    expect(script).not.toMatch(/<\/script/i)
  })

  it('la extensión del navegador también puede recoger la vuelta', async () => {
    const b = new DeviceBridge()
    await b.pollBrowser('e1', 'Chrome', false, 10).job
    b.setOAuth('e1', true)
    expect(b.oauthDevices()).toEqual(['e1'])
  })

  it('código de dispositivo de OpenAI: pide el código, espera y cambia la autorización por las llaves', async () => {
    const calls: { url: string; body: string }[] = []
    let polls = 0
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body ?? '') })
      if (url.endsWith('/deviceauth/usercode')) return new Response(JSON.stringify({ device_auth_id: 'dev_1', user_code: 'ABCD-1234', interval: '1' }))
      if (url.endsWith('/deviceauth/token')) return ++polls < 3 ? new Response('', { status: 403 }) : new Response(JSON.stringify({ authorization_code: 'ac', code_verifier: 'cv' }))
      if (url.endsWith('/oauth/token')) return new Response(JSON.stringify({ access_token: 'at', refresh_token: 'rt', id_token: 'it', expires_in: 3600 }))
      return new Response('', { status: 500 })
    }) as unknown as typeof fetch
    const start = await startDeviceCode(fake)
    expect(start).toEqual({ ok: true, id: 'dev_1', userCode: 'ABCD-1234', interval: 1, verifyUrl: 'https://auth.openai.com/codex/device' })
    expect(JSON.parse(calls[0].body)).toEqual({ client_id: CODEX_CLIENT_ID })
    const got = await waitDeviceCode({ id: 'dev_1', userCode: 'ABCD-1234', interval: 1 }, undefined, fake, async () => {})
    expect(got).toEqual({ ok: true, tokens: { access_token: 'at', refresh_token: 'rt', id_token: 'it', expires_in: 3600 } })
    const exchange = new URLSearchParams(calls[calls.length - 1].body)
    expect(exchange.get('redirect_uri')).toBe('https://auth.openai.com/deviceauth/callback')
    expect(exchange.get('code_verifier')).toBe('cv')
  })

  it('código de dispositivo: dice si la cuenta no lo tiene activado', async () => {
    const off = (async () => new Response('', { status: 404 })) as unknown as typeof fetch
    expect(await startDeviceCode(off)).toEqual({ ok: false, reason: 'desactivado' })
    expect(await waitDeviceCode({ id: 'x y', userCode: 'A' })).toEqual({ ok: false, reason: 'fallo' })
  })
})
