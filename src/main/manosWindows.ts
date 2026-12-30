// La versión Tauri incluye este proceso junto al núcleo. Solo acepta botones nativos ya identificados.
// Una sola operación en vuelo. Nunca se reenvía un clic si el proveedor falla o tarda demasiado.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { plataforma } from './plataforma'

let proc: ChildProcessWithoutNullStreams | undefined
let idle: NodeJS.Timeout | undefined
let pending: ((s: string) => void) | undefined
const ready = new Set<string>()

export function stopButtonWorker(): void {
  clearTimeout(idle)
  const p = proc
  proc = undefined
  ready.clear()
  pending?.('error')
  p?.kill()
}

export function startButtonWorker(): void {
  if (proc || process.platform !== 'win32') return
  const exe = join(plataforma().rutaApp(), 'out', 'nucleo', 'kywai-manos.exe')
  if (!existsSync(exe)) return
  const child = spawn(exe, [], { windowsHide: true, env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR } })
  proc = child
  const end = () => { if (proc === child) stopButtonWorker() }
  child.once('error', end)
  child.once('exit', end)
  child.stdin.on('error', end)
  child.stderr.resume()
  createInterface({ input: child.stdout }).on('line', line => {
    if (proc === child) pending?.(line)
  })
}

function command(input: object): Promise<string> {
  const p = proc
  if (!p || pending) return Promise.resolve('error')
  clearTimeout(idle)
  idle = setTimeout(stopButtonWorker, 15_000)
  idle.unref()
  return new Promise(resolve => {
    const timeout = setTimeout(stopButtonWorker, 1200)
    pending = s => {
      clearTimeout(timeout)
      pending = undefined
      resolve(s)
    }
    p.stdin.write(JSON.stringify(input) + '\n')
  })
}

type Button = { role: string; id: number; name: string; x: number; y: number }
export async function prepareButtons(win: { id: string; pid: number; title: string }, token: string, items: Button[]): Promise<void> {
  if (process.platform !== 'win32' || pending || !/^w-\d+$/.test(win.id)) return
  const buttons = items.filter(c => c.role === 'button' && c.name.length < 96).slice(0, 12).map(({ id, name, x, y }) => ({ id, name, x, y }))
  if (!buttons.length) return
  startButtonWorker()
  const p = proc
  if (!p) return
  const ids = await command({ op: 'leer', hwnd: Number(win.id.slice(2)), title: win.title, pid: win.pid, token, buttons })
  if (p !== proc || !ids || ids === 'error') return
  if (ready.size >= 72) ready.clear()
  for (const id of ids.split(',')) ready.add(token + ':' + id)
}

export function invokeButton(token: string, id: number): Promise<string> | undefined {
  if (!ready.delete(token + ':' + id)) return
  return command({ op: 'pulsar', token, id })
}
