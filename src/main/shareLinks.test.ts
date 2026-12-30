// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createResultShare, resultPage, createShare, findShare, initShares, revokeShare, setShareBase, shareLine, sharePage, shareUrl } from './shareLinks'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('node:os', async (original) => ({ ...await original<typeof import('node:os')>(), networkInterfaces: () => ({}) }))

const tr = (t: string, v?: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v?.[k] ?? ''))
let dir: string
let video: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-share-'))
  env.root = dir
  video = join(dir, 'demo.mp4')
  writeFileSync(video, Buffer.from('0123456789abcdefghij'))
  initShares(dir)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('enlaces para compartir', () => {
  it('crea un código largo que solo vale para ese archivo, caduca y se puede quitar', () => {
    const now = 1_000_000
    const token = createShare(video, 'Mi <demo>', now)!
    expect(token).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(findShare(token, now + 1000)?.file).toBe(video)
    expect(findShare(token, now + 31 * 86_400_000)).toBeNull()
    expect(findShare('../../etc/passwd', now)).toBeNull()
    expect(createShare(join(dir, 'no-existe.mp4'), 'x', now)).toBeNull()
    // Se guardan en disco: al volver a leer siguen ahí.
    initShares(dir)
    expect(findShare(token, now + 1000)).not.toBeNull()
    expect(revokeShare(token)).toBe(true)
    expect(findShare(token, now + 1000)).toBeNull()
  })

  it('la página escapa el título y apunta al vídeo de su enlace', () => {
    const token = createShare(video, 'Mi <demo> & "tú"')!
    const html = sharePage(findShare(token)!, { download: 'Descargar', until: 'Hasta mañana', madeWith: 'Hecho con kywai' })
    expect(html).toContain('Mi &lt;demo&gt; &amp; &quot;tú&quot;')
    expect(html).toContain(`src="/v/${token}/video"`)
    expect(html).toContain('noindex')
    expect(shareUrl('https://abc.nube.kywai.app/', token)).toBe(`https://abc.nube.kywai.app/v/${token}`)
  })

  it('la línea del mensaje dice quién lo abre, o cómo encender el acceso', () => {
    setShareBase(() => null)
    expect(shareLine(video, 'x', tr)).toContain('Acceso desde otros dispositivos')
    setShareBase(() => 'https://abc.nube.kywai.app')
    expect(shareLine(video, 'x', tr)).toMatch(/lo abre cualquiera que lo tenga\): https:\/\/abc\.nube\.kywai\.app\/v\/[A-Za-z0-9_-]{24}$/)
    setShareBase(() => 'http://mac-mini:8787')
    expect(shareLine(video, 'x', tr)).toContain('tus dispositivos de Tailscale')
  })

  it('el servidor web lo abre sin código de acceso, por partes, y nada más', async () => {
    const { startWebServer, stopWebServer } = await import('./webServer')
    const free = createServer()
    await new Promise<void>((r) => free.listen(0, '127.0.0.1', () => r()))
    const port = (free.address() as AddressInfo).port
    await new Promise<void>((r) => free.close(() => r()))
    await startWebServer(port, 'codigo-de-acceso-de-prueba-123')
    try {
      const token = createShare(video, 'Demo')!
      const base = `http://127.0.0.1:${port}`
      const page = await fetch(`${base}/v/${token}`)
      expect(page.status).toBe(200)
      expect(page.headers.get('content-security-policy')).toContain("default-src 'none'")
      expect(await page.text()).toContain('<video')
      const part = await fetch(`${base}/v/${token}/video`, { headers: { range: 'bytes=2-5' } })
      expect(part.status).toBe(206)
      expect(await part.text()).toBe('2345')
      const dl = await fetch(`${base}/v/${token}/video?descargar=1`)
      expect(dl.headers.get('content-disposition')).toContain("filename*=UTF-8''Demo.mp4")
      expect((await fetch(`${base}/v/AAAAAAAAAAAAAAAAAAAAAAAA`)).status).toBe(404)
      expect((await fetch(`${base}/v/${token}/../../api/ping`)).status).not.toBe(200)
      // Un resultado: la página, su archivo 0 y nada más (ni otro número ni /video).
      const r = createResultShare({ title: 'Informe', text: 'Hecho', steps: [], files: [video] })!
      const rp = await fetch(`${base}/v/${r}`)
      expect(rp.status).toBe(200)
      expect(rp.headers.get('content-security-policy')).toContain("img-src 'self'")
      expect(await rp.text()).toContain('Hecho')
      expect((await fetch(`${base}/v/${r}/f/0`)).status).toBe(200)
      expect((await fetch(`${base}/v/${r}/f/1`)).status).toBe(404)
      expect((await fetch(`${base}/v/${r}/video`)).status).toBe(404)
      expect((await fetch(`${base}/v/${token}/f/0`)).status).toBe(404)
      // El resto sigue pidiendo el código.
      expect((await fetch(`${base}/api/ping`)).status).toBe(401)
    } finally {
      await stopWebServer()
    }
  })
})

describe('compartir el resultado de una petición', () => {
  it('guarda la respuesta, los pasos y solo los archivos que existen; la página lo escapa todo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'share-result-'))
    initShares(dir)
    const img = join(dir, 'grafico.png')
    writeFileSync(img, 'png')
    const token = createResultShare({
      title: 'Informe de <rivales>',
      text: '# Conclusión\n- **Manus** gana en <b>precio</b>\nTexto normal',
      steps: [{ title: 'Investigar', agent: 'Claude' }],
      files: [img, join(dir, 'no-existe.pdf')]
    })!
    const s = findShare(token)!
    expect(s.kind).toBe('result')
    expect(s.files).toEqual([img])
    const html = resultPage(s, { download: 'Descargar', until: 'hasta', madeWith: 'kywai', files: 'Entregables', steps: 'Pasos' })
    expect(html).toContain('<strong>Manus</strong>')
    expect(html).toContain('&lt;b&gt;precio&lt;/b&gt;')
    expect(html).toContain('Informe de &lt;rivales&gt;')
    expect(html).toContain(`/v/${token}/f/0`)
    expect(html).toContain('<img')
    expect(createResultShare({ title: 'x', text: '  ', steps: [], files: [] })).toBeNull()
    rmSync(dir, { recursive: true, force: true })
  })
})
