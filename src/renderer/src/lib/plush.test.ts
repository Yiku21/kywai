import { describe, expect, it } from 'vitest'
import { PLUSH, plushFor, plushImage } from './plush'

describe('plushFor', () => {
  it('el Agente kywai lleva su propio peluche, lo llamen como lo llamen', () => {
    expect(plushFor({ id: 'kywai', name: 'Agente kywai', provider: 'kywai' })).toEqual({ key: 'kywai' })
    expect(plushFor({ id: 'a1', name: 'Mi ayudante', provider: 'kywai', color: '#123456' })).toEqual({ key: 'kywai' })
    expect(PLUSH.kywai).toBeDefined()
    expect(plushImage('kywai')).toBeTruthy()
    expect(plushImage('kywai', 32)).toBeTruthy()
  })

  it('Hermes tiene un robot distinto de la mascota verde a los dos tamaños, incluso si cambia de nombre', () => {
    for (const size of [32, 384]) {
      expect(plushImage('hermes', size)).toBeTruthy()
      expect(plushImage('cotorra', size)).toBeTruthy()
      expect(plushImage('hermes', size)).not.toBe(plushImage('cotorra', size))
    }
    expect(plushFor({ name: 'Mi Hermes local', provider: 'hermes' })).toEqual({ key: 'hermes' })
    expect(plushFor({ name: 'Hermes', provider: 'hermes', isSubagent: true })).toEqual({ key: 'becario' })
    expect(plushFor({ id: 'hermes', name: 'kywai', provider: 'hermes' })).toEqual({ key: 'hermes' })
    expect(plushFor({ id: 'claude', name: 'Claude', provider: 'claude' })).toEqual({ key: 'claude' })
  })

  it('los agentes del catálogo que salían con logo tienen su peluche (3 dic 2026)', () => {
    const cases: Array<[string, string, string]> = [['opencode', 'OpenCode', 'opencode'], ['gptme', 'gptme', 'gptme'], ['cline', 'Cline', 'cline'],
      ['crush', 'Crush', 'crush'], ['continue', 'Continue', 'continue'], ['droid', 'Factory Droid', 'droid'],
      ['mistral-vibe', 'Mistral Vibe', 'mistral'], ['qwen-code', 'Qwen Code', 'qwen']]
    for (const [id, name, key] of cases) {
      expect(plushFor({ id, name, provider: 'custom' as never }), name).toEqual({ key })
      expect(PLUSH[key], key).toBeDefined()
      expect(plushImage(key), key).toBeTruthy()
    }
    expect(plushFor({ id: 'nvidia', name: 'NVIDIA', provider: 'custom' as never })).toEqual({ key: 'nvidia' })
  })
})
