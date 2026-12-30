import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const datos = mkdtempSync(join(tmpdir(), 'kywai-nav-'))
vi.mock('./sistema', () => ({ app: { getPath: () => datos } }))
vi.mock('./events', () => ({ emit: () => undefined }))

const nav = await import('./browser')
const { conPagina, cerrarNavegador } = await import('./fotosNavegador')

let srv: Server
let base = ''
let hay = false

beforeAll(async () => {
  hay = (await conPagina({}, async () => true)) === true
  await cerrarNavegador()
  srv = createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    if (req.url?.startsWith('/dos')) return res.end('<title>Dos</title><h1>Segunda</h1>')
    res.end('<title>Uno</title><h1>Hola</h1><a href="/dos">Ir a dos</a><input placeholder="Nombre"><input type="password" placeholder="Clave"><button onclick="document.title=\'Pulsado\'">Pulsar</button>')
  })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`
})

afterAll(async () => {
  await nav.closeBrowser()
  srv?.close()
  rmSync(datos, { recursive: true, force: true })
})

describe('navegador de kywai', () => {
  it('lee, escribe, hace clic, navega, vuelve y da imágenes', async () => {
    if (!hay) return
    nav.useByAgent({ taskId: 't1', agentName: 'Claude', taskTitle: 'Prueba' }, 'leer')
    expect(await nav.goForAgent(`${base}/`)).toContain('Página: Uno')
    const read = await nav.readForAgent()
    expect(read).toContain('Hola')
    expect(read).toMatch(/e1: enlace «Ir a dos»/)
    const campo = /(e\d+): campo «Nombre»/.exec(read)![1]
    const clave = /(e\d+): campo password «Clave»/.exec(read)![1]
    const boton = /(e\d+): botón «Pulsar»/.exec(read)![1]
    await expect(nav.typeForAgent(clave, 'x', false)).rejects.toThrow(/contraseña/)
    expect(await nav.typeForAgent(campo, 'Ana', false)).toContain('Escrito en «Nombre»')
    expect(await nav.readForAgent()).toContain('= «Ana»')
    expect(await nav.clickForAgent(boton)).toContain('Página: Pulsado')
    await nav.clickForAgent('e1')
    expect(nav.stateForAgent()).toContain(`${base}/dos`)
    expect(await nav.backForAgent()).toContain(`Dirección: ${base}/`)
    const f = await nav.browserFrame({ viewport: { width: 800, height: 600 } })
    expect(f?.image).toMatch(/^data:image\/jpeg;base64,/)
    expect([f?.width, f?.height]).toEqual([800, 600])
    const again = await nav.browserFrame({ after: f!.version })
    expect(again?.image).toBeUndefined()
    const png = await nav.captureForAgent()
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    await expect(nav.goForAgent('file:///etc/passwd')).rejects.toThrow(/http/)
  }, 90_000)
})
