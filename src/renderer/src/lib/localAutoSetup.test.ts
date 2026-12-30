import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: string[] = []
let engines: unknown[] = []
const fakeApi = {
  listLocalEngines: vi.fn(async () => engines),
  localHardware: vi.fn(async () => ({ device: 'PC', hardware: { platform: 'win32', arch: 'x64', cpu: 'x', cores: 8, ramGB: 32, gpu: { kind: 'nvidia', name: 'RTX 4070', vramGB: 12 } } })),
  setLocalAgent: vi.fn(async (i: { model: string }) => void calls.push(`usar ${i.model}`)),
  pullLocalModel: vi.fn(async (m: string) => void calls.push(`descargar ${m}`))
}
let lendError: string | undefined
const fakeClient = {
  lendState: vi.fn(async () => ({ lending: false, ...(lendError ? { error: lendError } : {}) })),
  startEngine: vi.fn(async () => {
    calls.push('encender lmstudio')
    engines = [
      { engine: 'ollama', running: false, models: [], device: 'PC', bridge: true },
      { engine: 'lmstudio', running: true, installed: true, models: [{ id: 'gemma-4-12b-it', label: 'gemma-4-12b-it' }, { id: 'llama-3.3-70b', label: 'llama-3.3-70b' }], device: 'PC', bridge: true }
    ]
  }),
  setLending: vi.fn(async () => void calls.push('prestar')),
  installEngine: vi.fn(async (_engine: string) => {
    calls.push('instalar ollama')
    engines = [{ engine: 'ollama', running: true, models: [], device: 'PC', bridge: true, canPull: true }]
    return { ok: true, message: '' }
  })
}
vi.mock('./api', () => ({ api: fakeApi, clientBridge: () => fakeClient }))

const { autoSetupLocal, chooseLocalModel, prepareLocalEngine, useLocalSetup } = await import('./localAutoSetup')

describe('agente local en automático', () => {
  beforeEach(() => {
    calls.length = 0
    vi.useFakeTimers({ toFake: ['setTimeout'] })
  })

  it('sin ningún programa: no instala nada solo, deja elegir el programa con Ollama recomendado', async () => {
    engines = [{ engine: 'ollama', running: false, models: [], device: 'PC', bridge: true }]
    const done = autoSetupLocal('qwen')
    await vi.runAllTimersAsync()
    expect(await done).toBe(false)
    expect(calls).toEqual(['prestar'])
    const st = useLocalSetup.getState()
    expect(st.step).toBe('engine')
    expect(st.recommended).toEqual({ engine: 'ollama', reason: 'simple' })
  })

  it('al elegir Ollama: lo instala y baja el modelo que le va al equipo', async () => {
    engines = [{ engine: 'ollama', running: false, models: [], device: 'PC', bridge: true }]
    const done = prepareLocalEngine('qwen', 'ollama')
    await vi.runAllTimersAsync()
    expect(await done).toBe(true)
    expect(calls).toEqual(['prestar', 'instalar ollama', 'descargar gemma4:12b'])
    expect(useLocalSetup.getState().step).toBe('download')
  })

  it('al elegir LM Studio: lo instala con la pregunta de la app, lo enciende, el agente pasa a usarlo y deja cambiar de modelo', async () => {
    engines = [{ engine: 'lmstudio', running: false, installed: false, models: [], device: 'PC', bridge: true }]
    fakeClient.installEngine.mockImplementationOnce(async (engine: string) => {
      calls.push(`instalar ${engine}`)
      engines = [{ engine: 'lmstudio', running: false, installed: true, models: [], device: 'PC', bridge: true }]
      return { ok: true, message: '' }
    })
    const done = prepareLocalEngine('qwen', 'lmstudio')
    await vi.runAllTimersAsync()
    expect(await done).toBe(true)
    expect(calls.slice(0, 3)).toEqual(['prestar', 'instalar lmstudio', 'encender lmstudio'])
    expect(calls.at(-1)).toMatch(/^usar /)
    const st = useLocalSetup.getState()
    expect(st.step).toBe('choose')
    expect(st.options.every((o) => o.engine === 'lmstudio')).toBe(true)
  })

  it('al elegir AirLLM: lo instala y el agente usa su servidor por la dirección de Colibri', async () => {
    engines = [{ engine: 'colibri', running: false, installed: false, models: [], device: 'PC', bridge: true }]
    fakeClient.installEngine.mockImplementationOnce(async (engine: string) => {
      calls.push(`instalar ${engine}`)
      engines = [{ engine: 'colibri', running: true, installed: true, models: [{ id: 'Qwen/Qwen2.5-7B-Instruct', label: 'Qwen/Qwen2.5-7B-Instruct' }], device: 'PC', bridge: true }]
      return { ok: true, message: '' }
    })
    const done = prepareLocalEngine('qwen', 'airllm')
    await vi.runAllTimersAsync()
    expect(await done).toBe(true)
    // Elegirlo ya pasa el agente a AirLLM (con su modelo), sin esperar a otro clic.
    expect(calls).toEqual(['prestar', 'instalar airllm', 'usar Qwen/Qwen2.5-7B-Instruct'])
    const st = useLocalSetup.getState()
    expect(st.step).toBe('choose')
    expect(st.text).toContain('AirLLM')
    await chooseLocalModel(st.options[0])
    expect(calls.at(-1)).toBe('usar Qwen/Qwen2.5-7B-Instruct')
  })

  it('al pulsar «Usar este» en Colibri ya listo, el agente cambia a Colibri al momento (antes seguía en LM Studio)', async () => {
    engines = [
      { engine: 'lmstudio', running: true, installed: true, models: [{ id: 'qwen2.5-14b', label: 'qwen2.5-14b' }], device: 'PC', bridge: true },
      { engine: 'colibri', running: true, installed: true, models: [{ id: 'glm-5.1', label: 'glm-5.1' }], device: 'PC', bridge: true }
    ]
    const done = prepareLocalEngine('qwen', 'colibri')
    await vi.runAllTimersAsync()
    expect(await done).toBe(true)
    expect(calls).toEqual(['prestar', 'usar glm-5.1'])
    const st = useLocalSetup.getState()
    expect(st.step).toBe('choose')
    expect(st.suggested).toBe('colibri:glm-5.1')
  })

  it('si cancelas la pregunta de instalar, no hace nada más', async () => {
    engines = [{ engine: 'ollama', running: false, models: [], device: 'PC', bridge: true }]
    fakeClient.installEngine.mockImplementationOnce(async () => ({ ok: false, cancelled: true, message: 'Instalación cancelada' }))
    const done = prepareLocalEngine('qwen', 'ollama')
    await vi.runAllTimersAsync()
    expect(await done).toBe(false)
    expect(calls).toEqual(['prestar'])
    expect(useLocalSetup.getState().step).toBe('done')
  })

  it('con modelos ya descargados, no elige por ti: los enseña con el sugerido marcado', async () => {
    engines = [{ engine: 'ollama', running: true, models: [{ id: 'qwen3:14b', label: 'qwen3:14b' }], device: 'PC', bridge: true, canPull: true }]
    expect(await autoSetupLocal('qwen')).toBe(false)
    expect(calls).toEqual(['prestar'])
    const st = useLocalSetup.getState()
    expect(st.step).toBe('choose')
    expect(st.suggested).toBe('ollama:qwen3:14b')
    // También se puede cambiar de programa desde ahí («Usar otro programa…»).
    expect(st.engines.map((e) => e.engine)).toEqual(['ollama'])
    expect(st.recommended).toEqual({ engine: 'ollama', reason: 'ready' })
    await chooseLocalModel(st.options[0])
    expect(calls).toEqual(['prestar', 'usar qwen3:14b'])
    expect(useLocalSetup.getState().step).toBe('done')
  })

  it('con LM Studio instalado y su servidor apagado: lo enciende y deja elegir entre sus modelos (sin pedir Ollama)', async () => {
    engines = [
      { engine: 'ollama', running: false, models: [], device: 'PC', bridge: true },
      { engine: 'lmstudio', running: false, installed: true, models: [], device: 'PC', bridge: true }
    ]
    const done = autoSetupLocal('qwen')
    await vi.runAllTimersAsync()
    expect(await done).toBe(false)
    expect(calls).toEqual(['prestar', 'encender lmstudio'])
    const st = useLocalSetup.getState()
    expect(st.step).toBe('choose')
    expect(st.options.map((o) => [o.engine, o.model, o.fit])).toEqual([
      ['lmstudio', 'gemma-4-12b-it', 'fits'],
      ['lmstudio', 'llama-3.3-70b', 'tooBig']
    ])
    expect(st.suggested).toBe('lmstudio:gemma-4-12b-it')
    await chooseLocalModel(st.options[1])
    expect(calls.at(-1)).toBe('usar llama-3.3-70b')
  })

  it('con Ollama encendido, el recomendado sin descargar es una opción más', async () => {
    engines = [
      { engine: 'ollama', running: true, models: [{ id: 'llama3.1:8b', label: 'llama3.1:8b' }], device: 'PC', bridge: true, canPull: true },
      { engine: 'lmstudio', running: true, models: [{ id: 'qwen3-8b', label: 'Qwen3 8B' }], device: 'PC', bridge: true }
    ]
    expect(await autoSetupLocal('qwen')).toBe(false)
    const st = useLocalSetup.getState()
    // Mellum 2.1 (para programar) sale como una opción más para descargar, nunca como la sugerida.
    expect(st.options.map((o) => o.model)).toEqual(['llama3.1:8b', 'qwen3-8b', 'gemma4:12b', 'hf.co/JetBrains/Mellum2.1-12B-A2.5B-Instruct-GGUF:Q4_K_M'])
    expect(st.options[3].label).toContain('para programar')
    await chooseLocalModel(st.options[2])
    expect(calls.at(-1)).toBe('descargar gemma4:12b')
  })

  it('si el espacio no ve el equipo, dice el motivo que da el PC', async () => {
    engines = []
    lendError = 'Tu kywai respondió 400'
    const done = autoSetupLocal('qwen')
    await vi.runAllTimersAsync()
    expect(await done).toBe(false)
    expect(useLocalSetup.getState().text).toContain('Tu kywai respondió 400')
    lendError = undefined
  })
})
