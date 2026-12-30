// Lo que tiene este equipo para correr un modelo local (memoria, tarjeta gráfica y disco libre). Con esto
// modelAdvisor.ts recomienda el modelo que le va bien. Nada sale del equipo salvo que se preste por el puente
// (bridgeClient.ts), y entonces solo estas cifras y el nombre del chip, nunca archivos ni nombres de usuario.
import { execFile } from 'node:child_process'
import { readdir, readFile, statfs } from 'node:fs/promises'
import { cpus, freemem, homedir, totalmem } from 'node:os'
import { join } from 'node:path'
import type { HardwareGpu, HardwareInfo } from '@shared/modelAdvisor'

const GB = 1024 ** 3
const round1 = (n: number): number => Math.round(n * 10) / 10

function run(cmd: string, args: string[], timeout = 4000): Promise<string> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 256 * 1024 }, (err, stdout) => resolve(err ? '' : String(stdout)))
  })
}

/** La tarjeta NVIDIA con más memoria (nvidia-smi viene con el controlador, en Windows y en Linux). */
export function parseNvidiaSmi(out: string): HardwareGpu | undefined {
  let best: HardwareGpu | undefined
  for (const line of out.split(/\r?\n/)) {
    const [name, mem] = line.split(',').map((x) => x.trim())
    const mib = Number(mem)
    if (!name || !Number.isFinite(mib) || mib <= 0) continue
    const vramGB = round1(mib / 1024)
    if (!best || vramGB > (best.vramGB ?? 0)) best = { kind: 'nvidia', name, vramGB }
  }
  return best
}

/** Las Radeon con las que trabaja Ollama (ROCm): RX 6800 en adelante, 7000, 9000, sus PRO W y los Ryzen AI Max. */
const OLLAMA_AMD_RE = /radeon.*\b(6[89][05]0|7[6-9]00|90[67]0|w6800|w7[5-9]00|v620|80[456]0s)\b/i

/** La Radeon con más memoria, de líneas «nombre|bytes de memoria». Windows y Linux dan ese dato en sitios distintos. */
export function parseRadeon(out: string): HardwareGpu | undefined {
  let best: HardwareGpu | undefined
  for (const line of out.split(/\r?\n/)) {
    const [name, mem] = line.split('|').map((x) => x.trim())
    const vramGB = round1(Number(mem) / GB)
    if (!name || !OLLAMA_AMD_RE.test(name) || !Number.isFinite(vramGB) || vramGB <= 0) continue
    if (!best || vramGB > (best.vramGB ?? 0)) best = { kind: 'amd', name: name.replace(/\(TM\)/gi, '').slice(0, 80), vramGB }
  }
  return best
}

/** «nombre|bytes» de cada tarjeta. En Windows, del registro del controlador (AdapterRAM se queda en 4 GB). */
async function radeonLines(): Promise<string> {
  if (process.platform === 'win32') {
    const key = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*'
    return run('powershell.exe', ['-NoProfile', '-Command', `Get-ItemProperty '${key}' -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.DriverDesc + '|' + [string]$_.'HardwareInformation.qwMemorySize' }`])
  }
  const lines: string[] = []
  const names = (await run('lspci', [])).split('\n').filter((l) => /vga|display|3d/i.test(l) && /amd|ati/i.test(l)).map((l) => l.replace(/\|/g, ' '))
  for (const card of await readdir('/sys/class/drm').catch(() => [] as string[])) {
    if (!/^card\d+$/.test(card)) continue
    const mem = await readFile(join('/sys/class/drm', card, 'device/mem_info_vram_total'), 'utf8').catch(() => '')
    if (mem.trim()) lines.push(`${names.shift() ?? ''}|${mem.trim()}`)
  }
  return lines.join('\n')
}

async function detectGpu(): Promise<HardwareGpu | undefined> {
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    const chip = (cpus()[0]?.model ?? '').trim() || 'Apple Silicon'
    return { kind: 'apple', name: chip }
  }
  if (process.platform === 'win32' || process.platform === 'linux') {
    const nv = parseNvidiaSmi(await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits']))
    if (nv) return nv
    const amd = parseRadeon(await radeonLines())
    if (amd) return amd
  }
  if (process.platform === 'win32') {
    // Intel o una Radeon antigua: solo el nombre (Ollama casi siempre usa la CPU con ellas).
    const out = await run('powershell.exe', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name'])
    const name = out.split(/\r?\n/).map((x) => x.trim()).find((x) => x && !/basic|microsoft|virtual|remote/i.test(x))
    if (name) return { kind: 'other', name: name.slice(0, 80) }
  }
  return undefined
}

async function freeDisk(): Promise<number | undefined> {
  try {
    // Los modelos de Ollama y LM Studio se guardan en la carpeta personal.
    const s = await statfs(homedir())
    return round1((s.bavail * s.bsize) / GB)
  } catch {
    return undefined
  }
}

let cache: { at: number; info: Promise<HardwareInfo> } | null = null

/** Lo que tiene este equipo (se mira como mucho cada 10 minutos: la tarjeta no cambia y el disco poco). */
export function detectHardware(): Promise<HardwareInfo> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.info
  const info = (async (): Promise<HardwareInfo> => {
    const [gpu, freeDiskGB] = await Promise.all([detectGpu(), freeDisk()])
    const list = cpus()
    return {
      platform: process.platform,
      arch: process.arch,
      cpu: (list[0]?.model ?? '').trim().slice(0, 80),
      cores: list.length,
      ramGB: round1(totalmem() / GB),
      ...(freeDiskGB !== undefined ? { freeDiskGB } : {}),
      ...(gpu ? { gpu } : {})
    }
  })()
  cache = { at: Date.now(), info }
  return info
}

/** Memoria que macOS puede dar ya (libre, inactiva, especulativa y purgable), de «vm_stat». */
export function parseVmStat(out: string): number | undefined {
  const page = Number(/page size of (\d+)/.exec(out)?.[1])
  if (!page) return undefined
  const pages = (name: string): number => Number(new RegExp(`Pages ${name}:\\s+(\\d+)`).exec(out)?.[1] ?? 0)
  const total = pages('free') + pages('inactive') + pages('speculative') + pages('purgeable')
  return total ? round1((total * page) / GB) : undefined
}

/**
 * RAM libre ahora mismo (no se guarda: cambia todo el rato). En Mac, `os.freemem` solo cuenta la que nadie ha tocado y
 * diría casi cero en un equipo desahogado; por eso «vm_stat».
 */
export async function freeRamGB(): Promise<number | undefined> {
  if (process.platform === 'darwin') return parseVmStat(await run('vm_stat', []))
  return round1(freemem() / GB)
}
