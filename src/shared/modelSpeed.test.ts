import { describe, expect, it } from 'vitest'
import { ADVISOR_MODELS, type HardwareGpu, type HardwareInfo } from './modelAdvisor'
import { estimateSpeed } from './modelSpeed'

const pc = (gpu: HardwareGpu): HardwareInfo => ({ platform: 'win32', arch: 'x64', cpu: 'Ryzen 7', cores: 16, ramGB: 64, gpu })
const write = (id: string, gpu: HardwareGpu): number => estimateSpeed(ADVISOR_MODELS.find((m) => m.id === id)!, pc(gpu), gpu.kind === 'apple' ? 'apple' : 'gpu').write

describe('velocidad calculada', () => {
  // Tokens por segundo al escribir publicados con Ollama en estas tarjetas (dic 2026).
  const rtx4090: HardwareGpu = { kind: 'nvidia', name: 'NVIDIA GeForce RTX 4090', vramGB: 24 }
  const rtx5060: HardwareGpu = { kind: 'nvidia', name: 'NVIDIA GeForce RTX 5060 Ti', vramGB: 16 }
  const m4: HardwareGpu = { kind: 'apple', name: 'Apple M4' }
  it.each([
    ['qwen3.5:9b', rtx4090, 129],
    ['gemma4:12b', rtx4090, 97],
    ['qwen3.6:27b', rtx4090, 48],
    ['gpt-oss:20b', rtx4090, 191],
    ['gemma4:26b', rtx4090, 292],
    ['qwen3.6:35b', rtx4090, 247],
    ['qwen3.5:9b', rtx5060, 67.7],
    ['gemma4:12b', rtx5060, 53],
    ['gpt-oss:20b', rtx5060, 95],
    ['qwen3.5:9b', m4, 24]
  ])('%s no se aleja más del doble de lo medido', (id, gpu, real) => {
    const v = write(id, gpu)
    expect(v / real).toBeGreaterThan(0.5)
    expect(v / real).toBeLessThan(2)
  })
})
