// @vitest-environment node
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { connectFreeLlmApi, freeLlmApiStatus, freeLlmApiUrl, setupCommand } from './freeLlmApi'

let server: Server | null = null
afterEach(() => {
  server?.close()
  server = null
})

/** Un FreeLLMAPI de mentira: el panel responde y /v1/models solo con la clave «buena». */
async function fake(): Promise<string> {
  server = createServer((req, res) => {
    if (req.url?.startsWith('/v1/models')) {
      if (req.headers.authorization !== 'Bearer buena') {
        res.statusCode = 401
        return res.end('{}')
      }
      return res.end(JSON.stringify({ data: [{ id: 'auto' }] }))
    }
    res.end('panel')
  })
  await new Promise<void>((ok) => server!.listen(0, '127.0.0.1', ok))
  return `http://127.0.0.1:${(server!.address() as { port: number }).port}`
}

describe('FreeLLMAPI', () => {
  it('dirección por defecto o la de FREELLMAPI_URL (sin /v1)', () => {
    expect(freeLlmApiUrl({})).toBe('http://127.0.0.1:3001')
    expect(freeLlmApiUrl({ FREELLMAPI_URL: 'http://mac.local:3001/v1/' })).toBe('http://mac.local:3001')
  })

  it('cada agente con su perfil propio, sin cambiar su modelo por defecto', () => {
    expect(setupCommand('hermes', 'http://x:3001')).toBe('npx -y freellmapi@0.8.2 setup-hermes --url http://x:3001 --profile kywai')
    expect(() => setupCommand('claude', 'http://x')).toThrow()
  })

  it('conecta Hermes con la clave en una variable y nunca la enseña', async () => {
    const url = await fake()
    expect((await freeLlmApiStatus(url)).running).toBe(true)
    const seen: { cmd: string; key?: string }[] = []
    const run = async (cmd: string): Promise<{ code: number | null; out: string }> => {
      seen.push({ cmd, key: process.env.FREELLMAPI_API_KEY })
      return { code: 0, out: cmd }
    }
    const has = (bin: string): boolean => ['hermes', 'opencode', 'aider'].includes(bin)
    const fails = async (cmd: string): Promise<{ code: number | null; out: string }> => {
      seen.push({ cmd, key: process.env.FREELLMAPI_API_KEY })
      return { code: 1, out: 'algo\nno encontró la clave buena' }
    }
    expect(await connectFreeLlmApi('mala', { url, run, has })).toMatchObject({ error: 'bad-key' })
    const r = await connectFreeLlmApi(' buena ', { url, run, has })
    // Solo Hermes: los demás cambiarían su modelo por defecto.
    expect(r.connected).toEqual(['Hermes'])
    expect(seen.map((x) => x.cmd)).toEqual(['npx -y freellmapi@0.8.2 setup-hermes --url ' + url + ' --profile kywai'])
    expect((await connectFreeLlmApi('buena', { url, run: fails, has })).failed).toEqual([{ name: 'Hermes', why: 'no encontró la clave •••' }])
    expect(seen.every((x) => x.key === 'buena' && !x.cmd.includes('buena'))).toBe(true)
    expect(process.env.FREELLMAPI_API_KEY).toBeUndefined()
    expect(await connectFreeLlmApi('buena', { url, run, has: () => false })).toMatchObject({ error: 'no-agents' })
    server!.close()
    server = null
    expect(await connectFreeLlmApi('buena', { url, run, has })).toMatchObject({ error: 'down' })
  })
})
