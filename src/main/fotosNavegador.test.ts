import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { canalesNavegador, cerrarNavegador, conPagina } from './fotosNavegador'
import { htmlFileToPdf, htmlToPng } from './htmlShot'

describe('fotosNavegador', () => {
  afterAll(() => cerrarNavegador())

  it('prueba Edge primero en Windows y Chrome en el resto', () => {
    expect(canalesNavegador('win32')).toEqual(['msedge', 'chrome', null])
    expect(canalesNavegador('darwin')).toEqual(['chrome', 'msedge', null])
    expect(canalesNavegador('linux')[0]).toBe('chrome')
  })

  // Con navegador en el equipo, la foto sale del tamaño pedido; sin él, false (como antes fuera de Electron).
  it('htmlToPng y htmlFileToPdf sin Electron', async () => {
    const hay = (await conPagina({}, async () => true)) === true
    const dir = mkdtempSync(join(tmpdir(), 'kywai-fotos-'))
    try {
      const png = join(dir, 'a.png')
      const ok = await htmlToPng('<body style="margin:0;background:#207efe">hola</body>', { w: 123, h: 45 }, png, { transparent: true })
      expect(ok).toBe(hay)
      if (hay) expect([readFileSync(png).readUInt32BE(16), readFileSync(png).readUInt32BE(20)]).toEqual([123, 45])
      const html = join(dir, 'b.html')
      writeFileSync(html, '<h1>Manual</h1>')
      const pdf = join(dir, 'b.pdf')
      expect(await htmlFileToPdf(html, pdf)).toBe(hay)
      if (hay) expect(readFileSync(pdf).subarray(0, 5).toString()).toBe('%PDF-')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)
})
