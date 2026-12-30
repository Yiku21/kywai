import { describe, expect, it } from 'vitest'
import { endpointAgent, endpointSetup, normalizeEndpoint, pickEndpointModel } from './agentEndpoint'

describe('«Otra dirección» de los agentes de terminal', () => {
  it('solo Aider, Qwen Code, Goose y gptme', () => {
    for (const id of ['aider', 'qwen-code', 'goose', 'gptme']) expect(endpointAgent(id)).toBe(true)
    expect(endpointAgent('claude')).toBe(false)
    expect(endpointAgent('hermes')).toBe(false)
  })

  it('limpia la dirección', () => {
    expect(normalizeEndpoint('http://127.0.0.1:20128')).toBe('http://127.0.0.1:20128/v1')
    expect(normalizeEndpoint(' https://openrouter.ai/api/v1/ ')).toBe('https://openrouter.ai/api/v1')
    expect(normalizeEndpoint('http://localhost:11434/v1/chat/completions')).toBe('http://localhost:11434/v1')
    expect(normalizeEndpoint('http://x:1/v1/models')).toBe('http://x:1/v1')
    expect(normalizeEndpoint('ftp://x/v1')).toBeNull()
    expect(normalizeEndpoint('http://user:pass@x/v1')).toBeNull()
    expect(normalizeEndpoint('http://x/v1?k=1')).toBeNull()
    expect(normalizeEndpoint('no es una dirección')).toBeNull()
  })

  // Lo mismo que se probó con cada programa real contra un servidor compatible con OpenAI (respondieron los cuatro).
  it('cada programa recibe la dirección y el modelo como los lee', () => {
    expect(endpointSetup('qwen-code', 'http://127.0.0.1:20128/v1', 'auto/smart')).toEqual({
      keyEnv: 'OPENAI_API_KEY', env: { OPENAI_BASE_URL: 'http://127.0.0.1:20128/v1', OPENAI_MODEL: 'auto/smart' }, model: 'auto/smart'
    })
    expect(endpointSetup('aider', 'http://h/v1', 'm')).toMatchObject({ env: { OPENAI_API_BASE: 'http://h/v1' }, model: 'openai/m' })
    expect(endpointSetup('gptme', 'http://h/v1', 'm')).toMatchObject({ env: { OPENAI_BASE_URL: 'http://h/v1' }, model: 'local/m' })
    expect(endpointSetup('goose', 'https://openrouter.ai/api/v1', 'm')).toMatchObject({
      env: { GOOSE_PROVIDER: 'openai', OPENAI_HOST: 'https://openrouter.ai', OPENAI_BASE_PATH: 'api/v1/chat/completions' },
      model: 'm'
    })
    expect(endpointSetup('claude', 'http://h/v1', 'm')).toBeNull()
    expect(endpointSetup('aider', 'http://h/v1', ' ')).toBeNull()
  })

  it('elige el modelo automático si lo hay', () => {
    expect(pickEndpointModel(['a', 'auto/smart', 'b'])).toBe('auto/smart')
    expect(pickEndpointModel(['x', 'openrouter/auto'])).toBe('openrouter/auto')
    expect(pickEndpointModel(['x', 'y'])).toBe('x')
    expect(pickEndpointModel([])).toBe('')
  })
})
