// @vitest-environment node
// Agentes de catálogo siempre encendidos (cliWarm.ts) con programas de mentira: un servidor local como `opencode
// serve` y un programa ACP como `copilot --acp` (comprobados contra los de verdad el 4 dic 2026: OpenCode 1.19.6 con
// --attach y Copilot 1.0.119 con initialize y session/new).
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, type SpawnOptions } from 'node:child_process'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { __setCliWarmBackendsForTests, CLI_WARM_HIBERNATE_MS, CLI_WARM_KEEP, CLI_WARM_MIN_FREE_BYTES, cliWarmCount, cliWarmSignature, reconcileCliWarm, serveAttachFor, stopCliWarm, tryAcpWarmRun, type CliWarmLaunch } from './cliWarm'
import { createGenericParser } from './generic'


// En Windows un programa de mentira con «#!/usr/bin/env node» no se puede lanzar tal cual: se corre con este mismo Node.
const nodeSpawn = ((cmd: string, args: readonly string[], opts: SpawnOptions) => spawn(process.execPath, [cmd, ...args], opts)) as unknown as typeof spawn
const SERVE = String.raw`#!/usr/bin/env node
const port = Number(process.argv[process.argv.indexOf('--port') + 1])
require('net').createServer((s) => s.end()).listen(port, '127.0.0.1')
`
const ACP = String.raw`#!/usr/bin/env node
const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
let buf = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (c) => {
  buf += c
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1)
    if (m.method === 'initialize') say({ id: m.id, result: { protocolVersion: 1 } })
    else if (m.method === 'session/new') process.env.FAKE_MODE === 'auth' ? say({ id: m.id, error: { code: -32000, message: 'Authentication required' } }) : say({ id: m.id, result: { sessionId: 's1' } })
    else if (m.method === 'session/close') say({ id: m.id, result: {} })
    else if (m.method === 'session/prompt') {
      const up = (u) => say({ method: 'session/update', params: { sessionId: 's1', update: u } })
      up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'O' } })
      up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'K' } })
      say({ id: m.id, result: { stopReason: 'end_turn' } })
    }
  }
})
`

let dir = ''
const prog = (name: string, src: string): string => {
  const f = join(dir, name)
  writeFileSync(f, src)
  chmodSync(f, 0o755)
  return f
}
let serve = ''
let acp = ''
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'cli-warm-'))
  serve = prog('serve', SERVE)
  acp = prog('acp', ACP)
  __setCliWarmBackendsForTests({ free: () => null })
  if (process.platform === 'win32') __setCliWarmBackendsForTests({ spawn: nodeSpawn })
})
afterEach(() => {
  for (const id of ['o', 'c', 'x']) stopCliWarm(id)
})

const serveLaunch = (): CliWarmLaunch => ({ command: serve, env: { ...process.env }, warm: { kind: 'serve', args: ['serve', '--port', '{port}'], attach: ['--attach', 'http://127.0.0.1:{port}', '--dir', '{cwd}'], passwordEnv: 'OPENCODE_SERVER_PASSWORD' } })
const acpLaunch = (mode = 'ok'): CliWarmLaunch => ({ command: acp, env: { ...process.env, FAKE_MODE: mode }, warm: { kind: 'acp', args: ['--acp'] } })
const spec = { command: 'copilot', args: [], versionArgs: [], promptVia: 'arg' as const }
const acpRun = () => ({ prompt: 'Di OK', cwd: dir, mode: 'work' as const, access: 'project' as const, model: '', signal: new AbortController().signal, parser: createGenericParser(spec, 'Copilot', {}) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('agentes de catálogo siempre encendidos', () => {
  it('serve: el primero va de cero y enciende el servidor; el siguiente se engancha con --attach y su contraseña', async () => {
    expect(await serveAttachFor('o', serveLaunch(), dir)).toBeNull()
    await wait(1500)
    const a = await serveAttachFor('o', serveLaunch(), '/proyecto')
    expect(a?.args[0]).toBe('--attach')
    expect(a?.args[1]).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
    expect(a?.args.slice(2)).toEqual(['--dir', '/proyecto'])
    expect(a?.env.OPENCODE_SERVER_PASSWORD).toMatch(/^[\w-]{20,}$/)
  })

  it('acp: la respuesta llega por la sesión del programa encendido', async () => {
    // El primero puede ir de cero si el programa aún está arrancando.
    await tryAcpWarmRun('c', acpLaunch(), acpRun())
    await wait(800)
    const res = await tryAcpWarmRun('c', acpLaunch(), acpRun())
    expect(res?.ok).toBe(true)
    expect(res?.text.trim()).toBe('OK')
  })

  it('acp con otro programa para quedarse encendido (vibe-acp, claude-agent-acp)', async () => {
    const otro = (): CliWarmLaunch => ({ command: '/no/existe/vibe', env: { ...process.env, FAKE_MODE: 'ok' }, warm: { kind: 'acp', command: acp, args: ['--acp'] } })
    await tryAcpWarmRun('v', otro(), acpRun())
    await wait(800)
    const res = await tryAcpWarmRun('v', otro(), acpRun())
    expect(res?.text.trim()).toBe('OK')
  })

  it('acp sin sesión: va de cero', async () => {
    expect(await tryAcpWarmRun('x', acpLaunch('auth'), acpRun())).toBeNull()
    await wait(800)
    expect(await tryAcpWarmRun('x', acpLaunch('auth'), acpRun())).toBeNull()
  })

  it('se enciende al conectar, solo si el agente puede quedarse encendido, y se apaga al quitarlo', () => {
    const cli = { ...spec, warm: serveLaunch().warm }
    reconcileCliWarm([{ id: 'o', provider: 'cli', enabled: true, cli }, { id: 'n', provider: 'cli', enabled: true, cli: spec }], () => serveLaunch())
    expect(cliWarmCount()).toBe(1)
    reconcileCliWarm([], () => serveLaunch())
    expect(cliWarmCount()).toBe(0)
  })

  describe('hibernar los que no se usan', () => {
    const cli = { ...spec, warm: serveLaunch().warm }
    const team = (...ids: string[]) => ids.map((id) => ({ id, provider: 'cli' as const, enabled: true, cli }))
    const all = team('a1', 'a2', 'a3', 'a4', 'a5')
    afterEach(() => {
      reconcileCliWarm([], () => null)
      __setCliWarmBackendsForTests({ free: () => null })
    })

    it('tras media hora sin usarse quedan los de siempre, y el que se vuelve a usar se enciende', async () => {
      const t = Date.now()
      reconcileCliWarm(all, () => serveLaunch(), t)
      expect(cliWarmCount()).toBe(5)
      reconcileCliWarm(all, () => serveLaunch(), t + CLI_WARM_HIBERNATE_MS - 1000)
      expect(cliWarmCount()).toBe(5)
      reconcileCliWarm(all, () => serveLaunch(), t + CLI_WARM_HIBERNATE_MS)
      expect(cliWarmCount()).toBe(CLI_WARM_KEEP)
      // a5 estaba apagado: su encargo va de cero, pero lo deja encendido.
      expect(await serveAttachFor('a5', serveLaunch(), dir)).toBeNull()
      expect(cliWarmCount()).toBe(CLI_WARM_KEEP + 1)
    })

    it('el que tiene un encargo en marcha no se apaga hasta que termina', async () => {
      const t = Date.now()
      reconcileCliWarm(all, () => serveLaunch(), t)
      await wait(1500)
      const run = await serveAttachFor('a1', serveLaunch(), dir)
      expect(run).not.toBeNull()
      // Los demás se usan después: a1 es el que lleva más tiempo sin un encargo nuevo.
      await wait(5)
      for (const id of ['a2', 'a3', 'a4', 'a5']) (await serveAttachFor(id, serveLaunch(), dir))?.release()
      const later = Date.now() + CLI_WARM_HIBERNATE_MS
      reconcileCliWarm(all, () => serveLaunch(), later)
      expect(cliWarmCount()).toBe(CLI_WARM_KEEP + 1)
      expect((await serveAttachFor('a1', serveLaunch(), dir))?.args[1]).toBe(run!.args[1])
    })

    it('sin memoria, el que se acaba de pedir le quita el sitio al que lleva más sin usarse', async () => {
      reconcileCliWarm(team('a1', 'a2'), () => serveLaunch())
      ;(await serveAttachFor('a1', serveLaunch(), dir))?.release()
      let free = 0
      __setCliWarmBackendsForTests({ free: () => free })
      expect(await serveAttachFor('a3', serveLaunch(), dir)).toBeNull()
      expect(cliWarmCount()).toBe(1)
      // Al liberarse, cabe uno solo: es para el que se pidió, no para el que se apagó.
      free = CLI_WARM_MIN_FREE_BYTES + 1
      reconcileCliWarm(team('a1', 'a2', 'a3'), () => serveLaunch())
      expect(cliWarmCount()).toBe(2)
      free = 0
      await wait(1500)
      expect(await serveAttachFor('a3', serveLaunch(), dir)).not.toBeNull()
    })
  })

  it('otra clave, otro programa', () => {
    const a = serveLaunch()
    expect(cliWarmSignature(a)).not.toBe(cliWarmSignature({ ...a, env: { ...a.env, NVIDIA_API_KEY: 'otra' } }))
  })
})
