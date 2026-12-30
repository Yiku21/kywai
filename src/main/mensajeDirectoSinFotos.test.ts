// @vitest-environment node
// Un mensaje directo a un modelo abierto (Agente kywai, LM Studio, Colibri…) es una charla sin
// herramientas: no puede tocar archivos, así que la app no fotografía la carpeta del proyecto ni busca entregables
// (28 nov 2026: un «hola» tardaba 10 s con el modelo contestando en 0,2 s).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { chatWithoutFiles } from './orchestrator'

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-directo-sin-fotos-'))
})

describe('chatWithoutFiles', () => {
  it('un mensaje directo a un modelo abierto no toca archivos', () => {
    for (const provider of ['kywai', 'lmstudio', 'colibri', 'ollama'] as const) {
      expect(chatWithoutFiles({ direct: true }, { provider })).toBe(true)
    }
  })

  it('un mensaje directo a un agente con terminal sí puede cambiar archivos', () => {
    for (const provider of ['claude', 'codex', 'gemini', 'hermes'] as const) {
      expect(chatWithoutFiles({ direct: true }, { provider })).toBe(false)
    }
  })

  it('una tarea normal de un modelo abierto sí trabaja con archivos', () => {
    expect(chatWithoutFiles({}, { provider: 'kywai' })).toBe(false)
    expect(chatWithoutFiles({ direct: false }, { provider: 'lmstudio' })).toBe(false)
  })
})
