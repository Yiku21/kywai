import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { LiveVoiceEngine } from '@shared/liveVoice'
import { LiveVoice, geminiCliKey } from './liveVoice'

const KEY = 'AIzaSyTESTKEY-1234567890abcdef'

function setup(opts: { saved?: string | null; env?: NodeJS.ProcessEnv; responses?: Record<string, { status?: number; body: unknown }> } = {}) {
  let saved: string | null = opts.saved ?? null
  const calls: { url: string; init?: RequestInit }[] = []
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const hit = Object.entries(opts.responses ?? {}).find(([k]) => url.includes(k))
    const r = hit?.[1] ?? { status: 404, body: { error: { message: 'no' } } }
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  }) as unknown as typeof fetch
  const home = mkdtempSync(join(tmpdir(), 'voz-'))
  const lv = new LiveVoice({
    savedKey: () => saved,
    saveKey: (k) => (saved = k),
    clearKey: () => (saved = null),
    fetch: fetchFn,
    env: opts.env ?? {},
    now: () => Date.UTC(2026, 10, 17, 6, 0, 0),
    home
  })
  return { lv, calls, saved: () => saved, home }
}

describe('voz en directo (motor)', () => {
  it('sin clave ni nube no se puede hablar', async () => {
    const { lv } = setup()
    expect(await lv.status()).toEqual({ ready: false, source: null, engine: 'own', engines: ['own'] })
    await expect(lv.ticket()).rejects.toThrow(/Falta la clave/)
  })

  it('comprueba la clave con Google antes de guardarla', async () => {
    const bad = setup({ responses: { '/models': { status: 400, body: { error: { message: 'API key not valid' } } } } })
    await expect(bad.lv.connect(KEY)).rejects.toThrow(/API key not valid/)
    expect(bad.saved()).toBeNull()
    await expect(bad.lv.connect('corta')).rejects.toThrow(/no parece/)
    const ok = setup({ responses: { '/models': { body: { models: [] } } } })
    expect(await ok.lv.connect(` ${KEY} `)).toEqual({ ready: true, source: 'own', engine: 'own', engines: ['own'] })
    expect(ok.saved()).toBe(KEY)
    expect((ok.calls[0].init?.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
  })

  it('da un token de un solo uso y la clave no sale en la dirección', async () => {
    const { lv, calls } = setup({ saved: KEY, responses: { auth_tokens: { body: { name: 'auth_tokens/xyz' } } } })
    const t = await lv.ticket()
    expect(t.url).toContain('access_token=auth_tokens%2Fxyz')
    expect(t.url).not.toContain(KEY)
    expect(t.source).toBe('own')
    const body = JSON.parse(String(calls[0].init?.body)) as { uses: number; newSessionExpireTime: string }
    expect(body.uses).toBe(1)
    expect(body.newSessionExpireTime).toBe('2026-11-17T06:02:00.000Z')
  })

  it('usa la clave de Gemini CLI si no hay otra', () => {
    const home = mkdtempSync(join(tmpdir(), 'voz-'))
    mkdirSync(join(home, '.gemini'))
    writeFileSync(join(home, '.gemini', '.env'), `# clave\nGEMINI_API_KEY="${KEY}"\n`)
    expect(geminiCliKey({}, home)).toBe(KEY)
    expect(geminiCliKey({ GEMINI_API_KEY: 'otra-clave' }, home)).toBe('otra-clave')
  })

  it('gastados los minutos del mes, sigue con los de paquete o con créditos', async () => {
    const env = { KYWAI_VOZ_URL: 'https://cuenta.example/api/voz/', KYWAI_VOZ_SECRETO: 's3creto' }
    const con = (body: Record<string, unknown>) => setup({ env, responses: { '/estado': { body } } }).lv.status()
    expect(await con({ usedMinutes: 30, limitMinutes: 30, packMinutes: 58, credits: 0, minutePrice: 5 })).toMatchObject({ ready: true, packMinutes: 58 })
    expect(await con({ usedMinutes: 30, limitMinutes: 30, packMinutes: 0, credits: 5, minutePrice: 5 })).toMatchObject({ ready: true })
    const sin = await con({ usedMinutes: 30, limitMinutes: 30, packMinutes: 0, credits: 4, minutePrice: 5 })
    expect(sin.ready).toBe(false)
    expect(sin.packMinutes).toBeUndefined()
  })

  it('en kywai Cloud el token y el cupo los da el portal', async () => {
    const env = { KYWAI_VOZ_URL: 'https://cuenta.example/api/voz/', KYWAI_VOZ_SECRETO: 's3creto' }
    const { lv, calls } = setup({
      env,
      responses: {
        '/estado': { body: { usedMinutes: 30, limitMinutes: 30 } },
        '/token': { body: { token: 'auth_tokens/nube', model: 'gemini-3.8-live', expiresAt: 1 } },
        '/uso': { body: { ok: true } }
      }
    })
    expect(await lv.status()).toEqual({ ready: false, source: 'cloud', usedMinutes: 30, limitMinutes: 30, engine: 'cloud', engines: ['own', 'cloud'] })
    const t = await lv.ticket()
    expect(t.source).toBe('cloud')
    expect(t.url).toContain('auth_tokens%2Fnube')
    expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe('Bearer s3creto')
    await lv.usage(95)
    expect(calls[2].url).toBe('https://cuenta.example/api/voz/uso')
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({ seconds: 95 })
  })

  it('una conexión que no llegó a abrirse cierra igual su permiso en el portal (19 dic 2026)', async () => {
    // Si no, kywai Cloud lo dejaba abierto y con tres decía «Hay conversaciones de voz sin cerrar» sin haber ninguna.
    const env = { KYWAI_VOZ_URL: 'https://cuenta.example/api/voz/', KYWAI_VOZ_SECRETO: 's3creto' }
    const { lv, calls } = setup({ env, responses: { '/token': { body: { token: 'auth_tokens/nube', model: 'gemini-3.8-live' } }, '/uso': { body: {} } } })
    await lv.usage(0)
    expect(calls).toHaveLength(0)
    await lv.ticket()
    await lv.usage(0)
    expect(calls.map((c) => c.url)).toEqual(['https://cuenta.example/api/voz/token', 'https://cuenta.example/api/voz/uso'])
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ seconds: 1 })
    // Ya cerrado: otro 0 no manda nada más.
    await lv.usage(0)
    expect(calls).toHaveLength(2)
  })

  it('con la clave propia no cuenta minutos del portal', async () => {
    const { lv, calls } = setup({ saved: KEY, env: { KYWAI_VOZ_URL: 'https://x', KYWAI_VOZ_SECRETO: 's' } })
    await lv.usage(60)
    expect(calls).toHaveLength(0)
  })

  it.each(['local', 'groq', 'cloudflare'])('el antiguo motor «%s» ya no existe: quien lo tenía elegido pasa a Gemini', async (old) => {
    const lv = new LiveVoice({
      savedKey: () => KEY,
      saveKey: () => undefined,
      clearKey: () => undefined,
      engine: () => old as unknown as LiveVoiceEngine,
      setEngine: () => undefined,
      fetch: (async () => new Response(JSON.stringify({ name: 'auth_tokens/t' }), { status: 200 })) as unknown as typeof fetch,
      env: {},
      home: mkdtempSync(join(tmpdir(), 'voz-'))
    })
    const st = await lv.status()
    expect(st.engine).toBe('own')
    expect(st.engines).toEqual(['own'])
    await expect(lv.setEngine(old)).rejects.toThrow('no válido')
  })
})

describe('muestras de las voces', () => {
  it('con tu clave las lee Gemini TTS y se guardan para la próxima vez', async () => {
    const pcm = Buffer.from([1, 0, 2, 0]).toString('base64')
    const { lv, calls, home } = setup({ saved: KEY, responses: { 'preview-tts:generateContent': { body: { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm } }] } }] } } } })
    const dir = join(home, 'muestras')
    ;(lv as unknown as { deps: { sampleDir: string } }).deps.sampleDir = dir
    expect(await lv.sample('Puck', 'en')).toEqual({ audio: pcm, rate: 24000 })
    const body = JSON.parse(String(calls[0].init?.body)) as { contents: { parts: { text: string }[] }[]; generationConfig: { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } } } }
    expect(body.contents[0].parts[0].text).toMatch(/^Hi, I'm Puck/)
    expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Puck')
    expect(await lv.sample('Puck', 'en')).toEqual({ audio: pcm, rate: 24000 })
    expect(calls).toHaveLength(1)
  })

  it('en kywai Cloud sin clave la pide al portal; sin nada, dice qué hacer', async () => {
    const { lv, calls } = setup({ env: { KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 's' }, responses: { '/muestra': { body: { audio: 'AAAA', rate: 24000 } } } })
    expect(await lv.sample('Kore', 'es')).toEqual({ audio: 'AAAA', rate: 24000 })
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ voz: 'Kore', idioma: 'es' })
    await expect(setup().lv.sample('Kore', 'es')).rejects.toThrow(/conecta antes tu clave/)
  })
})

describe('voz incluida de kywai Cloud sin activar', () => {
  it('no dice «lista» si el portal aún no tiene la clave de kywai: así sale el aviso con los pasos', async () => {
    const { lv } = setup({ env: { KYWAI_VOZ_URL: 'https://cuenta.test/api/voz', KYWAI_VOZ_SECRETO: 's' }, responses: { '/estado': { body: { usedMinutes: 0, limitMinutes: 60, enabled: false } } } })
    expect(await lv.status()).toMatchObject({ ready: false, source: 'cloud', error: 'La voz incluida aún no está activada' })
  })
})

describe('voz de kywai (17 dic 2026)', () => {
  function kywai(opts: { env?: NodeJS.ProcessEnv; available?: boolean; responses?: Record<string, { status?: number; body: unknown }> } = {}) {
    let engine: LiveVoiceEngine = 'kywai'
    const calls: { url: string; init?: RequestInit }[] = []
    const lv = new LiveVoice({
      savedKey: () => KEY,
      saveKey: () => undefined,
      clearKey: () => undefined,
      engine: () => engine,
      setEngine: (e) => (engine = e),
      bridge: { available: () => opts.available ?? true, issue: () => '/api/voz-kywai?t=PASE' },
      fetch: (async (url: string, init?: RequestInit) => {
        calls.push({ url, init })
        const hit = Object.entries(opts.responses ?? {}).find(([k]) => url.endsWith(k))
        const r = hit?.[1] ?? { status: 404, body: { error: 'no' } }
        return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
      }) as unknown as typeof fetch,
      env: opts.env ?? {},
      now: () => 1000,
      home: mkdtempSync(join(tmpdir(), 'voz-'))
    })
    return { lv, calls, engine: () => engine }
  }
  const CLOUD = { KYWAI_VOZ_URL: 'https://portal/api/voz', KYWAI_VOZ_SECRETO: 's' }

  it('solo se puede elegir donde el espacio tiene el puente', async () => {
    const off = kywai({ available: false })
    expect((await off.lv.status()).engines).toEqual(['own'])
    expect((await off.lv.status()).engine).toBe('own')
    await expect(off.lv.setEngine('kywai')).rejects.toThrow('no está disponible')
    const on = kywai()
    expect(await on.lv.status()).toEqual({ ready: true, source: 'kywai', engine: 'kywai', engines: ['own', 'kywai'] })
    await on.lv.setEngine('own')
    expect(on.engine()).toBe('own')
  })

  it('las tres opciones (17 dic): tu clave, el Gemini de kywai y la voz de kywai, con su precio', async () => {
    const { lv, calls } = kywai({
      env: CLOUD,
      responses: {
        '/estado': { body: { usedMinutes: 0, limitMinutes: 0, credits: 50, minutePrice: 5, propia: { usedMinutes: 0, freeMinutes: 30, minutePrice: 2 } } },
        '/token': { body: { token: 'auth_tokens/nube', model: 'gemini-3.8-live', expiresAt: 1 } }
      }
    })
    const st = await lv.status()
    expect(st.engines).toEqual(['own', 'cloud', 'kywai'])
    expect(st.prices).toEqual({ cloud: 5, kywai: 2 })
    // Con clave guardada pero eligiendo el Gemini de kywai, el pase lo da el portal (y cuenta minutos).
    await lv.setEngine('cloud')
    expect(await lv.status()).toMatchObject({ engine: 'cloud', source: 'cloud', ready: true })
    const t = await lv.ticket()
    expect(t.source).toBe('cloud')
    expect(calls.some((c) => c.url === 'https://portal/api/voz/token')).toBe(true)
    // Con «tu propia clave» elegida, va con la tuya.
    await lv.setEngine('own')
    expect(await lv.status()).toMatchObject({ engine: 'own', source: 'own', ready: true })
  })

  it('«tu propia clave» sin clave guardada pide la clave, aunque haya Gemini de kywai', async () => {
    let engine: LiveVoiceEngine = 'own'
    const lv = new LiveVoice({
      savedKey: () => null,
      saveKey: () => undefined,
      clearKey: () => undefined,
      engine: () => engine,
      setEngine: (e) => (engine = e),
      fetch: (async () => new Response(JSON.stringify({ usedMinutes: 0, limitMinutes: 60 }), { status: 200 })) as unknown as typeof fetch,
      env: CLOUD,
      home: mkdtempSync(join(tmpdir(), 'voz-'))
    })
    expect(await lv.status()).toMatchObject({ engine: 'own', ready: false, source: null })
    await expect(lv.ticket()).rejects.toThrow(/Falta la clave/)
  })

  it('en kywai Cloud enseña los minutos gratis y no deja hablar sin ellos ni créditos', async () => {
    const ok = kywai({ env: CLOUD, responses: { '/estado': { body: { credits: 0, propia: { usedMinutes: 12, freeMinutes: 30, minutePrice: 2 } } } } })
    expect(await ok.lv.status()).toMatchObject({ ready: true, source: 'kywai', kywai: { usedMinutes: 12, freeMinutes: 30, minutePrice: 2, credits: 0 } })
    const spent = kywai({ env: CLOUD, responses: { '/estado': { body: { credits: 1, propia: { usedMinutes: 30, freeMinutes: 30, minutePrice: 2 } } } } })
    expect((await spent.lv.status()).ready).toBe(false)
    const paid = kywai({ env: CLOUD, responses: { '/estado': { body: { credits: 2, propia: { usedMinutes: 30, freeMinutes: 30, minutePrice: 2 } } } } })
    expect((await paid.lv.status()).ready).toBe(true)
  })

  it('el ticket es el puente del espacio (con permiso del portal) y los minutos se apuntan a la voz de kywai', async () => {
    const { lv, calls } = kywai({ env: CLOUD, responses: { '/propia/token': { body: { ok: true } }, '/propia/uso': { body: {} } } })
    const t = await lv.ticket()
    expect(t).toEqual({ url: '/api/voz-kywai?t=PASE', model: 'kywai-voz-propia', expiresAt: 1000 + 120_000, source: 'kywai' })
    expect(calls.map((c) => c.url)).toEqual(['https://portal/api/voz/propia/token'])
    // Aunque haya clave de Gemini guardada, lo hablado con la voz de kywai cuenta en sus minutos.
    await lv.usage(75)
    expect(calls[1].url).toBe('https://portal/api/voz/propia/uso')
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ seconds: 75 })
  })

  it('con minutos de paquete se puede hablar aunque no queden del plan ni créditos', async () => {
    const { lv } = kywai({ env: CLOUD, responses: { '/estado': { body: { credits: 0, propia: { usedMinutes: 30, freeMinutes: 30, packMinutes: 8, minutePrice: 5 } } } } })
    expect(await lv.status()).toMatchObject({ ready: true, kywai: { packMinutes: 8 } })
  })

  it('kywai pocket apunta lo suyo en su cuenta, sea cual sea el motor elegido, y sin portal no corta a nadie', async () => {
    const { lv, calls } = kywai({ env: CLOUD, responses: { '/pocket/estado': { body: { puede: true, minutePrice: 5 } }, '/pocket/uso': { body: { puede: false, freeMinutes: 30, minutePrice: 5 } } } })
    expect(await lv.pocketAccount()).toMatchObject({ puede: true })
    expect(await lv.pocketAccount(12)).toEqual({ puede: false, freeMinutes: 30, minutePrice: 5 })
    expect(calls.map((c) => c.url)).toEqual(['https://portal/api/voz/pocket/estado', 'https://portal/api/voz/pocket/uso'])
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ seconds: 12 })
    const viejo = kywai({ env: CLOUD, responses: { '/pocket/uso': { status: 404, body: {} } } })
    expect(await viejo.lv.pocketAccount(12)).toBeNull()
    expect(await kywai({ env: {}, responses: {} }).lv.pocketAccount(12)).toBeNull()
  })

  it('si el portal no da permiso (sin minutos ni créditos), no se abre', async () => {
    const { lv } = kywai({ env: CLOUD, responses: { '/propia/token': { status: 402, body: { error: 'Has usado los 30 minutos gratis de este mes' } } } })
    await expect(lv.ticket()).rejects.toThrow('30 minutos gratis')
  })
})
