// @vitest-environment node
// El gateway de Hermes valida las herramientas con su propia configuración (~/.hermes) y rechaza la sesión entera por un
// servidor que solo esté en la carpeta de la tarea. kywai no se los pide; y si aun así rechaza uno, repite sin perder
// los que sí valen, y sin un aviso en el chat que parece un fallo.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { hermesTaskServers, resetHermesTaskServers, runHermes } from './agents/hermes'
import { setGatewayAttach } from './agents/hermesGateway'

const bin = mkdtempSync(join(tmpdir(), 'aicw-hermes-bin-'))
const calls = join(bin, 'llamadas.txt')
const home = join(bin, 'casa')
const old = { path: process.env.PATH, home: process.env.HERMES_HOME }
mkdirSync(home)
writeFileSync(
  join(bin, 'hermes'),
  `#!/bin/sh
echo "$*" >> "${calls}"
case "$*" in
  *github*) echo "Hermes couldn't start the model connection: invalid_params (toolsets: unknown or invalid toolset name: 'github'). Your message was not sent."; exit 1 ;;
  *) echo "OK" ;;
esac
`
)
chmodSync(join(bin, 'hermes'), 0o755)
process.env.PATH = `${bin}:${old.path}`
process.env.HERMES_HOME = home
afterAll(() => {
  process.env.PATH = old.path
  if (old.home === undefined) delete process.env.HERMES_HOME
  else process.env.HERMES_HOME = old.home
})
beforeEach(() => {
  resetHermesTaskServers()
  setGatewayAttach(async () => false)
  rmSync(calls, { force: true })
  writeFileSync(join(home, 'config.yaml'), 'mcp_servers:\n  # kywai:obscura (lo pone y lo quita kywai)\n  obscura:\n    command: "/x/obscura"\n    args: ["mcp"]\n  # /kywai:obscura\n')
})

const lines = (): string[] => (existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n') : [])
const run = (names: string[], said: string[] = []) =>
  runHermes({
    agent: { id: 'hermes', provider: 'hermes' } as never,
    model: '',
    prompt: 'hola',
    cwd: bin,
    mode: 'work',
    extraMcp: { names, args: [], env: {} },
    signal: new AbortController().signal,
    onActivity: (t: string) => said.push(t)
  } as never)

describe.skipIf(process.platform === 'win32')('Hermes y su gateway', () => {
  it('si rechaza un servidor de la tarea, repite con los de ~/.hermes, sin avisar en el chat', async () => {
    const said: string[] = []
    const res = await run(['github'], said)
    expect(res).toMatchObject({ ok: true, text: 'OK' })
    expect(lines()).toHaveLength(2)
    expect(lines()[1]).toContain('obscura')
    expect(said).toEqual(['Trabajando'])
  })

  it('después de un rechazo ya no se le vuelven a pedir', async () => {
    await run(['github'])
    expect(await hermesTaskServers(['github', 'obscura'])).toEqual({ task: false, ids: ['obscura'] })
  })
})

describe('qué servidores puede usar Hermes en una tarea', () => {
  it('con gateway, solo los de ~/.hermes', async () => {
    setGatewayAttach(async () => true)
    expect(await hermesTaskServers(['kywai-navegador', 'wordcraft', 'obscura'])).toEqual({ task: false, ids: ['obscura'] })
  })

  it('un Hermes antiguo, sin gateway, recibe los de la tarea', async () => {
    expect(await hermesTaskServers(['kywai-navegador'])).toEqual({ task: true, ids: ['kywai-navegador'] })
  })

  it('sin servidores no despierta nada', async () => {
    let woke = false
    setGatewayAttach(async () => (woke = true))
    expect(await hermesTaskServers([])).toEqual({ task: false, ids: [] })
    expect(woke).toBe(false)
  })
})
