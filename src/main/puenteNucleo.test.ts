import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => '/tmp/kywai-prueba-puente' } }))
const started = vi.fn()
vi.mock('./bridgeClient', () => ({ BridgeClient: class { start = started; nudge = vi.fn(); stop = vi.fn() } }))
vi.mock('./computerControl', () => ({ computerAvailable: () => true, runComputer: vi.fn() }))

import { equipoEnlazar, prestaModelos, readPuente } from './puenteNucleo'

const ORIGIN = 'https://ab12.nube.kywai.app'
const PASS = 'p'.repeat(43)

describe('Este PC enlazado con tu espacio (kywai 2.0, Manos libres)', () => {
  it('solo acepta lo guardado de un espacio de kywai Cloud con llave', () => {
    expect(readPuente(JSON.stringify({ origin: ORIGIN, token: 't', deviceId: 'd' }))).toEqual({ origin: ORIGIN, token: 't', deviceId: 'd' })
    expect(readPuente(JSON.stringify({ origin: 'https://malo.example.com', token: 't' }))).toBeNull()
    expect(readPuente(JSON.stringify({ origin: ORIGIN }))).toBeNull()
    expect(readPuente('{')).toBeNull()
  })

  it('se empareja con el pase y guarda la llave', async () => {
    const post = vi.fn(async () => ({ status: 200, data: { accessToken: 'llave', deviceId: 'pc1' } }))
    const save = vi.fn()
    await expect(equipoEnlazar(ORIGIN, PASS, { post, save, current: () => null, espacio: () => ORIGIN })).resolves.toBe('enlazado')
    expect(post).toHaveBeenCalledWith(`${ORIGIN}/api/mobile/v1/pair`, expect.objectContaining({ pass: PASS, kind: 'client' }))
    expect(save).toHaveBeenCalledWith({ origin: ORIGIN, token: 'llave', deviceId: 'pc1' })
    expect(started).toHaveBeenCalled()
  })

  it('si ya está enlazado con ese espacio no gasta el pase', async () => {
    const post = vi.fn()
    await expect(equipoEnlazar(ORIGIN, PASS, { post, current: () => ({ origin: ORIGIN, token: 't' }) })).resolves.toBe('ya')
    expect(post).not.toHaveBeenCalled()
  })

  it('no enlaza el equipo con un espacio que no es el que usa esta app', async () => {
    const post = vi.fn()
    const save = vi.fn()
    for (const espacio of ['https://otro.nube.kywai.app', null])
      await expect(equipoEnlazar(ORIGIN, PASS, { post, save, current: () => null, espacio: () => espacio })).rejects.toThrow('no es el que usa')
    // Tampoco cambia el que ya estaba enlazado.
    await expect(equipoEnlazar(ORIGIN, PASS, { post, save, current: () => ({ origin: 'https://mio.nube.kywai.app', token: 't' }), espacio: () => 'https://mio.nube.kywai.app' })).rejects.toThrow()
    expect(post).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('no va a direcciones que no son de kywai Cloud ni con pases raros', async () => {
    await expect(equipoEnlazar('https://evil.example.com', PASS, { current: () => null, espacio: () => ORIGIN })).rejects.toThrow()
    await expect(equipoEnlazar(ORIGIN, 'a b', { current: () => null, espacio: () => ORIGIN })).rejects.toThrow()
  })

  it('avisa si el espacio no lo acepta', async () => {
    const post = vi.fn(async () => ({ status: 401, data: {} }))
    await expect(equipoEnlazar(ORIGIN, PASS, { post, save: vi.fn(), current: () => null, espacio: () => ORIGIN })).rejects.toThrow('401')
  })
})

describe('Usar los modelos de este ordenador', () => {
  it('apagado de fábrica, y solo mientras la app abre ese mismo espacio', () => {
    expect(readPuente(JSON.stringify({ origin: ORIGIN, token: 't', modelos: true }))?.modelos).toBe(true)
    expect(readPuente(JSON.stringify({ origin: ORIGIN, token: 't', modelos: 'si' }))?.modelos).toBeUndefined()
    expect(prestaModelos({ origin: ORIGIN, token: 't' }, ORIGIN)).toBe(false)
    expect(prestaModelos({ origin: ORIGIN, token: 't', modelos: true }, ORIGIN)).toBe(true)
    expect(prestaModelos({ origin: ORIGIN, token: 't', modelos: true }, null)).toBe(false)
    expect(prestaModelos({ origin: ORIGIN, token: 't', modelos: true }, 'https://otro.nube.kywai.app')).toBe(false)
    expect(prestaModelos(null, ORIGIN)).toBe(false)
  })
})
