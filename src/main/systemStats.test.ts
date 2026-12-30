import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import os from 'node:os'
import { cgroupResources, diskSpace, inCloudSpace, refreshCloudDisk, resetCloudDiskForTests, systemStats } from './systemStats'

describe('systemStats', () => {
  it('da la CPU entre 0 y 100 y la memoria usada sin pasar de la total', () => {
    systemStats()
    const s = systemStats()
    expect(s.cpu).toBeGreaterThanOrEqual(0)
    expect(s.cpu).toBeLessThanOrEqual(100)
    expect(s.memTotal).toBeGreaterThan(0)
    expect(s.memUsed).toBeLessThanOrEqual(s.memTotal)
    expect(s.cores).toBeGreaterThan(0)
  })

  it('da el disco de una carpeta que existe y nada si no se sabe', () => {
    const d = diskSpace(os.tmpdir())
    expect(d).not.toBeNull()
    expect(d!.free).toBeLessThanOrEqual(d!.total)
    expect(diskSpace(undefined)).toBeNull()
    expect(diskSpace('/esta/carpeta/no/existe/kywai')).toBeNull()
    const s = systemStats(os.tmpdir())
    expect(s.diskTotal).toBeGreaterThan(0)
  })
})

describe('systemStats en un espacio de kywai Cloud', () => {
  const GiB = 1024 ** 3
  const files = (usageUsec: number): Record<string, string> => ({
    '/sys/fs/cgroup/memory.max': String(2 * GiB),
    '/sys/fs/cgroup/memory.current': String(1.5 * GiB),
    '/sys/fs/cgroup/memory.stat': `anon 1\ninactive_file ${0.5 * GiB}\nactive_file 2`,
    '/sys/fs/cgroup/cpu.max': '200000 100000',
    '/sys/fs/cgroup/cpu.stat': `usage_usec ${usageUsec}\nuser_usec 1`
  })
  const reader = (f: Record<string, string>) => (p: string): string => {
    if (!(p in f)) throw new Error('no existe')
    return f[p]
  }
  const env = { KYWAI_VOZ_URL: 'https://cuenta.example/api/voz', KYWAI_VOZ_SECRETO: 'uid.g1.9999999999.' + 'a'.repeat(64) }

  it('da la RAM y la CPU del espacio, no las del servidor', () => {
    resetCloudDiskForTests()
    systemStats(undefined, { read: reader(files(0)), env: {}, now: 1_000 })
    // 1 s después, 1 s de CPU gastado entre 2 procesadores = 50 %
    const s = systemStats(undefined, { read: reader(files(1_000_000)), env: {}, now: 2_000 })
    expect(s.memTotal).toBe(Math.min(2 * GiB, os.totalmem()))
    expect(s.memUsed).toBe(Math.min(1 * GiB, s.memTotal))
    expect(s.cores).toBe(Math.min(2, os.cpus().length))
    if (os.cpus().length >= 2) expect(s.cpu).toBe(50)
    expect(s.space).toBeUndefined()
  })

  it('sin límites del contenedor no hay nada que leer', () => {
    expect(cgroupResources(reader({ '/sys/fs/cgroup/memory.max': 'max' }))).toBeNull()
    expect(cgroupResources(reader({}))).toBeNull()
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('el disco es el contratado en el portal; hasta que conteste no enseña el del servidor', async () => {
    resetCloudDiskForTests()
    const first = systemStats(os.tmpdir(), { read: reader({}), env })
    expect(first.space).toBe(true)
    expect(first.diskTotal).toBeUndefined()
    let asked = ''
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      asked = `${url} ${(init?.headers as Record<string, string>).Authorization}`
      return new Response(JSON.stringify({ discoUsado: 3 * GiB, discoTotal: 30 * GiB }))
    }) as typeof fetch
    resetCloudDiskForTests()
    await refreshCloudDisk(env, fakeFetch, Date.now())
    expect(asked).toBe(`https://cuenta.example/api/espacio/recursos Bearer ${env.KYWAI_VOZ_SECRETO}`)
    const s = systemStats(os.tmpdir(), { read: reader({}), env })
    expect(s.diskTotal).toBe(30 * GiB)
    expect(s.diskFree).toBe(27 * GiB)
    expect(inCloudSpace({})).toBe(false)
  })
})
