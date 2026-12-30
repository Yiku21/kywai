import { describe, expect, it } from 'vitest'
import { AGENT_KEYS, deviceKey, withDeviceKey } from './agentKeys'
import { catalogEntry } from './agentCatalog'

describe('claves de API de la tabla común (app y nube)', () => {
  it('Goose con OpenRouter: pone la clave, su proveedor y el modelo gratis, y al quitarla lo deja como estaba', () => {
    type Agent = { model: string; cli: { env?: Record<string, string>; apiKey?: { env: string; label: string; url: string } } }
    const goose: Agent = { model: '', cli: { env: { NO_COLOR: '1' } } }
    const on = withDeviceKey(goose, AGENT_KEYS.goose, true)
    expect(on.cli.apiKey?.env).toBe('OPENROUTER_API_KEY')
    expect(on.cli.env).toMatchObject({ NO_COLOR: '1', GOOSE_PROVIDER: 'openrouter' })
    expect(on.model).toBe(AGENT_KEYS.goose.model)
    const off = withDeviceKey(on, AGENT_KEYS.goose, false)
    expect(off.cli.apiKey).toBeUndefined()
    expect(off.cli.env).toEqual({ NO_COLOR: '1' })
    expect(off.model).toBe('')
  })
  it('no cambia el modelo que la persona ya eligió', () => {
    const qwen: { model: string; cli: { env?: Record<string, string> } } = { model: 'qwen/otro', cli: {} }
    expect(withDeviceKey(qwen, AGENT_KEYS['qwen-code'], true).model).toBe('qwen/otro')
    expect(withDeviceKey(qwen, AGENT_KEYS['qwen-code'], false).model).toBe('qwen/otro')
  })
  it('en la app: Rovo Dev entra con su propio inicio de sesión y Aider acepta la de OpenRouter', () => {
    expect(deviceKey('rovodev')).toBeUndefined()
    expect(deviceKey('aider')?.env).toBe('OPENROUTER_API_KEY')
    expect(deviceKey('cursor')?.env).toBe('CURSOR_API_KEY')
  })
  it('cada clave de la tabla es de un agente de terminal del catálogo que no trae otra en su ficha', () => {
    for (const id of Object.keys(AGENT_KEYS)) {
      const entry = catalogEntry(id)
      expect(entry?.kind, id).toBe('cli')
      expect(entry?.cli?.apiKey, id).toBeUndefined()
    }
  })
})
