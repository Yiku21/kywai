import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { crearTinyAsr, PIEZAS } from './tinyasr'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tinyasr-'))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})
const datos = new TextEncoder().encode('no es un modelo')
const suma = createHash('sha256').update(datos).digest('hex')
const falsas = PIEZAS.map(([n, r]) => [n, r, suma] as const)

describe('TinyASR en el borrador del dictado', () => {
  it('mientras no está descargado contesta null y lo descarga una sola vez', async () => {
    const bajar = vi.fn(async () => datos)
    const t = crearTinyAsr(() => dir, bajar, falsas)
    expect(await Promise.all([t.borrador('a.wav', 'es'), t.borrador('a.wav', 'es')])).toEqual([null, null])
    await vi.waitFor(() => expect(readdirSync(dir).sort()).toEqual(PIEZAS.map(([n]) => n).sort()))
    expect(bajar).toHaveBeenCalledTimes(3)
  })

  it('no guarda nada si la suma no coincide, y no insiste enseguida', async () => {
    const bajar = vi.fn(async () => datos)
    const t = crearTinyAsr(() => dir, bajar)
    await t.preparar()
    expect(readdirSync(dir)).toEqual([])
    expect(await t.borrador('a.wav', 'es')).toBeNull()
    expect(bajar).toHaveBeenCalledTimes(1)
  })

  it('en otros idiomas ni se descarga', async () => {
    const bajar = vi.fn(async () => datos)
    expect(await crearTinyAsr(() => dir, bajar, falsas).borrador('a.wav', 'zh')).toBeNull()
    expect(bajar).not.toHaveBeenCalled()
  })

  it('si el motor no arranca, contesta null para que siga Whisper', async () => {
    const t = crearTinyAsr(() => dir, async () => datos, falsas)
    await t.preparar()
    expect(existsSync(join(dir, PIEZAS[0][0]))).toBe(true)
    expect(await t.borrador('a.wav', 'es')).toBeNull()
  })
})
