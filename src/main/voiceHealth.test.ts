// @vitest-environment node
// Voz y registro de salud: Carmen (Siri) no se ofrece fuera de macOS, y ni una muestra ▶ ni una voz que no existe en este
// equipo cuentan como avería en «Salud» (el 28 nov una persona probando voces puso Voz en rojo con 13 «fallos»).
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getAppPath: () => '', getPath: () => tmpdir() } }))

import { __resetHealthLogForChecks, healthEvents, initHealthLog } from './healthLog'
import { initVoz, listVoices, previewVoice, readAloudClip } from './voz'
import { voiceSampleFile, voiceSamplePlan } from '@shared/voiceSamples'

const mac = process.platform === 'darwin'

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'aicw-voz-'))
  initVoz(dir)
  initHealthLog(dir)
})
beforeEach(() => __resetHealthLogForChecks())

describe.skipIf(mac)('voces fuera de macOS', () => {
  it('Carmen, la voz de Siri, no sale en la lista', async () => {
    for (const lang of ['es', 'en']) {
      const { voices } = await listVoices(lang)
      expect(voices.some((v) => v.engine === 'mac')).toBe(false)
    }
  })

  it('leer con una voz que no existe aquí falla sin apuntar una avería', async () => {
    await expect(readAloudClip('Hola, esto es una prueba.', 'mac-carmen', 'es', { strict: true })).rejects.toThrow(/solo está en macOS/)
    expect(healthEvents().filter((e) => e.fn === 'voice')).toEqual([])
  })
})

describe('muestras ▶ y lectura real', () => {
  it('una muestra que falla no se apunta; leer de verdad con esa misma voz, sí', async () => {
    await expect(readAloudClip('Hola, esto es una prueba.', 'kokoro-ef_dora', 'es', { strict: true, sample: true })).rejects.toThrow()
    expect(healthEvents().filter((e) => e.fn === 'voice')).toEqual([])
    await expect(readAloudClip('Hola, esto es una prueba.', 'kokoro-ef_dora', 'es', { strict: true })).rejects.toThrow()
    expect(healthEvents().filter((e) => e.fn === 'voice' && !e.ok)).toHaveLength(1)
  })
})

describe('muestras de voz ya hechas (imagen de kywai cloud)', () => {
  const shared = mkdtempSync(join(tmpdir(), 'aicw-compartido-'))
  const OLD = { cloud: process.env['KYWAI_CLOUD'], shared: process.env['KYWAI_VIDEO_COMPARTIDO'] }
  beforeAll(() => {
    mkdirSync(join(shared, 'estudio', 'node_modules', '.bin'), { recursive: true })
    writeFileSync(join(shared, 'estudio', 'node_modules', '.bin', 'hyperframes'), '')
    mkdirSync(join(shared, 'muestras'), { recursive: true })
    writeFileSync(join(shared, 'muestras', 'kokoro-ef_dora.mp3'), 'AUDIO')
    process.env['KYWAI_CLOUD'] = '1'
    process.env['KYWAI_VIDEO_COMPARTIDO'] = shared
  })
  afterAll(() => {
    for (const [k, v] of [['KYWAI_CLOUD', OLD.cloud], ['KYWAI_VIDEO_COMPARTIDO', OLD.shared]] as const) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('el ▶ del selector de vídeos y el de leer las respuestas reproducen el audio guardado, sin generar nada', async () => {
    const want = `data:audio/mpeg;base64,${Buffer.from('AUDIO').toString('base64')}`
    expect(await previewVoice('kokoro-ef_dora', 'es', 'Hola')).toBe(want)
    expect(await readAloudClip('Hola', 'kokoro-ef_dora', 'es', { strict: true, sample: true })).toBe(want)
    expect(healthEvents().filter((e) => e.fn === 'voice')).toEqual([])
  })

  it('el plan de muestras lleva solo voces gratis y un archivo distinto por voz', () => {
    const plan = voiceSamplePlan()
    expect(new Set(plan.map((j) => j.file)).size).toBe(plan.length)
    expect(plan.some((j) => j.engine === 'kokoro' && j.id === 'ef_dora' && j.file === 'kokoro-ef_dora.mp3')).toBe(true)
    expect(plan.some((j) => j.id.startsWith('en-') && j.engine === 'kitten')).toBe(false)
    expect(voiceSampleFile('mac-carmen')).toBeNull()
    expect(voiceSampleFile('kitten-es-lucia')).toBe('kitten-es-lucia.mp3')
  })
})
