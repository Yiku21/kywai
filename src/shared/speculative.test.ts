import { describe, expect, it } from 'vitest'
import { modelFamily, pickDraftModel, suggestedDraft } from './speculative'

describe('turbo local (decodificación especulativa)', () => {
  it('reconoce la familia sin tamaño ni cuantización', () => {
    expect(modelFamily('qwen/qwen3-14b')).toBe('qwen3')
    expect(modelFamily('qwen3-0.6b@q8_0')).toBe('qwen3')
    expect(modelFamily('qwen2.5-coder-7b-instruct')).toBe('qwen2.5-coder')
    expect(modelFamily('qwen2.5-7b-instruct')).toBe('qwen2.5')
    expect(modelFamily('meta-llama-3.1-8b-instruct')).toBe('llama-3')
    expect(modelFamily('llama-3.2-1b-instruct')).toBe('llama-3')
    expect(modelFamily('google/gemma-3-12b-it')).toBe('gemma-3')
    expect(modelFamily('text-embedding-nomic-embed-text-v1.5')).toBeNull()
    expect(modelFamily('qwen2.5-vl-7b-instruct')).toBeNull()
    expect(modelFamily('mistral-7b')).toBeNull()
  })

  it('elige un borrador pequeño de la misma familia, cercano a 1B', () => {
    const have = ['qwen/qwen3-14b', 'qwen3-0.6b', 'qwen3-1.7b', 'qwen3-4b', 'llama-3.2-1b-instruct', 'gemma-3-1b-it']
    expect(pickDraftModel('qwen/qwen3-14b', have)).toBe('qwen3-0.6b')
    expect(pickDraftModel('qwen/qwen3-14b', ['qwen3-1.7b', 'qwen3-4b'])).toBe('qwen3-1.7b')
    expect(pickDraftModel('qwen/qwen3-14b', ['qwen/qwen3-14b', 'qwen3-0.6b'])).toBe('qwen3-0.6b')
    expect(pickDraftModel('meta-llama-3.1-8b-instruct', have)).toBe('llama-3.2-1b-instruct')
  })

  it('no hay turbo con modelos pequeños, de otra familia o sin borrador', () => {
    expect(pickDraftModel('qwen3-4b', ['qwen3-0.6b'])).toBeNull()
    expect(pickDraftModel('qwen/qwen3-14b', ['gemma-3-1b-it'])).toBeNull()
    expect(pickDraftModel('qwen/qwen3-14b', ['qwen3-8b'])).toBeNull()
    expect(pickDraftModel('mistral-small-24b', ['qwen3-0.6b'])).toBeNull()
  })

  it('sugiere qué borrador bajar', () => {
    expect(suggestedDraft('qwen/qwen3-14b')).toBe('qwen3-0.6b')
    expect(suggestedDraft('gemma-3-12b-it')).toBe('gemma-3-1b-it')
    expect(suggestedDraft('qwen3-4b')).toBeNull()
  })
})
