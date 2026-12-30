// Quién recibe «si falta un programa, instálalo tú» en kywai cloud (24 dic 2026).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { __setLocalAlterZero } from './agents/localAlterZero'
import { __forgetKywaiState, type KywaiModelState } from './agents/kywai'
import { awsLoginPending, hasTerminal, missingProgramLines, resolveLines } from './orchestrator'

afterEach(() => vi.unstubAllEnvs())

describe('missingProgramLines', () => {
  it('en la nube, los agentes con terminal sí; los modelos sin terminal no', () => {
    vi.stubEnv('KYWAI_CLOUD', '1')
    for (const provider of ['hermes', 'claude', 'codex', 'gemini', 'cli'] as const) expect(missingProgramLines({ provider }, 'x').length).toBeGreaterThan(0)
    for (const provider of ['ollama', 'lmstudio', 'colibri', 'kywai'] as const) expect(missingProgramLines({ provider }, 'aws')).toEqual([])
  })

  it('en un PC, nadie', () => {
    vi.stubEnv('KYWAI_CLOUD', '')
    expect(missingProgramLines({ provider: 'hermes' }, 'aws')).toEqual([])
  })
})

describe('awsLoginPending', () => {
  it('cuenta con el inicio de sesión a medias y no con uno viejo', () => {
    const home = mkdtempSync(join(tmpdir(), 'kywai-aws-'))
    try {
      expect(awsLoginPending(home)).toBe(false)
      mkdirSync(join(home, '.cache', 'aws-login'), { recursive: true })
      writeFileSync(join(home, '.cache', 'aws-login', 'codigo'), '')
      expect(awsLoginPending(home)).toBe(true)
      expect(awsLoginPending(home, Date.now() + 2 * 60 * 60_000)).toBe(false)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})

describe('la terminal del Agente kywai', () => {
  const estado = { status: 'ok', online: true, messages: false } as KywaiModelState
  const tarea = { title: 'Arreglar la suma', description: 'Corrige sumar() y pasa las pruebas', difficulty: 'easy' } as const
  afterEach(() => __forgetKywaiState())

  it('con Alter Zero instalado se le trata como a un agente con terminal', () => {
    expect(hasTerminal({ provider: 'kywai' })).toBe(false)
    __forgetKywaiState(estado, { alterZero: true, claude: false })
    expect(hasTerminal({ provider: 'kywai' }, tarea)).toBe(true)
    expect(resolveLines({ provider: 'kywai' }, 'full').length).toBeGreaterThan(0)
    for (const provider of ['ollama', 'lmstudio', 'colibri'] as const) expect(hasTerminal({ provider })).toBe(false)
  })

  it('los modelos locales la tienen con Alter Zero en el equipo, salvo en la charla directa', () => {
    __setLocalAlterZero(true)
    for (const provider of ['ollama', 'lmstudio', 'colibri'] as const) {
      expect(hasTerminal({ provider }, tarea)).toBe(true)
      expect(hasTerminal({ provider }, { ...tarea, direct: true })).toBe(false)
      expect(hasTerminal({ provider }, { ...tarea, quick: true })).toBe(false)
    }
    __setLocalAlterZero(false)
    expect(hasTerminal({ provider: 'lmstudio' }, tarea)).toBe(false)
  })

  it('en la respuesta rápida, con la pizarra o con el ordenador va por su bucle: sin terminal', () => {
    __forgetKywaiState(estado, { alterZero: true, claude: false })
    expect(hasTerminal({ provider: 'kywai' }, { ...tarea, quick: true })).toBe(false)
    expect(hasTerminal({ provider: 'kywai' }, { ...tarea, withComputer: true })).toBe(false)
    expect(hasTerminal({ provider: 'kywai' }, { ...tarea, description: 'Pon estas notas en la pizarra de Colab' })).toBe(false)
  })
})
