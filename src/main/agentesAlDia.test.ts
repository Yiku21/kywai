import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentesAlDia, conviene, leerAnticuados, paqueteDe, UNA_VEZ_CADA_MS, type AlDiaDeps } from './agentesAlDia'

const T = 1_800_000_000_000
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'al-dia-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const salida = JSON.stringify({ cline: { current: '1.2.0', latest: '1.3.0' }, typescript: { current: '5.0.0', latest: '5.9.0' }, '@google/gemini-cli': { current: '0.9.0', latest: '1.0.0' } })
const deps = (o: Partial<AlDiaDeps> = {}): AlDiaDeps => ({
  permitido: () => true,
  trabajando: () => false,
  paquetes: () => ['cline', '@google/gemini-cli'],
  anticuados: async () => salida,
  codex: async () => null,
  instalar: vi.fn(async () => true),
  hecho: vi.fn(),
  ...o
})

describe('qué se actualiza', () => {
  it('solo las órdenes sencillas de npm, sin versión fija ni opciones', () => {
    expect(paqueteDe('npm install -g cline')).toBe('cline')
    expect(paqueteDe('npm install -g @deepseek-ai/dsh@latest')).toBe('@deepseek-ai/dsh')
    expect(paqueteDe('npm install -g omniroute@3.1.0')).toBeNull()
    expect(paqueteDe('npm install -g a --registry=https://x')).toBeNull()
    expect(paqueteDe('npm install -g cline && rm -rf x')).toBeNull()
    expect(paqueteDe(undefined)).toBeNull()
  })

  it('nunca salta de versión mayor ni a una de prueba', () => {
    expect(conviene('1.9.0', '1.10.0')).toBe(true)
    expect(conviene('1.10.0', '1.9.0')).toBe(false)
    expect(conviene('1.2.0', '2.0.0')).toBe(false)
    expect(conviene('1.2.0', '1.3.0-beta.1')).toBe(false)
  })

  it('no toca lo que la persona tiene instalado por su cuenta', () => {
    expect(leerAnticuados(`npm warn algo\n${salida}`, ['cline', '@google/gemini-cli'])).toEqual([{ paquete: 'cline', actual: '1.2.0', nueva: '1.3.0' }])
    expect(leerAnticuados('sin red', ['cline'])).toEqual([])
  })
})

describe('cuándo', () => {
  it('una vez al día', async () => {
    const d = deps()
    const v = new AgentesAlDia(dir, d)
    await v.mirar(T)
    expect(d.instalar).toHaveBeenCalledTimes(1)
    expect(d.hecho).toHaveBeenCalledTimes(1)
    await v.mirar(T + 1000)
    expect(d.instalar).toHaveBeenCalledTimes(1)
  })

  it('una versión que no entró no se repite al día siguiente', async () => {
    const d = deps({ instalar: vi.fn(async () => false) })
    const v = new AgentesAlDia(dir, d)
    await v.mirar(T)
    await v.mirar(T + UNA_VEZ_CADA_MS)
    expect(d.instalar).toHaveBeenCalledTimes(1)
    expect(d.hecho).not.toHaveBeenCalled()
  })

  it('con alguien trabajando, o apagado, no hace nada', async () => {
    for (const o of [{ trabajando: () => true }, { permitido: () => false }]) {
      const d = deps(o)
      await new AgentesAlDia(dir, d).mirar(T)
      expect(d.instalar).not.toHaveBeenCalled()
    }
  })

  it('si empieza una petición a medias, para y sigue con el resto después', async () => {
    let ocupado = false
    const instalar = vi.fn(async () => {
      ocupado = true
      return true
    })
    const d = deps({ trabajando: () => ocupado, instalar, codex: async () => ({ actual: '0.50.0', nueva: '0.51.0' }) })
    const v = new AgentesAlDia(dir, d)
    await v.mirar(T)
    expect(instalar).toHaveBeenCalledTimes(1)
    ocupado = false
    await v.mirar(T + 1000)
    expect(instalar.mock.calls.map((c) => (c as unknown as [{ paquete: string }])[0].paquete)).toEqual(['cline', 'codex'])
  })
})
