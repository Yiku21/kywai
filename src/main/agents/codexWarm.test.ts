// @vitest-environment node
// Codex siempre encendido (codexWarm.ts) con un `codex app-server` de mentira: un programa de Node que habla el mismo
// JSON-RPC que Codex 0.169.0 (comprobado contra el de verdad el 4 dic 2026: initialize, thread/start, turn/start,
// item/completed, thread/tokenUsage/updated, turn/completed y el fallo por falta de sesión).
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, type SpawnOptions } from 'node:child_process'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { __setCodexWarmBackendsForTests, codexItemToExec, codexSandbox, codexWarmCount, reconcileCodexWarm, stopCodexWarm, tryCodexWarmRun, type CodexLaunch } from './codexWarm'
import { createCodexParser, timedCodexParser } from './codex'


// En Windows un programa de mentira con «#!/usr/bin/env node» no se puede lanzar tal cual: se corre con este mismo Node.
const nodeSpawn = ((cmd: string, args: readonly string[], opts: SpawnOptions) => spawn(process.execPath, [cmd, ...args], opts)) as unknown as typeof spawn
const FAKE = String.raw`#!/usr/bin/env node
const mode = process.env.FAKE_MODE || 'ok'
const log = process.env.FAKE_LOG
const fs = require('fs')
const say = (m) => process.stdout.write(JSON.stringify(m) + '\n')
let buf = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (c) => {
  buf += c
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1)
    if (!line.trim()) continue
    const m = JSON.parse(line)
    if (log) fs.appendFileSync(log, m.method + ' ' + JSON.stringify(m.params || {}) + '\n')
    if (m.method === 'initialize') say({ id: m.id, result: { userAgent: 'fake' } })
    else if (m.method === 'thread/start') say({ id: m.id, result: { thread: { id: '01a23ec6-5b65-76c0-abf2-e7a953fa6a15' } } })
    else if (m.method === 'thread/unsubscribe') say({ id: m.id, result: {} })
    else if (m.method === 'turn/start') {
      const t = m.params.threadId
      say({ id: m.id, result: { turn: { id: 'tu-1', status: 'inProgress' } } })
      if (mode === 'stuck') {
        continue
      }
      if (mode === 'auth') {
        say({ method: 'error', params: { threadId: t, error: { message: 'Reconnecting... 1/5', additionalDetails: 'unexpected status 401 Unauthorized' } } })
        say({ method: 'turn/completed', params: { threadId: t, turn: { id: 'tu-1', status: 'failed', error: { message: 'unexpected status 401 Unauthorized: Missing bearer' } } } })
        continue
      }
      say({ method: 'item/completed', params: { threadId: t, item: { type: 'reasoning', id: 'r1', summary: ['pienso'], content: [] } } })
      say({ method: 'item/completed', params: { threadId: t, item: { type: 'agentMessage', id: 'a1', text: 'OK' } } })
      say({ method: 'thread/tokenUsage/updated', params: { threadId: t, tokenUsage: { total: { inputTokens: 10, cachedInputTokens: 2, outputTokens: 3, reasoningOutputTokens: 1 } } } })
      say({ method: 'turn/completed', params: { threadId: t, turn: { id: 'tu-1', status: 'completed', error: null } } })
    }
  }
})
`

let fake = ''
let dir = ''
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'codex-warm-'))
  fake = join(dir, 'codex')
  writeFileSync(fake, FAKE)
  chmodSync(fake, 0o755)
  if (process.platform === 'win32') __setCodexWarmBackendsForTests({ spawn: nodeSpawn })
})
afterEach(() => {
  stopCodexWarm('c1')
  stopCodexWarm('c2')
})

const launch = (mode = 'ok', log?: string): CodexLaunch => ({ command: fake, env: { ...process.env, FAKE_MODE: mode, ...(log ? { FAKE_LOG: log } : {}) } })
const run = (signal = new AbortController().signal) => ({ prompt: 'Di OK', cwd: dir, mode: 'plan' as const, access: 'project' as const, model: 'gpt-6-luna', effort: 'low' as const, signal, parser: timedCodexParser(createCodexParser({})) })

describe('Codex siempre encendido', () => {
  it('traduce el hilo al formato de codex exec', () => {
    expect(codexItemToExec({ type: 'agentMessage', id: 'a', text: 'hola' }, 'completed')).toEqual({ type: 'item.completed', item: { id: 'a', type: 'agent_message', text: 'hola' } })
    expect(codexItemToExec({ type: 'agentMessage', id: 'a', text: 'hola' }, 'started')).toBeNull()
    expect(codexItemToExec({ type: 'commandExecution', id: 'c', command: 'ls', aggregatedOutput: 'x', exitCode: 0, status: 'completed' }, 'completed')).toMatchObject({ item: { type: 'command_execution', command: 'ls', exit_code: 0 } })
    expect(codexSandbox('plan', 'full', false)).toBe('read-only')
    expect(codexSandbox('work', 'full', false)).toBe('danger-full-access')
    expect(codexSandbox('work', 'project', false)).toBe('workspace-write')
    // kywai Cloud (Linux): sin caja de Codex, bwrap no arranca dentro del contenedor y los agentes tienen todos los permisos.
    if (process.platform === 'linux') expect(codexSandbox('plan', 'project', true)).toBe('danger-full-access')
  })

  it('un encargo va por el programa encendido, con su modelo, razonamiento y entorno de solo lectura', async () => {
    const log = join(dir, 'ok.log')
    const res = await tryCodexWarmRun('c1', launch('ok', log), run())
    expect(res?.ok).toBe(true)
    expect(res?.text).toBe('OK')
    expect(res?.usage.input).toBe(10)
    expect(res?.sessionId).toBe('01a23ec6-5b65-76c0-abf2-e7a953fa6a15')
    // El hilo se suelta justo después de contestar: se espera a que llegue al programa.
    for (let i = 0; i < 40 && !readFileSync(log, 'utf8').includes('thread/unsubscribe'); i++) await new Promise((r) => setTimeout(r, 50))
    const sent = readFileSync(log, 'utf8')
    expect(sent).toContain('"sandbox":"read-only"')
    expect(sent).toContain('"approvalPolicy":"never"')
    expect(sent).toContain('"model":"gpt-6-luna"')
    expect(sent).toContain('"effort":"low"')
    expect(sent).toContain('thread/unsubscribe')
    // Sigue encendido para el siguiente.
    expect(codexWarmCount()).toBe(1)
    const again = await tryCodexWarmRun('c1', launch('ok', log), run())
    expect(again?.text).toBe('OK')
  })

  it('si el proceso cálido ignora turn/interrupt, cancelar detiene el proceso entero', async () => {
    const ctrl = new AbortController()
    const pending = tryCodexWarmRun('c2', launch('stuck'), { ...run(ctrl.signal), cancelTimeoutMs: 200 })
    await new Promise((r) => setTimeout(r, 250))
    ctrl.abort()
    expect(await pending).toMatchObject({ ok: false, errorKind: 'cancelled' })
    for (let i = 0; i < 40 && codexWarmCount() > 0; i++) await new Promise((r) => setTimeout(r, 50))
    expect(codexWarmCount()).toBe(0)
  })

  it('sesión caducada: null (va con codex exec) y se apaga', async () => {
    const res = await tryCodexWarmRun('c2', launch('auth'), run())
    expect(res).toBeNull()
  })

  it('se enciende al conectar y se apaga al quitarlo', async () => {
    __setCodexWarmBackendsForTests({ free: () => null })
    reconcileCodexWarm([{ id: 'c1', provider: 'codex', enabled: true }, { id: 'g', provider: 'gemini', enabled: true }], () => launch())
    expect(codexWarmCount()).toBe(1)
    reconcileCodexWarm([{ id: 'c1', provider: 'codex', enabled: false }], () => launch())
    expect(codexWarmCount()).toBe(0)
  })

  it('sin memoria libre no se enciende', () => {
    __setCodexWarmBackendsForTests({ free: () => 50 * 1024 ** 2 })
    reconcileCodexWarm([{ id: 'c1', provider: 'codex', enabled: true }], () => launch())
    expect(codexWarmCount()).toBe(0)
    __setCodexWarmBackendsForTests({ free: () => null })
  })
})
