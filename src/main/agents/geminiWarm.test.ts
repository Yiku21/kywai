// @vitest-environment node
// Gemini siempre encendido (geminiWarm.ts) con un `gemini --acp` de mentira: un programa de Node que habla el mismo
// JSON-RPC que Gemini CLI 0.71.1 (comprobado contra el de verdad el 3 dic 2026: initialize, session/new, set_mode,
// set_model, prompt y el aviso de clave no válida).
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, type SpawnOptions } from 'node:child_process'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  __setWarmBackendsForTests,
  AcpProcess,
  acpMode,
  acpUpdateToLine,
  containerFreeBytes,
  permissionChoice,
  reconcileWarm,
  runOnWarm,
  stopWarm,
  tryWarmRun,
  warmArgs,
  warmCount,
  warmSignature,
  type WarmLaunch
} from './geminiWarm'
import { createGeminiParser } from './gemini'
import type { ParserCallbacks } from './types'


// En Windows un programa de mentira con «#!/usr/bin/env node» no se puede lanzar tal cual: se corre con este mismo Node.
const nodeSpawn = ((cmd: string, args: readonly string[], opts: SpawnOptions) => spawn(process.execPath, [cmd, ...args], opts)) as unknown as typeof spawn
const FAKE = String.raw`#!/usr/bin/env node
const mode = process.env.FAKE_MODE || 'ok'
const log = process.env.FAKE_LOG
const fs = require('fs')
const say = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n')
let buf = ''
let n = 0
const waiting = new Map()
process.stdin.setEncoding('utf8')
process.stdin.on('data', (c) => {
  buf += c
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1)
    if (!line.trim()) continue
    const m = JSON.parse(line)
    if (log) fs.appendFileSync(log, (m.method || 'respuesta') + ' ' + JSON.stringify(m.params || m.result || {}) + '\n')
    if (m.method === 'initialize') say({ id: m.id, result: { protocolVersion: 1 } })
    else if (m.method === 'session/new') {
      if (mode === 'crash') process.exit(3)
      if (mode === 'auth') say({ id: m.id, error: { code: -32000, message: 'Authentication required.' } })
      else say({ id: m.id, result: { sessionId: 's' + (++n) } })
    }
    else if (m.method === 'session/set_mode' || m.method === 'session/set_model' || m.method === 'session/close') say({ id: m.id, result: {} })
    else if (m.method === 'session/cancel') { if (mode !== 'stuck') { const id = waiting.get(m.params.sessionId); if (id !== undefined) say({ id, result: { stopReason: 'cancelled' } }) } }
    else if (m.method === 'session/prompt') {
      const sid = m.params.sessionId
      if (mode === 'hang' || mode === 'stuck') { waiting.set(sid, m.id); continue }
      if (mode === 'badkey') { say({ id: m.id, error: { code: 400, message: '[API Error: API key not valid. Please pass a valid API key.]' } }); continue }
      const up = (u) => say({ method: 'session/update', params: { sessionId: sid, update: u } })
      up({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'pensando' } })
      up({ sessionUpdate: 'tool_call', toolCallId: 't1', status: 'in_progress', title: 'nota.md', kind: 'edit', locations: [{ path: '/p/nota.md' }] })
      up({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed', content: [] })
      say({ id: 900 + n, method: 'session/request_permission', params: { sessionId: sid, toolCall: { toolCallId: 't2', kind: 'execute' }, options: [{ optionId: 'proceed_once', kind: 'allow_once' }, { optionId: 'cancel', kind: 'reject_once' }] } })
      up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '¡Hola! ' } })
      up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '¿En qué te ayudo?' } })
      say({ id: m.id, result: { stopReason: 'end_turn', usage: { inputTokens: 120, outputTokens: 9, cachedReadTokens: 100 } } })
    }
  }
})
`

let bin = ''
let dir = ''
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'gemini-acp-'))
  bin = join(dir, 'gemini-falso')
  writeFileSync(bin, FAKE)
  chmodSync(bin, 0o755)
  if (process.platform === 'win32') __setWarmBackendsForTests({ spawn: nodeSpawn })
})

const launch = (mode = 'ok', extra: Record<string, string> = {}): WarmLaunch => ({ command: bin, env: { ...process.env, FAKE_MODE: mode, FAKE_LOG: join(dir, 'log.txt'), ...extra }, mcpNames: [] })
const procs: AcpProcess[] = []
afterEach(() => {
  for (const p of procs.splice(0)) p.stop()
  for (const id of ['g1', 'g2']) stopWarm(id)
})
function proc(mode = 'ok'): AcpProcess {
  const p = new AcpProcess(launch(mode), process.platform === 'win32' ? nodeSpawn : undefined)
  procs.push(p)
  return p
}
const run = (p: AcpProcess, cb: ParserCallbacks = {}, extra: Partial<Parameters<typeof runOnWarm>[1]> = {}) =>
  runOnWarm(p, { prompt: 'hola', cwd: dir, mode: 'work', access: 'project', model: 'gemini-3.8-flash', signal: new AbortController().signal, parser: createGeminiParser(cb), ...extra })

describe('Gemini siempre encendido', () => {
  it('contesta por el programa encendido con el parser de siempre: texto, archivos, tokens', async () => {
    const p = proc()
    const files: string[] = []
    const res = await run(p, { onFile: (f) => files.push(f) })
    expect(res).toMatchObject({ ok: true, text: '¡Hola! ¿En qué te ayudo?', usage: { input: 120, output: 9, cached: 100 } })
    expect(files).toEqual(['/p/nota.md'])
    // El mismo programa sirve para el siguiente encargo, sin volver a arrancar.
    const again = await run(p)
    expect(again?.ok).toBe(true)
    expect(p.alive).toBe(true)
  })

  it('la clave no válida da el mismo aviso que con gemini -p', async () => {
    const res = await run(proc('badkey'))
    expect(res).toMatchObject({ ok: false, errorKind: 'auth' })
  })

  it('si la sesión no se abre (caducada) o el programa se cae, null: va con gemini -p', async () => {
    const auth = proc('auth')
    expect(await run(auth)).toBeNull()
    const crash = proc('crash')
    expect(await run(crash)).toBeNull()
    expect(crash.alive).toBe(false)
  })

  it('cancelar para la sesión y el programa sigue encendido', async () => {
    const p = proc('hang')
    const ctrl = new AbortController()
    const pending = run(p, {}, { signal: ctrl.signal })
    await new Promise((r) => setTimeout(r, 300))
    ctrl.abort()
    expect(await pending).toMatchObject({ ok: false, errorKind: 'cancelled' })
    expect(p.alive).toBe(true)
  })

  it('si el programa ignora session/cancel, cancelar lo detiene por completo', async () => {
    const p = proc('stuck')
    const ctrl = new AbortController()
    const pending = run(p, {}, { signal: ctrl.signal, cancelTimeoutMs: 200 })
    await new Promise((r) => setTimeout(r, 200))
    ctrl.abort()
    expect(await pending).toMatchObject({ ok: false, errorKind: 'cancelled' })
    for (let i = 0; i < 40 && p.alive; i++) await new Promise((r) => setTimeout(r, 50))
    expect(p.alive).toBe(false)
  })

  it('permisos y modos como gemini -p', () => {
    const opts = [{ optionId: 'proceed_once', kind: 'allow_once' }, { optionId: 'cancel', kind: 'reject_once' }]
    expect(permissionChoice('work', 'project', 'edit', opts)).toEqual({ outcome: 'selected', optionId: 'proceed_once' })
    expect(permissionChoice('work', 'project', 'execute', opts)).toEqual({ outcome: 'selected', optionId: 'cancel' })
    expect(permissionChoice('work', 'full', 'execute', opts)).toEqual({ outcome: 'selected', optionId: 'proceed_once' })
    expect(permissionChoice('plan', 'full', 'edit', opts)).toEqual({ outcome: 'selected', optionId: 'cancel' })
    expect(acpMode('plan', 'full')).toBe('plan')
    expect(acpMode('work', 'full')).toBe('yolo')
    expect(acpMode('work', 'project')).toBe('autoEdit')
    expect(warmArgs([])).toContain('none')
    expect(warmArgs(['kywai', 'MAL;rm'])).toEqual(expect.arrayContaining(['--allowed-mcp-server-names', 'kywai']))
    expect(acpUpdateToLine({ sessionUpdate: 'tool_call', toolCallId: 'x', status: 'completed', kind: 'edit' })).toBeNull()
  })

  it('la huella cambia con la clave o las extensiones, no con otras variables, y no guarda la clave', () => {
    const a = warmSignature({ command: 'gemini', env: { GEMINI_API_KEY: 'AQ.uno', PATH: '/a' }, mcpNames: [] })
    expect(warmSignature({ command: 'gemini', env: { GEMINI_API_KEY: 'AQ.uno', PATH: '/b' }, mcpNames: [] })).toBe(a)
    expect(warmSignature({ command: 'gemini', env: { GEMINI_API_KEY: 'AQ.dos', PATH: '/a' }, mcpNames: [] })).not.toBe(a)
    expect(warmSignature({ command: 'gemini', env: { GEMINI_API_KEY: 'AQ.uno', PATH: '/a' }, mcpNames: ['kywai'] })).not.toBe(a)
    expect(a).not.toContain('uno')
  })

  it('se enciende al conectar el agente, se apaga al quitarlo o apagarlo, y no si no hay memoria', async () => {
    __setWarmBackendsForTests({ free: () => 2 * 1024 ** 3 })
    const agents = [{ id: 'g1', provider: 'gemini' as const, enabled: true }, { id: 'c1', provider: 'claude' as const, enabled: true }]
    reconcileWarm(agents, () => launch())
    expect(warmCount()).toBe(1)
    // Encargo por el encendido.
    const res = await tryWarmRun('g1', launch(), { prompt: 'hola', cwd: dir, mode: 'work', access: 'project', model: '', signal: new AbortController().signal, parser: createGeminiParser({}) })
    expect(res?.ok).toBe(true)
    reconcileWarm([{ id: 'g1', provider: 'gemini', enabled: false }], () => launch())
    expect(warmCount()).toBe(0)
    __setWarmBackendsForTests({ free: () => 100 * 1024 ** 2 })
    reconcileWarm(agents, () => launch())
    expect(warmCount()).toBe(0)
    // Sin clave ni sesión de Google: tampoco.
    __setWarmBackendsForTests({ free: () => null })
    reconcileWarm(agents, () => null)
    expect(warmCount()).toBe(0)
  })

  it('memoria libre del contenedor (cgroup v2), sin contar la caché de archivos', () => {
    const files: Record<string, string> = {
      '/sys/fs/cgroup/memory.max': `${2 * 1024 ** 3}\n`,
      '/sys/fs/cgroup/memory.current': `${1536 * 1024 ** 2}\n`,
      '/sys/fs/cgroup/memory.stat': `anon 1\ninactive_file ${512 * 1024 ** 2}\n`
    }
    expect(containerFreeBytes((p) => files[p])).toBe(1024 * 1024 ** 2)
    expect(containerFreeBytes((p) => (p.endsWith('max') ? 'max\n' : files[p]))).toBeNull()
  })
})

describe('razonamiento de Gemini por esfuerzo', () => {
  it('charla corta: alias con LOW en settings.json; alto o Gemini 2.5: el modelo tal cual', async () => {
    const { geminiThinkingModel } = await import('./gemini')
    const { readFileSync } = await import('node:fs')
    const home = mkdtempSync(join(tmpdir(), 'gemini-home-'))
    writeFileSync(join(home, 'x'), '')
    expect(geminiThinkingModel('gemini-3.8-flash', 'low', home)).toBe('kywai-low-gemini-3.8-flash')
    expect(geminiThinkingModel('gemini-3.8-flash', 'medium', home)).toBe('kywai-medium-gemini-3.8-flash')
    expect(geminiThinkingModel('gemini-3.8-flash', 'high', home)).toBe('gemini-3.8-flash')
    expect(geminiThinkingModel('gemini-3.8-flash', undefined, home)).toBe('gemini-3.8-flash')
    expect(geminiThinkingModel('gemini-2.5-flash', 'low', home)).toBe('gemini-2.5-flash')
    expect(geminiThinkingModel('', 'low', home)).toBe('')
    const s = JSON.parse(readFileSync(join(home, '.gemini', 'settings.json'), 'utf8'))
    expect(s.modelConfigs.customAliases['kywai-low-gemini-3.8-flash']).toEqual({ extends: 'chat-base-3', modelConfig: { model: 'gemini-3.8-flash', generateContentConfig: { thinkingConfig: { thinkingLevel: 'LOW' } } } })
  })

  it('el parser informa el modelo de verdad, no el alias', () => {
    const p = createGeminiParser({})
    p.line({ type: 'init', model: 'kywai-low-gemini-3.8-flash' })
    p.line({ type: 'result', status: 'success', stats: {} })
    expect(p.finish({ code: 0, stderrTail: '', cancelled: false }).model).toBe('gemini-3.8-flash')
  })
})
