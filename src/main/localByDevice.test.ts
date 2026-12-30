import { describe, expect, it } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { DeviceBridge, type BridgeDeviceInfo } from './deviceBridge'
import { MAX_DEVICES, followsModelName, planForDevice, rememberOnDevice, switchLocalAgents, syncLocalIdentity } from './localByDevice'

const agent = (over: Partial<AgentConfig> = {}): AgentConfig =>
  ({ id: 'qwen', name: 'Qwen', provider: 'colibri', model: 'qwen3-235b', modelLabel: 'Qwen3 235B', color: '#fff', stationId: 's', role: '', strengths: [], enabled: true, ...over }) as AgentConfig

const pc: BridgeDeviceInfo = {
  id: 'pc',
  name: 'PC-Noa',
  seenAt: 0,
  engines: [
    { engine: 'colibri', running: true, models: [{ id: 'qwen3-235b', label: 'qwen3-235b' }] }
  ]
}
const mac: BridgeDeviceInfo = {
  id: 'mac',
  name: 'MacBook-Pro',
  seenAt: 0,
  engines: [
    { engine: 'colibri', running: false, models: [] },
    { engine: 'lmstudio', running: true, models: [{ id: 'google/gemma-3-12b', label: 'Gemma 3 12B' }] }
  ]
}

describe('agentes locales por equipo', () => {
  it('al pasar del PC al MacBook usa lo que hay en el Mac y guarda lo del PC', () => {
    const a = agent()
    const change = switchLocalAgents([a], mac, { id: 'pc', name: 'PC-Noa' }, 1)
    expect(a).toMatchObject({ provider: 'lmstudio', model: 'google/gemma-3-12b' })
    expect(change.agents[0]).toMatchObject({ how: 'auto', engine: 'lmstudio' })
    expect(change.previous).toEqual({ id: 'pc', name: 'PC-Noa' })
    expect(a.onDevices?.pc).toMatchObject({ engine: 'colibri', model: 'qwen3-235b' })
    expect(a.onDevices?.mac).toMatchObject({ engine: 'lmstudio' })
  })

  it('al volver al PC recupera lo que tenía allí', () => {
    const a = agent()
    switchLocalAgents([a], mac, { id: 'pc', name: 'PC-Noa' }, 1)
    const back = switchLocalAgents([a], pc, { id: 'mac', name: 'MacBook-Pro' }, 2)
    expect(a).toMatchObject({ provider: 'colibri', model: 'qwen3-235b' })
    expect(back.agents[0].how).toBe('saved')
  })

  it('lo que eliges en un equipo manda sobre la elección automática', () => {
    const a = agent()
    const macTwo: BridgeDeviceInfo = { ...mac, engines: [...mac.engines, { engine: 'ollama', running: true, models: [{ id: 'qwen3:8b', label: 'qwen3:8b' }] }] }
    a.provider = 'ollama'
    a.model = 'qwen3:8b'
    rememberOnDevice(a, { id: 'mac', name: 'MacBook-Pro' })
    a.provider = 'colibri'
    a.model = 'qwen3-235b'
    expect(planForDevice(a, macTwo)).toMatchObject({ engine: 'ollama', model: 'qwen3:8b', how: 'saved' })
  })

  it('si lo que usa también está en el otro equipo, lo mantiene', () => {
    const a = agent({ provider: 'lmstudio', model: 'google/gemma-3-12b' })
    expect(planForDevice(a, mac).how).toBe('kept')
  })

  it('sin nada encendido en el equipo no inventa nada', () => {
    const a = agent()
    const empty: BridgeDeviceInfo = { id: 'x', name: 'X', seenAt: 0, engines: [] }
    const change = switchLocalAgents([a], empty, null)
    expect(change.agents[0].how).toBe('none')
    expect(a).toMatchObject({ provider: 'colibri', model: 'qwen3-235b' })
    expect(a.onDevices?.x).toBeUndefined()
  })

  it('solo recuerda los últimos equipos', () => {
    const a = agent()
    for (let i = 0; i < MAX_DEVICES + 3; i++) rememberOnDevice(a, { id: `d${i}` }, i)
    expect(Object.keys(a.onDevices ?? {})).toHaveLength(MAX_DEVICES)
    expect(a.onDevices?.d0).toBeUndefined()
  })
})

describe('el puente usa el equipo que tienes delante', () => {
  it('con dos equipos prestando, gana el que se tocó hace menos', () => {
    let now = 1_000_000
    const b = new DeviceBridge(() => now)
    b.poll('pc', 'PC-Noa', pc.engines, 10, undefined, 600)
    now += 1000
    b.poll('mac', 'MacBook-Pro', mac.engines, 10, undefined, 2)
    now += 1000
    // El PC vuelve a consultar (sigue encendido en casa), pero nadie lo toca.
    b.poll('pc', 'PC-Noa', pc.engines, 10, undefined, 602)
    expect(b.device()?.name).toBe('MacBook-Pro')
    // Vuelves al PC: lo tocas y pasa a ser el que presta.
    now += 1000
    b.poll('pc', 'PC-Noa', pc.engines, 10, undefined, 0)
    expect(b.device()?.name).toBe('PC-Noa')
  })

  it('con apps antiguas (sin decir si se usan), gana el último que se conectó', () => {
    let now = 1_000_000
    const b = new DeviceBridge(() => now)
    b.poll('pc', 'PC-Noa', pc.engines, 10)
    now += 1000
    b.poll('mac', 'MacBook-Pro', mac.engines, 10)
    now += 1000
    b.poll('pc', 'PC-Noa', pc.engines, 10)
    expect(b.device()?.name).toBe('MacBook-Pro')
  })
})

describe('el agente local se llama como su modelo', () => {
  it('con el nombre de fábrica toma el del modelo y su logo', () => {
    const a = agent({ provider: 'colibri', model: 'inkling-2-mini-colibri', modelLabel: 'inkling-2-mini-colibri', avatar: { body: 'egg', accessory: 'none', eyes: 'pill', logo: 'qwen', eyeColor: '#fff' } })
    expect(syncLocalIdentity(a)).toBe(true)
    expect(a).toMatchObject({ name: 'Inkling 2 Mini', nameAuto: true })
    expect(a.avatar?.logo).toBe('local')
  })

  it('cambia con el modelo mientras nadie lo renombre', () => {
    const a = agent({ model: 'inkling-2-mini-colibri' })
    syncLocalIdentity(a)
    a.model = 'qwen3:14b'
    syncLocalIdentity(a)
    expect(a.name).toBe('Qwen3 14B')
    expect(a.avatar?.logo).toBe('qwen')
  })

  it('respeta el nombre que puso la persona', () => {
    const a = agent({ name: 'Mi robot', model: 'inkling-2-mini-colibri' })
    expect(followsModelName(a)).toBe(false)
    syncLocalIdentity(a)
    expect(a.name).toBe('Mi robot')
    const b = agent({ name: 'Mi robot', nameAuto: false, model: 'qwen3:8b' })
    syncLocalIdentity(b)
    expect(b.name).toBe('Mi robot')
  })

  it('no toca lo que no es un agente local', () => {
    const a = agent({ provider: 'claude', model: 'sonnet' })
    expect(syncLocalIdentity(a)).toBe(false)
    expect(a.name).toBe('Qwen')
  })

  it('al cambiar de equipo, el agente toma el nombre del modelo que usa allí', () => {
    const a = agent()
    switchLocalAgents([a], mac, { id: 'pc', name: 'PC-Noa' }, 1)
    expect(a.name).toBe('Gemma 3 12B')
  })
})
