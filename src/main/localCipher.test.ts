import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fileKeyCipher } from './localCipher'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cowork-cipher-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('cifrado con clave propia', () => {
  it('cifra y descifra, y la clave solo la lee el usuario', () => {
    const keyFile = join(dir, 'datos', 'clave-local.key')
    const c = fileKeyCipher(keyFile)
    const sealed = c.encrypt('sk-secreta-123456')
    expect(sealed).not.toContain('sk-secreta')
    expect(c.decrypt(sealed)).toBe('sk-secreta-123456')
    // Otro arranque, misma clave.
    expect(fileKeyCipher(keyFile).decrypt(sealed)).toBe('sk-secreta-123456')
    if (process.platform !== 'win32') expect(statSync(keyFile).mode & 0o777).toBe(0o600)
  })

  it('no acepta lo manipulado ni lo cifrado con otra clave', () => {
    const c = fileKeyCipher(join(dir, 'a.key'))
    const sealed = c.encrypt('hola mundo')
    const raw = Buffer.from(sealed.slice('local1:'.length), 'base64')
    raw[raw.length - 1] ^= 1
    expect(c.decrypt(`local1:${raw.toString('base64')}`)).toBeNull()
    expect(fileKeyCipher(join(dir, 'b.key')).decrypt(sealed)).toBeNull()
    expect(c.decrypt('basura')).toBeNull()
  })

  it('sustituye una clave dañada', () => {
    const keyFile = join(dir, 'clave.key')
    writeFileSync(keyFile, 'corta')
    const c = fileKeyCipher(keyFile)
    expect(c.decrypt(c.encrypt('x'))).toBe('x')
    expect(readFileSync(keyFile).length).toBe(32)
  })
})
