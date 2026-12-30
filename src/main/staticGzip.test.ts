import { mkdtempSync, writeFileSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { acceptsGzip, gzipStatic } from './staticGzip'

describe('acceptsGzip', () => {
  it('reconoce gzip y el comodín', () => {
    expect(acceptsGzip('gzip, deflate, br')).toBe(true)
    expect(acceptsGzip('br;q=1.0, gzip;q=0.8')).toBe(true)
    expect(acceptsGzip('*')).toBe(true)
  })
  it('respeta q=0 y la ausencia de cabecera', () => {
    expect(acceptsGzip('gzip;q=0')).toBe(false)
    expect(acceptsGzip('br')).toBe(false)
    expect(acceptsGzip(undefined)).toBe(false)
  })
})

describe('gzipStatic', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gz-'))

  it('comprime el JavaScript y se rehace si el archivo cambia', async () => {
    const f = join(dir, 'app.js')
    writeFileSync(f, 'const x = 1;\n'.repeat(500))
    const st = { mtimeMs: 1000, size: 13 * 500 }
    utimesSync(f, 1, 1)
    const gz = (await gzipStatic(f, st))!
    expect(gz.length).toBeLessThan(st.size / 5)
    expect(gunzipSync(gz).toString()).toBe('const x = 1;\n'.repeat(500))
    expect(await gzipStatic(f, st)).toBe(gz)
    writeFileSync(f, 'let y = 2;\n'.repeat(500))
    const gz2 = (await gzipStatic(f, { mtimeMs: 2000, size: 11 * 500 }))!
    expect(gunzipSync(gz2).toString()).toBe('let y = 2;\n'.repeat(500))
  })

  it('dos peticiones a la vez del mismo archivo lo comprimen una sola vez', async () => {
    const f = join(dir, 'dos.js')
    writeFileSync(f, 'const z = 3;\n'.repeat(500))
    const st = { mtimeMs: 1, size: 13 * 500 }
    const [a, b] = await Promise.all([gzipStatic(f, st), gzipStatic(f, st)])
    expect(a).toBe(b)
  })

  it('si el archivo no se puede leer, falla y la próxima vez se vuelve a intentar', async () => {
    const f = join(dir, 'tarde.js')
    const st = { mtimeMs: 1, size: 13 * 500 }
    await expect(gzipStatic(f, st)).rejects.toThrow()
    writeFileSync(f, 'const w = 4;\n'.repeat(500))
    expect((await gzipStatic(f, st))?.length).toBeGreaterThan(0)
  })

  it('no toca imágenes ni archivos pequeños', async () => {
    const png = join(dir, 'a.png')
    writeFileSync(png, Buffer.alloc(5000))
    expect(await gzipStatic(png, { mtimeMs: 1, size: 5000 })).toBeNull()
    const small = join(dir, 'b.css')
    writeFileSync(small, 'a{}')
    expect(await gzipStatic(small, { mtimeMs: 1, size: 3 })).toBeNull()
  })
})
