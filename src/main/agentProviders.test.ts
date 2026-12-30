import { beforeEach, describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { MAX_PROVIDERS, cleanProviders, plainModel, providerName, providersOf } from '@shared/agentProviders'
import { LOCAL_KEY, withEndpoint } from './agentEndpoint'
import { changeProvider, connectProvider, forgetProviders, keepProviders, providerKeyFor, reserveOf, type KeyStore } from './agentProviders'

const GROQ = 'https://api.groq.com/openai/v1'
const DEEPSEEK = 'https://api.deepseek.com/v1'
const OPENROUTER = 'https://openrouter.ai/api/v1'
const OLLAMA = 'http://127.0.0.1:11434/v1'

let saved: Map<string, string>
let keys: KeyStore
beforeEach(() => {
  saved = new Map()
  keys = { get: (id) => saved.get(id) ?? null, set: (id, k) => void saved.set(id, k), clear: (id) => void saved.delete(id) }
})

const agent = (presetId = 'aider'): AgentConfig => ({ id: 'a1', name: 'Aider', provider: 'cli', enabled: true, model: '', cli: { presetId, command: presetId, args: [], env: { OTRA: 'x' } } }) as unknown as AgentConfig
const two = (presetId = 'aider'): AgentConfig => {
  const one = connectProvider(agent(presetId), 'a1', { base: GROQ, key: 'clave-groq', model: 'llama' }, keys)
  return changeProvider(one, 'a1', { do: 'add', base: DEEPSEEK, key: 'clave-deepseek', model: 'deepseek-chat' }, keys)
}

describe('cambiar de proveedor', () => {
  it('añadir no cambia el que está en uso; usar lo cambia con su clave y su modelo', () => {
    const a = two()
    expect(a.cli?.endpoint).toBe(GROQ)
    expect(saved.get('a1')).toBe('clave-groq')
    const b = changeProvider(a, 'a1', { do: 'use', base: DEEPSEEK }, keys)
    expect(b.cli?.endpoint).toBe(DEEPSEEK)
    expect(b.model).toBe('openai/deepseek-chat')
    expect(b.cli?.env).toEqual({ OTRA: 'x', OPENAI_API_BASE: DEEPSEEK })
    expect(saved.get('a1')).toBe('clave-deepseek')
    expect(providersOf(b).map((p) => p.base)).toEqual([DEEPSEEK, GROQ])
    // Y de vuelta, sin pegar nada.
    const c = changeProvider(b, 'a1', { do: 'use', base: GROQ }, keys)
    expect([c.model, saved.get('a1')]).toEqual(['openai/llama', 'clave-groq'])
  })

  it('recuerda el modelo y los niveles que tenía cada proveedor', () => {
    const a = { ...two(), model: 'openai/llama-grande', strongModel: 'openai/fuerte', strongModelLabel: 'Fuerte' }
    const b = changeProvider(a, 'a1', { do: 'use', base: DEEPSEEK }, keys)
    expect(b.strongModel).toBeUndefined()
    const c = changeProvider(b, 'a1', { do: 'use', base: GROQ }, keys)
    expect([c.model, c.strongModel, c.strongModelLabel]).toEqual(['openai/llama-grande', 'openai/fuerte', 'Fuerte'])
  })

  it('un agente de antes de la lista conserva su dirección y su clave', () => {
    const old = withEndpoint(agent(), 'aider', GROQ, 'llama', true)
    saved.set('a1', 'clave-groq')
    const a = changeProvider(old, 'a1', { do: 'add', base: DEEPSEEK, key: 'clave-deepseek', model: 'm' }, keys)
    const b = changeProvider(changeProvider(a, 'a1', { do: 'use', base: DEEPSEEK }, keys), 'a1', { do: 'use', base: GROQ }, keys)
    expect(saved.get('a1')).toBe('clave-groq')
    expect(b.model).toBe('openai/llama')
  })

  it('la clave de OpenRouter de su ficha no se pierde al cambiar', () => {
    saved.set('a1', 'sk-or-123456')
    const a = connectProvider({ ...agent(), model: 'openrouter/qwen/qwen4' }, 'a1', { base: GROQ, key: 'clave-groq', model: 'llama' }, keys)
    expect(providersOf(a).map((p) => [p.base, p.model])).toEqual([[GROQ, 'llama'], [OPENROUTER, 'qwen/qwen4']])
    expect(providerKeyFor(a, 'a1', OPENROUTER, keys)).toBe('sk-or-123456')
  })

  it('un proveedor sin clave deja al agente sin la del anterior', () => {
    const a = changeProvider(two(), 'a1', { do: 'add', base: OLLAMA, key: '', model: 'qwen4:8b' }, keys)
    const b = changeProvider(a, 'a1', { do: 'use', base: OLLAMA }, keys)
    expect(saved.has('a1')).toBe(false)
    expect(b.cli?.apiKey).toBeUndefined()
    expect(b.cli?.env?.OPENAI_API_KEY).toBe(LOCAL_KEY)
  })

  it('la clave guardada solo vale para su dirección', () => {
    const a = two()
    expect(providerKeyFor(a, 'a1', DEEPSEEK, keys)).toBe('clave-deepseek')
    expect(providerKeyFor(a, 'a1', 'https://otro.example/v1', keys)).toBe('')
  })

  it('ordena, quita (nunca el que está en uso) y olvida las claves', () => {
    let a = changeProvider(two(), 'a1', { do: 'add', base: OLLAMA, key: '', model: 'q' }, keys)
    a = changeProvider(a, 'a1', { do: 'move', base: OLLAMA, by: -1 }, keys)
    expect(providersOf(a).map((p) => p.base)).toEqual([GROQ, OLLAMA, DEEPSEEK])
    a = changeProvider(a, 'a1', { do: 'move', base: OLLAMA, by: -1 }, keys)
    expect(providersOf(a)[0]!.base).toBe(GROQ)
    expect(() => changeProvider(a, 'a1', { do: 'remove', base: GROQ }, keys)).toThrow()
    a = changeProvider(a, 'a1', { do: 'remove', base: DEEPSEEK }, keys)
    expect([...saved.values()]).not.toContain('clave-deepseek')
    forgetProviders(a, 'a1', keys)
    expect([...saved.keys()]).toEqual(['a1'])
  })

  it('no acepta datos malos ni más de los que caben', () => {
    const a = two()
    expect(() => changeProvider(a, 'a1', { do: 'add', base: 'nada', key: '', model: 'm' }, keys)).toThrow()
    expect(() => changeProvider(a, 'a1', { do: 'use', base: 'https://otro.example/v1' }, keys)).toThrow()
    expect(() => changeProvider({ ...a, isSubagent: true }, 'a1', { do: 'use', base: DEEPSEEK }, keys)).toThrow()
    let full = a
    for (let i = 2; i < MAX_PROVIDERS; i++) full = changeProvider(full, 'a1', { do: 'add', base: `https://h${i}.example/v1`, key: '', model: 'm' }, keys)
    expect(() => changeProvider(full, 'a1', { do: 'add', base: 'https://uno-mas.example/v1', key: '', model: 'm' }, keys)).toThrow()
  })

  it('al volver a su cuenta, el que usaba se queda guardado con su clave', () => {
    const old = withEndpoint(agent(), 'aider', GROQ, 'llama', true)
    saved.set('a1', 'clave-groq')
    expect(keepProviders(old, 'a1', keys)).toEqual([{ base: GROQ, model: 'llama', hasKey: true }])
    expect(saved.get('a1|' + GROQ)).toBe('clave-groq')
  })
})

describe('reserva', () => {
  it('va por orden, cada uno con su clave, sin los que se quitaron de la reserva', () => {
    let a = changeProvider(two(), 'a1', { do: 'add', base: OLLAMA, key: '', model: 'q' }, keys)
    expect(reserveOf(a, 'a1', keys).map((r) => [r.base, r.secrets, r.agent.model])).toEqual([
      [DEEPSEEK, { OPENAI_API_KEY: 'clave-deepseek' }, 'openai/deepseek-chat'],
      [OLLAMA, { OPENAI_API_KEY: LOCAL_KEY }, 'openai/q']
    ])
    a = changeProvider(a, 'a1', { do: 'reserve', base: DEEPSEEK, on: false }, keys)
    expect(reserveOf(a, 'a1', keys).map((r) => r.base)).toEqual([OLLAMA])
    expect(reserveOf(agent(), 'a1', keys)).toEqual([])
  })
})

describe('lo que se guarda en config.json', () => {
  it('limpia lo que no vale y no deja pasar claves', () => {
    const out = cleanProviders([{ base: GROQ, model: 'm', hasKey: true, key: 'secreta', manual: true }, { base: GROQ + '/', model: 'otro' }, { base: 'ftp://x', model: 'm' }, null, { base: DEEPSEEK }])
    expect(out).toEqual([{ base: GROQ, model: 'm', hasKey: true, manual: true }])
    expect(cleanProviders('x')).toBeUndefined()
  })
  it('nombres y modelos', () => {
    expect([providerName(GROQ), providerName(OLLAMA), providerName('https://ia.example/v1')]).toEqual(['Groq', 'Ollama', 'ia.example'])
    expect([plainModel('gptme', GROQ, 'local/m'), plainModel('goose', GROQ, 'openai/m')]).toEqual(['m', 'openai/m'])
  })
})
