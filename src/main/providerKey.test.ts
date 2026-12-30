import { describe, expect, it } from 'vitest'
import { tryProviderKey } from './providerKey'

type Seen = { url: string; headers: Record<string, string>; redirect?: string }
const server = (answer: (url: string) => [number, unknown], seen: Seen[] = []): typeof fetch =>
  (async (url: string, init?: RequestInit) => {
    seen.push({ url: String(url), headers: init?.headers as Record<string, string>, redirect: init?.redirect })
    const [status, body] = answer(String(url))
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch

describe('comprobar la clave de un proveedor', () => {
  it('cada proveedor recibe la clave como la pide, sin seguir redirecciones', async () => {
    const seen: Seen[] = []
    expect(await tryProviderKey('openai', ' sk-1 ', undefined, server(() => [200, { data: [{ id: 'gpt-5' }] }], seen))).toEqual({ ok: true, models: ['gpt-5'] })
    expect(await tryProviderKey('anthropic', 'a-1', undefined, server(() => [200, { data: [{ id: 'claude' }] }], seen))).toEqual({ ok: true, models: ['claude'] })
    expect(await tryProviderKey('gemini', 'g-1', undefined, server(() => [200, { models: [{ name: 'models/gemini-3' }] }], seen))).toEqual({ ok: true, models: ['gemini-3'] })
    expect(seen.map((x) => new URL(x.url).host)).toEqual(['api.openai.com', 'api.anthropic.com', 'generativelanguage.googleapis.com'])
    expect(seen[0].headers.Authorization).toBe('Bearer sk-1')
    expect(seen[1].headers['x-api-key']).toBe('a-1')
    expect(seen[2].headers['x-goog-api-key']).toBe('g-1')
    // Nunca en la dirección, donde quedaría en registros.
    expect(seen.some((x) => /sk-1|a-1|g-1/.test(x.url))).toBe(false)
    expect(seen.every((x) => x.redirect === 'error')).toBe(true)
  })

  it('con un proveedor conocido ignora la dirección que le pasen', async () => {
    const seen: Seen[] = []
    await tryProviderKey('openai', 'sk-1', 'https://malo.example/v1', server(() => [200, { data: [] }], seen))
    expect(seen[0].url).toBe('https://api.openai.com/v1/models')
  })

  it('OpenRouter: la lista es pública, así que manda su página de la clave', async () => {
    expect(await tryProviderKey('openrouter', 'mala', undefined, server((u) => (u.endsWith('/key') ? [401, {}] : [200, { data: [{ id: 'x' }] }])))).toEqual({ ok: false, reason: 'auth' })
    expect(await tryProviderKey('openrouter', 'buena', undefined, server(() => [200, { data: [{ id: 'x' }] }]))).toEqual({ ok: true, models: ['x'] })
  })

  it('Together contesta la lista suelta', async () => {
    expect(await tryProviderKey('together', 'k', undefined, server(() => [200, [{ id: 'a' }, { id: 'b' }]]))).toEqual({ ok: true, models: ['a', 'b'] })
  })

  it('dice por qué no vale', async () => {
    expect(await tryProviderKey('openai', '', undefined, server(() => [200, {}]))).toEqual({ ok: false, reason: 'auth' })
    expect(await tryProviderKey('gemini', 'g', undefined, server(() => [400, {}]))).toEqual({ ok: false, reason: 'auth' })
    expect(await tryProviderKey('custom', '', '', server(() => [200, {}]))).toEqual({ ok: false, reason: 'bad' })
    expect(await tryProviderKey('nadie', 'k', 'http://h/v1', server(() => [200, {}]))).toEqual({ ok: false, reason: 'bad' })
  })
})
