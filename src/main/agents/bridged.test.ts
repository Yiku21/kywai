import { describe, expect, it } from 'vitest'
import { DeviceBridge, type BridgeJob } from '../deviceBridge'
import { BRIDGE_OFF, checkBridged, runBridged } from './bridged'
import type { RunAgentOptions } from './types'
import type { AgentConfig } from '@shared/types'

const agent = { id: 'qwen', name: 'Qwen', provider: 'ollama', model: 'qwen3:14b' } as unknown as AgentConfig

describe('agentes locales por el puente', () => {
  it('explica por qué no puede trabajar', () => {
    const b = new DeviceBridge()
    expect(checkBridged('ollama', 'qwen3:14b', b)).toBe(BRIDGE_OFF)
    b.poll('d1', 'PC de casa', [{ engine: 'ollama', running: false, models: [] }], 10)
    expect(checkBridged('ollama', 'qwen3:14b', b)).toBe('Ollama está apagado en PC de casa')
    b.poll('d1', 'PC de casa', [{ engine: 'ollama', running: true, models: [{ id: 'llama3:latest', label: 'llama3' }] }], 10)
    expect(checkBridged('ollama', 'qwen3:14b', b)).toBe('Modelo no descargado en PC de casa: qwen3:14b')
    expect(checkBridged('ollama', 'llama3', b)).toBeNull()
    b.poll('d1', 'PC de casa', [{ engine: 'colibri', running: true, models: [{ id: 'qwen3.6', label: 'qwen3.6' }] }], 10)
    expect(checkBridged('colibri', 'otro', b)).toBeNull()
  })

  it('Ollama del equipo contesta la tarea por el puente', async () => {
    const b = new DeviceBridge()
    // El «equipo»: responde a cada trabajo que le llega.
    const device = (async () => {
      const job = (await b.poll('d1', 'PC', [{ engine: 'ollama', running: true, models: [{ id: 'qwen3:14b', label: 'qwen3:14b' }] }], 5_000).job) as BridgeJob
      expect(job).toMatchObject({ engine: 'ollama', path: '/api/chat' })
      expect(JSON.parse(job.body!)).toMatchObject({ model: 'qwen3:14b', stream: true })
      b.reply('d1', job.id, { status: 200 })
      b.reply('d1', job.id, { chunk: '{"message":{"content":"Hola "}}\n{"message":{"content":"mundo"}}\n' })
      b.reply('d1', job.id, { chunk: '{"done":true,"prompt_eval_count":5,"eval_count":2}\n', done: true })
    })()
    const opts = { agent, model: 'qwen3:14b', prompt: 'Saluda', signal: new AbortController().signal, cwd: '/tmp', mode: 'work' } as unknown as RunAgentOptions
    const r = await runBridged(opts, 'ollama', b)
    await device
    expect(r).toMatchObject({ ok: true, text: 'Hola mundo', usage: { input: 5, output: 2 } })
  })
})
