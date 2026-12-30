import { describe, expect, it } from 'vitest'
import { modelFacts } from './modelCatalog'

describe('modelFacts', () => {
  it('reconoce DeepSeek-V4.1-Flash por su nombre de la API y por el de Aider', () => {
    expect(modelFacts('deepseek-flash')?.label).toBe('DeepSeek-V4.1-Flash')
    expect(modelFacts('deepseek/deepseek-flash')?.label).toBe('DeepSeek-V4.1-Flash')
  })
  it('reconoce Qwen3.8 27B de Ollama', () => {
    expect(modelFacts('qwen3.8:27b')?.label).toBe('Qwen3.8 27B')
    expect(modelFacts('qwen3.8:27b-q4')?.cost).toBe('gratis')
  })
})
