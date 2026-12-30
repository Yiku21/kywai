// La memoria que de verdad puede usar kywai. Dentro de un contenedor (los espacios de kywai cloud tienen 2 GB),
// os.totalmem() devuelve la del servidor entero; el límite real está en el cgroup.

import { readFileSync } from 'node:fs'
import { cpus, totalmem } from 'node:os'

/** El límite del cgroup (v2 y luego v1), o null si no hay límite o no se puede leer. */
export function cgroupLimit(read: (path: string) => string = (p) => readFileSync(p, 'utf8')): number | null {
  for (const path of ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes']) {
    try {
      const raw = read(path).trim()
      const n = Number(raw)
      // «max» (v2) o un número enorme (v1, ≈ 2^63) es que no hay límite.
      if (raw === 'max' || !Number.isFinite(n) || n <= 0 || n >= 2 ** 60) return null
      return n
    } catch {
      // Ese archivo no existe (macOS, Windows o otra versión del cgroup): prueba el siguiente.
    }
  }
  return null
}

/** Lo menor entre la memoria del equipo y el límite del contenedor, si lo hay. */
export function usableMemory(): number {
  const limit = process.platform === 'linux' ? cgroupLimit() : null
  return limit ? Math.min(totalmem(), limit) : totalmem()
}

/** Los procesadores que de verdad puede usar kywai: en un contenedor, su cupo (cgroup v2 «200000 100000» = 2). */
export function usableCpus(read: (path: string) => string = (p) => readFileSync(p, 'utf8'), total = cpus().length || 4): number {
  try {
    const [quota, period] = read('/sys/fs/cgroup/cpu.max').trim().split(/\s+/).map(Number)
    if (quota! > 0 && period! > 0) return Math.max(1, Math.min(total, Math.round(quota! / period!)))
  } catch {
    // Sin contenedor (o cgroup v1): los del equipo.
  }
  return total
}
