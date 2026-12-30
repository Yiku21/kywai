import { describe, expect, it } from 'vitest'
import { fromBase64, parseVideoPacket } from './browserVideo'

describe('vídeo del navegador por WebSocket (vista)', () => {
  it('reconoce los trozos de vídeo y si son fotogramas completos', () => {
    expect(parseVideoPacket(new Uint8Array([1, 1, 9, 9]).buffer)).toMatchObject({ key: true })
    expect([...parseVideoPacket(new Uint8Array([1, 0, 5]).buffer)!.data]).toEqual([5])
    expect(parseVideoPacket(new Uint8Array([2, 0, 5]).buffer)).toBeNull()
    expect(parseVideoPacket(new Uint8Array([1, 0]).buffer)).toBeNull()
  })

  it('lee la descripción del H.264 en base64', () => {
    expect([...fromBase64('AQID')]).toEqual([1, 2, 3])
  })
})
