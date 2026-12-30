import fs from 'node:fs'
import os from 'node:os'
import type { SystemStats } from '@shared/types'
import { portalBase } from './cloudToken'

type Read = (path: string) => string
const readFile: Read = (p) => fs.readFileSync(p, 'utf8')

let last: { idle: number; total: number } | null = null
let lastCgroup: { usage: number; at: number } | null = null

function cpuTimes(): { idle: number; total: number } {
  let idle = 0
  let total = 0
  for (const c of os.cpus()) {
    const t = c.times
    idle += t.idle
    total += t.user + t.nice + t.sys + t.idle + t.irq
  }
  return { idle, total }
}

/** Lee un archivo del cgroup como texto, o null si no existe (macOS, Windows o fuera de un contenedor). */
function tryRead(read: Read, path: string): string | null {
  try {
    return read(path).trim()
  } catch {
    return null
  }
}

/** Un número de bytes «de verdad»: «max» o los ≈2^63 de cgroup v1 son «sin límite». */
function limitOf(raw: string | null): number | null {
  if (raw == null || raw === 'max') return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 && n < 2 ** 60 ? n : null
}

/**
 * La RAM y los procesadores del contenedor donde corre el motor (los espacios de kywai Cloud: 2/4/6 GB y 2/3/4 CPU según
 * el plan). Fuera de un contenedor con límites devuelve null y se usan los del equipo. La memoria usada se cuenta como
 * `docker stats`: lo que gasta el contenedor menos la caché de archivos que el sistema puede soltar.
 */
export function cgroupResources(read: Read = readFile): { memLimit: number; memUsed: number; cpus: number | null; usageUsec: number | null } | null {
  // cgroup v2
  const memLimit2 = limitOf(tryRead(read, '/sys/fs/cgroup/memory.max'))
  if (memLimit2) {
    const current = Number(tryRead(read, '/sys/fs/cgroup/memory.current') ?? NaN)
    const stat = tryRead(read, '/sys/fs/cgroup/memory.stat') ?? ''
    const inactive = Number(/^inactive_file (\d+)$/m.exec(stat)?.[1] ?? 0)
    const cpuMax = tryRead(read, '/sys/fs/cgroup/cpu.max')?.split(/\s+/)
    const quota = cpuMax && cpuMax[0] !== 'max' ? Number(cpuMax[0]) / Number(cpuMax[1] || 100000) : null
    const usage = /^usage_usec (\d+)$/m.exec(tryRead(read, '/sys/fs/cgroup/cpu.stat') ?? '')?.[1]
    if (!Number.isFinite(current)) return null
    return {
      memLimit: memLimit2,
      memUsed: Math.min(memLimit2, Math.max(0, current - inactive)),
      cpus: quota && Number.isFinite(quota) && quota > 0 ? quota : null,
      usageUsec: usage ? Number(usage) : null
    }
  }
  // cgroup v1
  const memLimit1 = limitOf(tryRead(read, '/sys/fs/cgroup/memory/memory.limit_in_bytes'))
  if (memLimit1) {
    const current = Number(tryRead(read, '/sys/fs/cgroup/memory/memory.usage_in_bytes') ?? NaN)
    const stat = tryRead(read, '/sys/fs/cgroup/memory/memory.stat') ?? ''
    const inactive = Number(/^total_inactive_file (\d+)$/m.exec(stat)?.[1] ?? 0)
    const q = Number(tryRead(read, '/sys/fs/cgroup/cpu/cpu.cfs_quota_us') ?? -1)
    const period = Number(tryRead(read, '/sys/fs/cgroup/cpu/cpu.cfs_period_us') ?? 100000)
    const ns = tryRead(read, '/sys/fs/cgroup/cpuacct/cpuacct.usage')
    if (!Number.isFinite(current)) return null
    return {
      memLimit: memLimit1,
      memUsed: Math.min(memLimit1, Math.max(0, current - inactive)),
      cpus: q > 0 && period > 0 ? q / period : null,
      usageUsec: ns ? Number(ns) / 1000 : null
    }
  }
  return null
}

/** Espacio libre y total del disco donde está `dir` (la carpeta de trabajo de kywai); null si no se puede saber. */
export function diskSpace(dir: string | undefined): { free: number; total: number } | null {
  if (!dir) return null
  try {
    const st = fs.statfsSync(dir)
    const total = st.blocks * st.bsize
    if (!(total > 0)) return null
    return { free: st.bavail * st.bsize, total }
  } catch {
    return null
  }
}

// ── kywai Cloud: el disco contratado de tu espacio, que sabe el portal ──────────────────────────────────────────────
type Env = Record<string, string | undefined>
const CLOUD_DISK_MS = 5 * 60 * 1000
let cloudDisk: { used: number; total: number } | null = null
let cloudDiskAt = 0
let cloudDiskBusy = false

/** ¿Este motor es un espacio de kywai Cloud? (tiene la dirección del portal y su token). */
export function inCloudSpace(env: Env = process.env): boolean {
  return Boolean(portalBase(env) && env.KYWAI_VOZ_SECRETO?.trim())
}

/** Pide al portal el disco de tu espacio (lo contratado y lo usado). Cada 5 min como mucho, sin esperar a la respuesta. */
export function refreshCloudDisk(env: Env = process.env, doFetch: typeof fetch = fetch, now = Date.now()): Promise<void> {
  const base = portalBase(env)
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!base || !token || cloudDiskBusy || now - cloudDiskAt < CLOUD_DISK_MS) return Promise.resolve()
  cloudDiskBusy = true
  cloudDiskAt = now
  return doFetch(`${base}/api/espacio/recursos`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })
    .then(async (r) => {
      if (!r.ok) return
      const v = (await r.json()) as { discoUsado?: unknown; discoTotal?: unknown }
      const used = Number(v.discoUsado)
      const total = Number(v.discoTotal)
      if (Number.isFinite(used) && used >= 0 && Number.isFinite(total) && total > 0) cloudDisk = { used, total }
    })
    .catch(() => undefined)
    .finally(() => {
      cloudDiskBusy = false
    })
}

/** Solo para las pruebas. */
export function resetCloudDiskForTests(): void {
  cloudDisk = null
  cloudDiskAt = 0
  cloudDiskBusy = false
  last = null
  lastCgroup = null
}

/**
 * Uso de CPU, memoria y disco para la barra de estado de abajo. En un espacio de kywai Cloud son los de TU espacio (la
 * RAM y los procesadores de tu plan, el disco que tienes contratado), nunca los del servidor entero. En tu equipo, los
 * de tu equipo. La CPU se mide entre una llamada y la siguiente. Solo números: nada de procesos ni rutas.
 */
export function systemStats(dir?: string, opts: { read?: Read; env?: Env; now?: number } = {}): SystemStats {
  const read = opts.read ?? readFile
  const env = opts.env ?? process.env
  const now = opts.now ?? Date.now()
  const cg = process.platform === 'linux' || opts.read ? cgroupResources(read) : null
  const hostCores = os.cpus().length
  const cores = cg?.cpus ? Math.min(cg.cpus, hostCores) : hostCores

  let cpu: number
  if (cg && cg.usageUsec != null) {
    const prev = lastCgroup
    lastCgroup = { usage: cg.usageUsec, at: now }
    const wallUsec = prev ? (now - prev.at) * 1000 : 0
    cpu = prev && wallUsec > 0 ? Math.round((100 * (cg.usageUsec - prev.usage)) / (wallUsec * cores)) : 0
  } else {
    const t = cpuTimes()
    const base = last ?? { idle: 0, total: 0 }
    last = t
    const total = t.total - base.total
    cpu = total > 0 ? Math.round(100 * (1 - (t.idle - base.idle) / total)) : 0
  }

  const memTotal = cg ? Math.min(cg.memLimit, os.totalmem()) : os.totalmem()
  const memUsed = cg ? Math.min(cg.memUsed, memTotal) : memTotal - os.freemem()

  const cloud = inCloudSpace(env)
  let disk: { free: number; total: number } | null
  if (cloud) {
    void refreshCloudDisk(env)
    // Hasta que el portal conteste no se enseña nada: el disco del contenedor es el del servidor entero.
    disk = cloudDisk ? { free: Math.max(0, cloudDisk.total - cloudDisk.used), total: cloudDisk.total } : null
  } else {
    disk = diskSpace(dir)
  }
  return {
    cpu: Math.min(100, Math.max(0, cpu)),
    memUsed,
    memTotal,
    cores: Math.round(cores * 10) / 10,
    ...(disk ? { diskFree: disk.free, diskTotal: disk.total } : {}),
    ...(cloud ? { space: true } : {})
  }
}
