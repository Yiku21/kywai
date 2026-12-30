import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { safeUnzip, readZipIndex, safeEntryPath, zipFolderName, ZipRefused, ZIP_LIMITS } from './safeUnzip'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'zip-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const problem = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p
    return 'ok'
  } catch (e) {
    return e instanceof ZipRefused ? e.problem : `otro: ${String(e)}`
  }
}

/** Busca la primera entrada del directorio central (PK\x01\x02). */
const central = (z: Uint8Array): number => {
  for (let i = z.length - 4; i >= 0; i--) if (z[i] === 0x50 && z[i + 1] === 0x4b && z[i + 2] === 1 && z[i + 3] === 2) return i
  return -1
}

describe('ZIP seguros', () => {
  it('saca un ZIP normal con carpetas', async () => {
    const z = zipSync({ 'a.txt': strToU8('hola'), 'sub/b.txt': strToU8('x'.repeat(5000)), 'vacia/': new Uint8Array() })
    const r = await safeUnzip(z, join(dir, 'out'))
    expect(r).toEqual({ files: 2, bytes: 5004 })
    expect(readFileSync(join(dir, 'out', 'a.txt'), 'utf8')).toBe('hola')
    expect(readFileSync(join(dir, 'out', 'sub', 'b.txt'), 'utf8')).toHaveLength(5000)
    expect(existsSync(join(dir, 'out', 'vacia'))).toBe(true)
  })

  it('rechaza rutas que se salen de la carpeta y no deja nada', async () => {
    for (const name of ['../fuera.txt', 'a/../../fuera.txt', '/etc/passwd', 'C:/Windows/x.txt', '..\\fuera.txt']) {
      const out = join(dir, `o${Math.random().toString(36).slice(2)}`)
      expect(await problem(safeUnzip(zipSync({ [name]: strToU8('mal') }), out))).toBe('bad-path')
      expect(existsSync(out)).toBe(false)
    }
    expect(existsSync(join(dir, '..', 'fuera.txt'))).toBe(false)
  })

  it('rechaza enlaces simbólicos', async () => {
    const z = zipSync({ enlace: [strToU8('/etc/passwd'), { os: 3, attrs: (0o120777 << 16) >>> 0 }] })
    expect(await problem(safeUnzip(z, join(dir, 'out')))).toBe('symlink')
  })

  it('rechaza archivos cifrados', async () => {
    const z = zipSync({ 'secreto.txt': strToU8('x') })
    z[central(z) + 8] |= 1
    expect(await problem(safeUnzip(z, join(dir, 'out')))).toBe('encrypted')
  })

  it('rechaza más de 2.000 archivos y más de 200 MB', async () => {
    const many: Record<string, Uint8Array> = {}
    for (let i = 0; i < 2001; i++) many[`f${i}.txt`] = strToU8('.')
    expect(() => readZipIndex(zipSync(many))).toThrow(ZipRefused)
    const big = zipSync({ 'grande.bin': new Uint8Array(1000) })
    expect(await problem(safeUnzip(big, join(dir, 'out'), { ...ZIP_LIMITS, maxBytes: 999 }))).toBe('too-big')
  })

  it('un ZIP que miente sobre su tamaño se corta y se borra lo extraído', async () => {
    const z = zipSync({ 'ok.txt': strToU8('bien'), 'bomba.txt': new Uint8Array(100_000) })
    // Dice que «bomba.txt» ocupa 10 bytes (la segunda entrada del índice).
    let i = central(z)
    for (let j = 0; j < z.length - 4; j++) if (z[j] === 0x50 && z[j + 1] === 0x4b && z[j + 2] === 1 && z[j + 3] === 2) {
      i = j
      break
    }
    const second = i + 46 + (z[i + 28] | (z[i + 29] << 8)) + (z[i + 30] | (z[i + 31] << 8)) + (z[i + 32] | (z[i + 33] << 8))
    z.set([10, 0, 0, 0], second + 24)
    const out = join(dir, 'out')
    expect(await problem(safeUnzip(z, out))).toBe('broken')
    expect(existsSync(out)).toBe(false)
  })

  it('tope de tiempo: si se pasa, para y borra', async () => {
    let t = 0
    const z = zipSync({ 'a.txt': strToU8('a'), 'b.txt': strToU8('b'), 'c.txt': strToU8('c') })
    const out = join(dir, 'out')
    expect(await problem(safeUnzip(z, out, ZIP_LIMITS, () => (t += 30_000)))).toBe('timeout')
    expect(existsSync(out)).toBe(false)
  })

  it('lo que no es ZIP, o dos archivos con el mismo nombre, no se abre', async () => {
    expect(await problem(safeUnzip(strToU8('no soy un zip'), join(dir, 'out')))).toBe('not-zip')
    const z = zipSync({ 'A.txt': strToU8('1'), 'a.txt': strToU8('2') })
    expect(await problem(safeUnzip(z, join(dir, 'out2')))).toBe('bad-path')
  })

  it('nunca escribe en una carpeta que ya existe', async () => {
    mkdirSync(join(dir, 'out'))
    expect(await problem(safeUnzip(zipSync({ 'a.txt': strToU8('a') }), join(dir, 'out')))).toMatch(/^otro/)
    expect(readdirSync(join(dir, 'out'))).toEqual([])
  })

  it('rutas y nombres de carpeta', () => {
    expect(safeEntryPath('./a/b.txt')).toBe('a/b.txt')
    expect(safeEntryPath('a\\b.txt')).toBe('a/b.txt')
    expect(safeEntryPath('a/..')).toBeNull()
    expect(safeEntryPath('con\u0000nul')).toBeNull()
    expect(zipFolderName('fotos.zip', (n) => n === 'fotos-zip')).toBe('fotos-zip-2')
  })
})
