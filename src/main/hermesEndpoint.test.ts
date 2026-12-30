import { describe, expect, it } from 'vitest'
import { fetchEndpointModels, hermesKeyEnv, isKywaiHermesProvider, normalizeBaseUrl, pickHermesModel, pickHermesTiers, upsertHermesFallbacks, upsertHermesProvider } from './hermesEndpoint'
import { parseHermesConfig } from './hermesModels'

describe('normalizeBaseUrl', () => {
  it('deja la dirección como la espera Hermes', () => {
    expect(normalizeBaseUrl('http://127.0.0.1:20128/v1/')).toBe('http://127.0.0.1:20128/v1')
    expect(normalizeBaseUrl('localhost:20128')).toBe('http://localhost:20128/v1')
    expect(normalizeBaseUrl('https://mi.pasarela.com/api/v1/chat/completions')).toBe('https://mi.pasarela.com/api/v1')
    expect(normalizeBaseUrl('https://x.com/v1/models')).toBe('https://x.com/v1')
  })
  it('rechaza lo que no es una dirección web', () => {
    expect(normalizeBaseUrl('')).toBeNull()
    expect(normalizeBaseUrl('ftp://x.com')).toBeNull()
    expect(normalizeBaseUrl('http://usuario:clave@x.com/v1')).toBeNull()
    expect(normalizeBaseUrl('http://x.com/v1?key=1')).toBeNull()
    expect(normalizeBaseUrl('hola mundo')).toBeNull()
    expect(normalizeBaseUrl(42)).toBeNull()
  })
})

describe('upsertHermesProvider', () => {
  it('añade la sección si no existe y Hermes la lee', () => {
    const out = upsertHermesProvider('model:\n  provider: openrouter\n  default: openrouter/free\n', 'omniroute', 'http://127.0.0.1:20128/v1')
    expect(out).toContain('providers:\n  omniroute:\n    base_url: http://127.0.0.1:20128/v1\n    api_key: ${KYWAI_HERMES_KEY}')
    expect(parseHermesConfig(out).named.get('omniroute')).toBe('http://127.0.0.1:20128/v1')
    expect(out).toContain('  provider: openrouter')
  })
  it('reescribe solo su bloque y deja los demás proveedores', () => {
    const yaml = 'providers:\n  omnirouter:\n    base_url: http://localhost:20128/v1\n    api_key: sk-mio\n  kywai-propio:\n    base_url: http://viejo/v1\n    api_key: ${KYWAI_HERMES_KEY}\nmodel:\n  provider: omnirouter\n'
    const out = upsertHermesProvider(yaml, 'kywai-propio', 'https://nuevo.com/v1')
    expect(out).toContain('  omnirouter:\n    base_url: http://localhost:20128/v1\n    api_key: sk-mio')
    expect(out).toContain('  kywai-propio:\n    base_url: https://nuevo.com/v1\n    api_key: ${KYWAI_HERMES_KEY}\nmodel:')
    expect(out).not.toContain('http://viejo/v1')
  })
  it('en un Hermes sin configurar (espacio nuevo) añade también «model:», que sin ella no arranca', () => {
    const out = upsertHermesProvider('', 'omniroute', 'http://127.0.0.1:20128/v1', 'cc/claude-sonnet-5-5')
    expect(out).toContain('providers:\n  omniroute:\n    base_url: http://127.0.0.1:20128/v1')
    expect(out).toContain('model:\n  provider: omniroute\n  default: cc/claude-sonnet-5-5\n')
    expect(upsertHermesProvider('', 'omniroute', 'http://b/v1')).toContain('  default: auto/smart')
    // Si ya tiene «model:», no se toca.
    expect(upsertHermesProvider('model:\n  provider: nous\n', 'omniroute', 'http://b/v1').match(/^model:/gm)).toHaveLength(1)
  })
  it('añade el bloque a una sección que ya tiene otros', () => {
    const out = upsertHermesProvider('providers:\n  otro:\n    base_url: http://a/v1\n', 'omniroute', 'http://b/v1')
    const named = parseHermesConfig(out).named
    expect(named.get('otro')).toBe('http://a/v1')
    expect(named.get('omniroute')).toBe('http://b/v1')
  })
})

describe('proveedores de kywai', () => {
  it('sabe qué variable lleva la clave', () => {
    expect(isKywaiHermesProvider('omniroute')).toBe(true)
    expect(isKywaiHermesProvider('omnirouter')).toBe(false)
    expect(hermesKeyEnv('kywai-propio')).toBe('KYWAI_HERMES_KEY')
    expect(hermesKeyEnv('openrouter')).toBe('OPENROUTER_API_KEY')
    expect(hermesKeyEnv('nous')).toBeNull()
  })
  it('empieza con el modelo automático de la pasarela', () => {
    expect(pickHermesModel(['claude/opus', 'auto/smart'])).toBe('auto/smart')
    expect(pickHermesModel(['x/y', 'auto/best-coding'])).toBe('auto/best-coding')
    expect(pickHermesModel(['x/y'])).toBe('x/y')
    expect(pickHermesModel([])).toBe('')
  })
})

describe('fetchEndpointModels', () => {
  const answer = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  it('lee la lista de modelos con la clave', async () => {
    let auth = ''
    const f = (async (_u: string, init: RequestInit) => {
      auth = (init.headers as Record<string, string>).Authorization
      return new Response(JSON.stringify({ data: [{ id: 'auto/smart' }, { id: 'claude/opus' }, { id: 'auto/smart' }, { nada: 1 }] }))
    }) as unknown as typeof fetch
    expect(await fetchEndpointModels('http://x/v1', 'sk-1', 1000, f)).toEqual({ ok: true, models: ['auto/smart', 'claude/opus'] })
    expect(auth).toBe('Bearer sk-1')
  })
  it('distingue clave mala, apagado y respuesta rara', async () => {
    expect(await fetchEndpointModels('http://x/v1', 'k', 1000, answer(401, {}))).toEqual({ ok: false, reason: 'auth' })
    expect(await fetchEndpointModels('http://x/v1', 'k', 1000, answer(500, {}))).toEqual({ ok: false, reason: 'bad' })
    expect(await fetchEndpointModels('http://x/v1', 'k', 1000, answer(200, { data: [] }))).toEqual({ ok: false, reason: 'empty' })
    const down = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch
    expect(await fetchEndpointModels('http://x/v1', 'k', 1000, down)).toEqual({ ok: false, reason: 'offline' })
  })
})

describe('pickHermesTiers', () => {
  it('elige el mejor de cada dificultad entre los proveedores de OmniRoute', () => {
    const models = ['auto/smart', 'cc/claude-opus-4-1', 'cc/claude-opus-4-5', 'cc/claude-sonnet-4-5', 'cc/claude-haiku-4-5', 'gc/gemini-2.5-flash-lite', 'gc/gemini-3-pro-preview', 'openai/text-embedding-3-large']
    expect(pickHermesTiers(models)).toEqual({ standard: 'cc/claude-sonnet-4-5', strong: 'cc/claude-opus-4-5', light: 'cc/claude-haiku-4-5' })
  })
  it('con modelos de OpenAI y Gemini', () => {
    expect(pickHermesTiers(['cx/gpt-5.5', 'cx/gpt-5.5-mini', 'cx/gpt-5.1', 'gc/gemini-3.5-flash'])).toEqual({ standard: 'cx/gpt-5.5', light: 'gc/gemini-3.5-flash' })
  })
  it('si no reconoce nada, se queda con el automático', () => {
    expect(pickHermesTiers(['auto/smart', 'x/raro'])).toEqual({ standard: 'auto/smart' })
  })
})

describe('cadena de respaldo de Hermes (fallback_providers)', () => {
  const yaml = 'model:\n  provider: openai-codex\nproviders:\n  omniroute:\n    base_url: http://127.0.0.1:20128/v1\n'
  it('añade la cadena al final sin tocar lo demás', () => {
    const out = upsertHermesFallbacks(yaml, [{ provider: 'anthropic', model: 'claude-sonnet-5' }, { provider: 'openrouter', model: 'openrouter/free' }])
    expect(out).toBe(yaml + 'fallback_providers:\n  - provider: anthropic\n    model: claude-sonnet-5\n  - provider: openrouter\n    model: openrouter/free\n')
  })
  it('la reescribe si ya estaba y la quita si no queda ninguna', () => {
    const once = upsertHermesFallbacks(yaml, [{ provider: 'anthropic', model: 'claude-sonnet-5' }])
    const twice = upsertHermesFallbacks(once, [{ provider: 'openrouter', model: 'openrouter/free' }])
    expect(twice).toBe(yaml + 'fallback_providers:\n  - provider: openrouter\n    model: openrouter/free\n')
    expect(upsertHermesFallbacks(twice, [])).toBe(yaml)
    const middle = 'fallback_providers:\n  - provider: x\n    model: y\nmodel:\n  provider: nous\n'
    expect(upsertHermesFallbacks(middle, [])).toBe('model:\n  provider: nous\n')
  })
  it('no escribe entradas raras', () => {
    expect(upsertHermesFallbacks('', [{ provider: 'mal: x', model: 'a' }, { provider: 'openrouter', model: 'b\nc' }])).toBe('')
  })
})
