import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { LOCAL_KEY, endpointModels, withEndpoint, withoutEndpoint } from './agentEndpoint'

const reply = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

describe('endpointModels', () => {
  it('lee la lista de modelos y manda la clave', async () => {
    let auth = ''
    const fetcher = (async (_url: string, init?: RequestInit) => {
      auth = (init?.headers as Record<string, string>).Authorization ?? ''
      return new Response(JSON.stringify({ data: [{ id: 'a' }, { id: 'b' }, { id: 'a' }] }), { status: 200 })
    }) as unknown as typeof fetch
    expect(await endpointModels('http://h/v1', 'sk-1', 1000, fetcher)).toEqual({ ok: true, models: ['a', 'b'] })
    expect(auth).toBe('Bearer sk-1')
  })
  it('dice por qué no vale', async () => {
    expect(await endpointModels('nada', '', 1000, reply(200, {}))).toEqual({ ok: false, reason: 'bad' })
    expect(await endpointModels('http://h/v1', '', 1000, reply(401, {}))).toEqual({ ok: false, reason: 'auth' })
    expect(await endpointModels('http://h/v1', '', 1000, reply(200, { data: [] }))).toEqual({ ok: false, reason: 'empty' })
    expect(await endpointModels('http://h/v1', '', 1000, reply(502, {}))).toEqual({ ok: false, reason: 'offline' })
    const down = (async () => {
      throw new Error('ECONNREFUSED')
    }) as unknown as typeof fetch
    expect(await endpointModels('http://h/v1', '', 1000, down)).toEqual({ ok: false, reason: 'offline' })
  })
})

describe('withEndpoint / withoutEndpoint', () => {
  const goose = {
    id: 'goose', name: 'Goose', provider: 'cli', model: 'nvidia/x:free',
    cli: { command: 'goose', presetId: 'goose', env: { GOOSE_MODE: 'auto', GOOSE_PROVIDER: 'openrouter' }, apiKey: { env: 'OPENROUTER_API_KEY', label: 'OpenRouter', url: '' } }
  } as unknown as AgentConfig

  it('con clave: la lee de OPENAI_API_KEY y deja su entorno', () => {
    const a = withEndpoint(goose, 'goose', 'http://127.0.0.1:20128', 'auto/smart', true)
    expect(a.cli?.endpoint).toBe('http://127.0.0.1:20128/v1')
    expect(a.cli?.apiKey?.env).toBe('OPENAI_API_KEY')
    expect(a.cli?.env).toMatchObject({ GOOSE_MODE: 'auto', GOOSE_PROVIDER: 'openai', OPENAI_HOST: 'http://127.0.0.1:20128', OPENAI_BASE_PATH: 'v1/chat/completions' })
    expect(a.cli?.env?.OPENAI_API_KEY).toBeUndefined()
    expect(a.model).toBe('auto/smart')
  })

  it('sin clave (Ollama): una clave de relleno para que el programa arranque', () => {
    const a = withEndpoint(goose, 'goose', 'http://127.0.0.1:11434/v1', 'llama3', false)
    expect(a.cli?.apiKey).toBeUndefined()
    expect(a.cli?.env?.OPENAI_API_KEY).toBe(LOCAL_KEY)
  })

  it('al quitarla vuelve a su forma normal', () => {
    const back = withoutEndpoint(withEndpoint(goose, 'goose', 'http://h/v1', 'm', false))
    expect(back.cli?.endpoint).toBeUndefined()
    expect(back.cli?.env).toEqual({ GOOSE_MODE: 'auto', GOOSE_DISABLE_KEYRING: '1' })
    expect(back.model).toBe('')
    expect(withoutEndpoint(goose)).toBe(goose)
  })
})
