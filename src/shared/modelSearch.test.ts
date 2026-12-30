import { expect, it } from 'vitest'
import { parseFoundModels } from './modelSearch'

it('lee los modelos de Hugging Face y descarta lo que Ollama no puede bajar', () => {
  const r = parseFoundModels([
    { id: 'unsloth/Qwen3-8B-GGUF', downloads: 1200, gated: false, gguf: { total: 8_190_735_360 } },
    { id: 'meta/Llama-GGUF', downloads: 5, gated: 'manual' },
    { id: 'sin-barra' },
    { id: 'alguien/Modelo_GGUF' },
    null
  ])
  expect(r).toEqual([
    { id: 'hf.co/unsloth/Qwen3-8B-GGUF:Q4_K_M', name: 'Qwen3 8B', owner: 'unsloth', downloads: 1200, sizeGB: 4.9, needGB: 6.4 },
    { id: 'hf.co/alguien/Modelo_GGUF:Q4_K_M', name: 'Modelo', owner: 'alguien', downloads: 0 }
  ])
  expect(parseFoundModels({ error: 'x' })).toEqual([])
})
