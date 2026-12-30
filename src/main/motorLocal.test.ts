import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-prueba-motor' } }))

import { esMotorLocal, prepararMotor, type MotorDeps } from './motorLocal'

function equipo(p: { instalado: boolean; encendido?: boolean; arranca?: boolean; instala?: boolean }): MotorDeps & { hecho: string[] } {
  const hecho: string[] = []
  let on = !!p.encendido
  return {
    hecho,
    installed: () => p.instalado,
    install: async () => (hecho.push('instalar'), { ok: p.instala !== false, message: 'x' }),
    running: async () => on,
    start: () => {
      hecho.push('encender')
      if (p.arranca !== false) on = true
    },
    sleep: async () => undefined
  }
}

describe('preparar Ollama en el ordenador de la persona', () => {
  it('encendido: no toca nada', async () => {
    const d = equipo({ instalado: true, encendido: true })
    expect((await prepararMotor('ollama', undefined, d)).ok).toBe(true)
    expect(d.hecho).toEqual([])
  })
  it('instalado y apagado: solo lo enciende', async () => {
    const d = equipo({ instalado: true })
    expect((await prepararMotor('ollama', undefined, d)).ok).toBe(true)
    expect(d.hecho).toEqual(['encender'])
  })
  it('sin instalar: lo instala y lo enciende', async () => {
    const d = equipo({ instalado: false })
    expect((await prepararMotor('ollama', undefined, d)).ok).toBe(true)
    expect(d.hecho).toEqual(['instalar', 'encender'])
  })
  it('si la instalación falla o no arranca, lo dice', async () => {
    const d = equipo({ instalado: false, instala: false })
    expect((await prepararMotor('ollama', undefined, d)).ok).toBe(false)
    expect(d.hecho).toEqual(['instalar'])
    expect((await prepararMotor('ollama', undefined, equipo({ instalado: true, arranca: false }))).ok).toBe(false)
  })
  it('solo Ollama y LM Studio', () => {
    expect(['ollama', 'lmstudio', 'omniroute', 'winget:x', 3].map(esMotorLocal)).toEqual([true, true, false, false, false])
  })
})
