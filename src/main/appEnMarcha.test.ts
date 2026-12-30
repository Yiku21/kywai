// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { serverFile, withAppRunning } from './appEnMarcha'

const app = (files: Record<string, string>): string => {
  const d = mkdtempSync(join(tmpdir(), 'app-'))
  for (const [f, text] of Object.entries(files)) writeFileSync(join(d, f), text)
  return d
}
const server = (type: string): string =>
  `import http from 'node:http'\nhttp.createServer((q, r) => { r.setHeader('content-type', '${type}'); r.end('<h1>Gastos</h1>') }).listen(process.env.PORT ?? 3000)\n`
const signal = (): AbortSignal => new AbortController().signal

describe('poner en marcha el servidor del proyecto para ver su página', () => {
  it('lo arranca en un puerto libre, da su dirección y lo cierra al acabar', async () => {
    const d = app({ 'server.mjs': server('text/html; charset=utf-8') })
    let at = ''
    const text = await withAppRunning(d, signal(), async (url) => {
      at = url
      return (await fetch(url)).text()
    })
    expect(text).toContain('Gastos')
    // En Windows, cerrarlo del todo tarda algo más.
    await vi.waitFor(() => expect(fetch(at)).rejects.toThrow(), { timeout: 5_000, interval: 50 })
  })

  it('no lo usa si su inicio no es una página, si se cae o si no deja elegir el puerto', async () => {
    const use = async (): Promise<string> => 'sí'
    expect(await withAppRunning(app({ 'server.mjs': server('application/json') }), signal(), use)).toBeNull()
    expect(await withAppRunning(app({ 'server.mjs': 'process.env.PORT; process.exit(1)' }), signal(), use)).toBeNull()
    expect(serverFile(app({ 'server.mjs': server('text/html').replace('process.env.PORT ?? ', '') }))).toBeNull()
  })

  it('usa el «start» de package.json y nunca un archivo de fuera de la carpeta', () => {
    expect(serverFile(app({ 'package.json': '{"scripts":{"start":"node arranca.mjs"}}', 'arranca.mjs': server('text/html') }))).toBe('arranca.mjs')
    expect(serverFile(app({ 'package.json': '{"scripts":{"start":"node ../otro.mjs"}}' }))).toBeNull()
  })
})
