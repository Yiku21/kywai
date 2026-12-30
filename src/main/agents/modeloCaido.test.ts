import { describe, expect, it } from 'vitest'
import { failureDiagnosis } from '@shared/failureDiagnosis'
import { exitZeroFailure, MODEL_GONE_BLOCK_MS, MODEL_GONE_RE, modelGoneResult } from './generic'

// Salidas reales del 26 dic 2026 (sin los identificadores de cuenta): el modelo gratuito de NVIDIA ya no existía.
const AIDER = `Aider v0.86.2
Model: openrouter/nvidia/nemotron-3-ultra-550b-a55b:free with whole edit format
Git repo: .git with 0 files
Repo-map: using 4096 tokens, auto refresh
litellm.NotFoundError: NotFoundError: OpenrouterException - {"error":{"message":"Provider returned error","code":404,"metadata":{"raw":"{\\"status\\":404,\\"title\\":\\"Not Found\\",\\"detail\\":\\"Function 'abc-123': Not found for account 'xyz'\\"}","provider_name":"Nvidia"}}}`
const NVIDIA = `NVIDIA: APIError: Not Found: {"status":404,"title":"Not Found","detail":"Function 'abc-123': Not found for account 'xyz'"}`

describe('modelo que ya no existe en su proveedor', () => {
  it('Aider sale con 0 pero no hizo nada: no cuenta como hecho', () => {
    expect(exitZeroFailure(AIDER)).toBe('model')
  })

  it('reconoce el 404 de NVIDIA y no confunde un texto normal', () => {
    expect(MODEL_GONE_RE.test(NVIDIA)).toBe(true)
    expect(MODEL_GONE_RE.test('Revisé el PR: no encontré la función en el archivo.')).toBe(false)
    expect(exitZeroFailure('Hecho: subí el commit y las pruebas pasan.')).toBeNull()
    // Hablar de modelos de datos o de esos errores en el código no es que su modelo se haya caído.
    expect(exitZeroFailure('The Invoice model does not exist yet, so I created it.')).toBeNull()
    expect(exitZeroFailure('Added handling for model_not_found errors.')).toBeNull()
    expect(exitZeroFailure('Model not found errors now show a toast.')).toBeNull()
    expect(exitZeroFailure('Error: {"error": {"code": "model_not_found", "message": "404"}}')).toBe('model')
  })

  it('aparta al agente horas y explica que hay que elegir otro modelo', () => {
    const res = modelGoneResult('Aider', AIDER)
    expect(res.ok).toBe(false)
    expect(res.blockForMs).toBe(MODEL_GONE_BLOCK_MS)
    expect(MODEL_GONE_BLOCK_MS).toBeGreaterThanOrEqual(6 * 60 * 60_000)
    expect(res.errorMessage).toMatch(/ya no existe en su proveedor/)
    expect(failureDiagnosis(res.errorKind, res.errorMessage).why).toMatch(/modelo ya no existe/)
  })
})
