import { describe, expect, it } from 'vitest'
import { AIRLLM_URL, choiceUrl, LOCAL_CHOICES, recommendLocalEngine, STRATA_URL } from './localEngines'

const st = (engine: 'ollama' | 'lmstudio' | 'colibri', installed: boolean, running: boolean, models = 0) => ({
  engine,
  installed,
  running,
  models: Array.from({ length: models }, (_, i) => ({ id: `m${i}`, label: `m${i}` }))
})

describe('elegir el programa del modelo local', () => {
  it('ofrece Ollama, LM Studio, Strata, Colibri y AirLLM', () => {
    expect(LOCAL_CHOICES).toEqual(['ollama', 'lmstudio', 'strata', 'colibri', 'airllm'])
  })

  it('Strata y AirLLM van por la dirección de Colibri, apuntada a su servidor', () => {
    expect(choiceUrl('strata')).toBe(STRATA_URL)
    expect(STRATA_URL).toBe('http://127.0.0.1:8080')
    expect(choiceUrl('airllm')).toBe(AIRLLM_URL)
    expect(choiceUrl('ollama')).toBeNull()
  })

  it('sin nada en el equipo recomienda Ollama, que kywai deja listo de principio a fin', () => {
    expect(recommendLocalEngine([st('ollama', false, false), st('lmstudio', false, false), st('colibri', false, false)])).toEqual({ engine: 'ollama', reason: 'simple' })
    expect(recommendLocalEngine()).toEqual({ engine: 'ollama', reason: 'simple' })
  })

  it('recomienda el que ya funciona con modelos y, si no, el que ya está instalado', () => {
    expect(recommendLocalEngine([st('ollama', true, true, 0), st('lmstudio', true, true, 2)])).toEqual({ engine: 'lmstudio', reason: 'ready' })
    expect(recommendLocalEngine([st('ollama', false, false), st('lmstudio', true, false)])).toEqual({ engine: 'lmstudio', reason: 'installed' })
  })

  it('Colibri solo se recomienda si ya está instalado', () => {
    expect(recommendLocalEngine([st('colibri', false, false), st('ollama', false, false)]).engine).toBe('ollama')
  })
})
