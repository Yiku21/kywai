// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createCodexParser, timedCodexParser } from './codex'
import { runCli } from './spawn'
import { EMPTY_USAGE, type JsonlParser } from './types'
import { runJob } from '../longJob'

const posix = process.platform !== 'win32'
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-cancel-'))
})
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
})

describe('Detener: cancelar mata de verdad incluso si el proceso ignora SIGTERM', () => {
  it.runIf(posix)('runCli fuerza la parada (SIGKILL) de un proceso y su nieto que ignoran SIGTERM', async () => {
    const childPidFile = join(dir, 'child.pid')
    const grandPidFile = join(dir, 'grand.pid')
    // El hijo y el nieto atrapan SIGTERM y siguen escribiendo: sin SIGKILL quedarían trabajando.
    writeFileSync(
      join(dir, 'stubborn.cjs'),
      `const fs = require('fs');
       const { spawn } = require('child_process');
       process.on('SIGTERM', () => {});
       fs.writeFileSync(${JSON.stringify(childPidFile)}, String(process.pid));
       const g = spawn(process.execPath, ['-e', 'process.on("SIGTERM",()=>{}); require("fs").writeFileSync(${JSON.stringify(grandPidFile)}, String(process.pid)); setInterval(()=>{}, 500)'], { stdio: 'ignore' });
       setInterval(() => console.log('tick'), 40);
      `
    )
    const ctrl = new AbortController()
    let ticksAfterAbort = 0
    let aborted = false
    const parser: JsonlParser = {
      line() {},
      raw(l) {
        if (aborted && l === 'tick') ticksAfterAbort++
      },
      finish(o) {
        return { ok: false, text: '', usage: { ...EMPTY_USAGE }, errorKind: o.cancelled ? 'cancelled' : 'failed', stderrTail: o.stderrTail }
      }
    }
    const p = runCli({ command: 'node', args: ['stubborn.cjs'], cwd: dir, stdin: '', signal: ctrl.signal, parser })
    // Esperamos a que hijo y nieto arranquen y escriban sus PIDs.
    for (let i = 0; i < 100 && (!existsSync(childPidFile) || !existsSync(grandPidFile)); i++) await new Promise((r) => setTimeout(r, 30))
    const childPid = Number(readFileSync(childPidFile, 'utf8').trim())
    const grandPid = Number(readFileSync(grandPidFile, 'utf8').trim())
    expect(alive(childPid)).toBe(true)
    expect(alive(grandPid)).toBe(true)

    aborted = true
    ctrl.abort()
    const res = await p
    expect(res.errorKind).toBe('cancelled')
    expect(ticksAfterAbort).toBe(0)
    // Al resolver runCli, ni el hijo ni el nieto pueden seguir vivos.
    for (let i = 0; i < 40 && (alive(childPid) || alive(grandPid)); i++) await new Promise((r) => setTimeout(r, 50))
    expect(alive(childPid)).toBe(false)
    expect(alive(grandPid)).toBe(false)
  }, 15_000)

  it('runJob con señal ya cancelada no llega a lanzar el programa', async () => {
    const marker = join(dir, 'ran.txt')
    const ctrl = new AbortController()
    ctrl.abort()
    const r = await runJob(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`], { signal: ctrl.signal, timeoutMs: 5000 })
    expect(r.cut).toBe('abort')
    await new Promise((ok) => setTimeout(ok, 150))
    expect(existsSync(marker)).toBe(false)
  })
})

describe('un programa que ya terminó su trabajo pero no se cierra', () => {
  it.runIf(posix)('da el resultado a los pocos segundos y no deja nada encendido', async () => {
    const pidFile = join(dir, 'server.pid')
    // Como Codex: arranca un servidor que hereda su salida, cuenta que ha terminado y se queda esperándolo.
    writeFileSync(
      join(dir, 'colgado.cjs'),
      `const g = require('child_process').spawn(process.execPath, ['-e', 'setInterval(()=>{}, 500)'], { stdio: 'inherit' });
       require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(g.pid));
       console.log(JSON.stringify({ type: 'item.completed', item: { id: 'a', type: 'agent_message', text: 'HECHO' } }));
       console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } }));
       setInterval(() => {}, 500);
      `
    )
    const started = Date.now()
    const r = await runCli({ command: 'node', args: ['colgado.cjs'], cwd: dir, stdin: '', signal: new AbortController().signal, parser: timedCodexParser(createCodexParser({})) })
    expect(r).toMatchObject({ ok: true, text: 'HECHO' })
    expect(Date.now() - started).toBeLessThan(15_000)
    const pid = Number(readFileSync(pidFile, 'utf8'))
    for (let i = 0; i < 80 && alive(pid); i++) await new Promise((ok) => setTimeout(ok, 50))
    expect(alive(pid)).toBe(false)
  }, 25_000)
})
