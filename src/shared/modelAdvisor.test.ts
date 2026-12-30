import { describe, expect, it } from 'vitest'
import { MELLUM_ID, SUPERQWEN_ID, adviseModel, localAgentName, modelLabelOf, fitOfModel, hardwareSummary, paramsFromId, parseHardware, suggestInstalled, type HardwareInfo } from './modelAdvisor'

const base: HardwareInfo = { platform: 'win32', arch: 'x64', cpu: 'Ryzen 7', cores: 16, ramGB: 32, freeDiskGB: 300 }
const t = (s: string, v?: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v?.[k] ?? ''))

describe('modelo recomendado según el equipo', () => {
  it('Mellum 2.1 (para programar): se ofrece si cabe, pero nunca es el recomendado', () => {
    const cpu: HardwareInfo = { platform: 'linux', arch: 'x64', cpu: 'Ryzen', cores: 16, ramGB: 32 }
    const a = adviseModel(cpu)
    expect(a.options.find((o) => o.model.id === MELLUM_ID)?.fit).toBe('fits')
    expect(a.recommended?.id).not.toBe(MELLUM_ID)
    expect(modelLabelOf(MELLUM_ID)).toBe('Mellum 2.1 12B')
    expect(localAgentName(MELLUM_ID)).toBe('Mellum 2.1 12B')
    expect(adviseModel({ ...cpu, ramGB: 8 }).options.find((o) => o.model.id === MELLUM_ID)?.fit).toBe('tooBig')
  })

  it('con una NVIDIA de 12 GB, el de 12B en la tarjeta', () => {
    const a = adviseModel({ ...base, gpu: { kind: 'nvidia', name: 'RTX 4070', vramGB: 12 } })
    expect(a.runsOn).toBe('gpu')
    expect(a.recommended?.id).toBe('gemma4:12b')
  })

  it('con una NVIDIA de 24 GB, el más capaz', () => {
    expect(adviseModel({ ...base, gpu: { kind: 'nvidia', name: 'RTX 4090', vramGB: 24 } }).recommended?.id).toBe('qwen3.6:27b')
  })

  it('con una NVIDIA de 8 GB, el 9B', () => {
    expect(adviseModel({ ...base, gpu: { kind: 'nvidia', name: 'RTX 3060 Ti', vramGB: 8 } }).recommended?.id).toBe('qwen3.5:9b')
  })

  it('Apple Silicon usa la memoria unificada', () => {
    expect(adviseModel({ ...base, platform: 'darwin', arch: 'arm64', ramGB: 16, gpu: { kind: 'apple', name: 'Apple M2' } }).recommended?.id).toBe('gemma4:12b')
    expect(adviseModel({ ...base, platform: 'darwin', arch: 'arm64', ramGB: 24, gpu: { kind: 'apple', name: 'Apple M3' } }).recommended?.id).toBe('gpt-oss:20b')
    expect(adviseModel({ ...base, platform: 'darwin', arch: 'arm64', ramGB: 64, gpu: { kind: 'apple', name: 'Apple M4 Max' } }).recommended?.id).toBe('qwen3.6:35b')
  })

  it('Inkling 2 Mini: solo en un Mac de 32 GB o más', () => {
    const mac = (ramGB: number) => adviseModel({ ...base, platform: 'darwin', arch: 'arm64', ramGB, gpu: { kind: 'apple', name: 'Apple M5 Pro' } })
    expect(mac(32).recommended?.id).toBe('inkling-2-mini')
    expect(mac(24).options.find((o) => o.model.id === 'inkling-2-mini')?.fit).toBe('tooBig')
    expect(mac(24).gall).toBe(true)
    expect(mac(32).gall).toBe(false)
    expect(mac(16).gall).toBe(false)
    expect(adviseModel({ ...base, gpu: { kind: 'nvidia', name: 'RTX 4090', vramGB: 24 } }).options.some((o) => o.model.id === 'inkling-2-mini')).toBe(false)
    expect(adviseModel({ ...base, ramGB: 128 }).options.some((o) => o.model.id === 'inkling-2-mini')).toBe(false)
  })

  it('sin tarjeta: evita los densos grandes (lentos) y prefiere la mezcla de expertos si cabe', () => {
    const a = adviseModel({ ...base, ramGB: 32 })
    expect(a.runsOn).toBe('cpu')
    expect(a.recommended?.id).toBe('gpt-oss:20b')
    expect(a.options.find((o) => o.model.id === 'gemma4:12b')?.fit).toBe('slow')
    expect(adviseModel({ ...base, ramGB: 64 }).recommended?.id).toBe('qwen3.6:35b')
  })

  it('una tarjeta pequeña no cuenta: se calcula con la RAM', () => {
    expect(adviseModel({ ...base, ramGB: 16, gpu: { kind: 'nvidia', name: 'GTX 1050', vramGB: 4 } }).runsOn).toBe('cpu')
  })

  it('equipo justo o sin disco', () => {
    const weak = adviseModel({ ...base, ramGB: 8 })
    expect(weak.recommended?.id).toBe('qwen3:1.7b')
    expect(weak.weak).toBe(true)
    expect(adviseModel({ ...base, ramGB: 4 }).recommended).toBeNull()
    const disk = adviseModel({ ...base, freeDiskGB: 6, gpu: { kind: 'nvidia', name: 'RTX 4090', vramGB: 24 } })
    expect(disk.recommended?.id).toBe('qwen3.5:4b')
    expect(disk.options.find((o) => o.model.id === 'qwen3.6:27b')?.fit).toBe('noDisk')
  })

  it('una Radeon compatible cuenta como tarjeta; un Ryzen AI Max, con su memoria unificada', () => {
    const rx = adviseModel({ ...base, gpu: { kind: 'amd', name: 'AMD Radeon RX 9070 XT', vramGB: 16 } })
    expect(rx.runsOn).toBe('gpu')
    expect(rx.recommended?.id).toBe('gpt-oss:20b')
    expect(adviseModel({ ...base, ramGB: 128, gpu: { kind: 'amd', name: 'AMD Radeon 8060S Graphics', vramGB: 32 } }).recommended?.id).toBe('qwen3.6:35b')
    expect(parseHardware({ ramGB: 32, gpu: { kind: 'amd', name: 'AMD Radeon RX 9070 XT', vramGB: 16 } })?.gpu?.kind).toBe('amd')
  })

  it('cada opción dice a cuánto escribe y lee, y nunca recomienda uno que va lento', () => {
    for (const ramGB of [8, 16, 32, 64]) {
      const a = adviseModel({ ...base, ramGB })
      const rec = a.options.find((o) => o.fit === 'recommended')
      expect(rec?.speed?.write).toBeGreaterThanOrEqual(8)
      expect(rec?.speed?.read).toBeGreaterThan(rec!.speed!.write)
    }
  })

  it('resumen en una línea', () => {
    expect(hardwareSummary({ ...base, gpu: { kind: 'nvidia', name: 'RTX 4070', vramGB: 12 } }, t)).toBe('32 GB de RAM · RTX 4070 (12 GB) · 300 GB libres')
    expect(hardwareSummary({ ...base, freeDiskGB: undefined }, t)).toBe('32 GB de RAM · sin tarjeta gráfica dedicada')
  })

  it('descarta lo que no encaja de lo que manda el equipo', () => {
    expect(parseHardware(null)).toBeUndefined()
    expect(parseHardware({ ramGB: -1 })).toBeUndefined()
    const h = parseHardware({ platform: 'win32', arch: 'x64', cpu: 'Intel<script>', cores: 8, ramGB: 16, freeDiskGB: 'mucho', gpu: { kind: 'nvidia', name: 'RTX 4060', vramGB: 8 }, extra: 1 })
    expect(h).toEqual({ platform: 'win32', arch: 'x64', cpu: 'Intelscript', cores: 8, ramGB: 16, gpu: { kind: 'nvidia', name: 'RTX 4060', vramGB: 8 } })
    expect(parseHardware({ ramGB: 16, gpu: { kind: 'quantum', name: 'x' } })?.gpu).toBeUndefined()
  })
})

describe('modelos ya descargados (LM Studio, Ollama, Colibri)', () => {
  const mac16: HardwareInfo = { platform: 'darwin', arch: 'arm64', cpu: 'Apple M2', cores: 8, ramGB: 16, gpu: { kind: 'apple', name: 'Apple M2' } }
  it('lee el tamaño del nombre', () => {
    expect(paramsFromId('gemma-4-12b-it-abliterated')).toBe(12)
    expect(paramsFromId('qwen3:30b-a3b')).toBe(30)
    expect(paramsFromId('lmstudio-community/Qwen3-1.7B-GGUF')).toBe(1.7)
    expect(paramsFromId('mistral-nemo')).toBeNull()
  })
  it('dice si cabe y sugiere el más capaz que va bien', () => {
    expect(fitOfModel('gemma-4-12b-it', mac16)).toBe('fits')
    expect(fitOfModel('llama-3.3-70b-instruct', mac16)).toBe('tooBig')
    expect(suggestInstalled(['qwen3-4b', 'gemma-4-12b-it', 'llama-3.3-70b'], mac16)).toBe('gemma-4-12b-it')
    expect(suggestInstalled(['mistral-nemo'], mac16)).toBeNull()
  })
})

describe('SuperQwen (sin filtros)', () => {
  it('se ofrece si cabe, pero nunca es el recomendado', () => {
    const a = adviseModel({ ...base, gpu: { kind: 'nvidia', name: 'RTX 4090', vramGB: 24 } })
    expect(a.options.find((o) => o.model.id === SUPERQWEN_ID)?.fit).toBe('fits')
    expect(a.recommended?.id).not.toBe(SUPERQWEN_ID)
  })

  it('ya descargado, no se sugiere: la persona lo tiene que elegir', () => {
    const hw: HardwareInfo = { ...base, gpu: { kind: 'nvidia', name: 'RTX 4090', vramGB: 24 } }
    expect(suggestInstalled([SUPERQWEN_ID, 'qwen3:14b'], hw)).toBe('qwen3:14b')
  })

  it('se enseña con su nombre corto', () => {
    expect(modelLabelOf(SUPERQWEN_ID)).toBe('SuperQwen 3.8 27B')
    expect(modelLabelOf('qwen3:8b')).toBe('qwen3:8b')
  })
})

describe('nombre del agente local según su modelo', () => {
  it('arregla el id del modelo', () => {
    expect(localAgentName('inkling-2-mini-colibri')).toBe('Inkling 2 Mini')
    expect(localAgentName('inkling-2-mini')).toBe('Inkling 2 Mini')
    expect(localAgentName('qwen3:14b')).toBe('Qwen3 14B')
    expect(localAgentName('qwen3.5-35b-a3b:latest')).toBe('Qwen3.5 35B A3b')
    expect(localAgentName('google/gemma-3-12b')).toBe('Gemma 3 12B')
  })

  it('usa el nombre de la lista cuando el modelo la tiene y no pasa de 24 letras', () => {
    expect(localAgentName(SUPERQWEN_ID)).toBe('SuperQwen 3.8 27B')
    expect(localAgentName('un-modelo-con-un-nombre-larguisimo-de-verdad').length).toBeLessThanOrEqual(24)
  })
})
