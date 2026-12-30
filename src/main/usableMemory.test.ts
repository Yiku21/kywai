import { describe, expect, it } from 'vitest'
import { cgroupLimit, usableCpus } from './usableMemory'

const files = (o: Record<string, string>) => (p: string): string => {
  if (p in o) return o[p]
  throw new Error('ENOENT')
}

describe('procesadores que puede usar kywai', () => {
  it('en un contenedor, su cupo; si no, los del equipo', () => {
    expect(usableCpus(files({ '/sys/fs/cgroup/cpu.max': '200000 100000\n' }), 32)).toBe(2)
    expect(usableCpus(files({ '/sys/fs/cgroup/cpu.max': '50000 100000' }), 32)).toBe(1)
    expect(usableCpus(files({ '/sys/fs/cgroup/cpu.max': 'max 100000' }), 32)).toBe(32)
    expect(usableCpus(files({}), 8)).toBe(8)
  })
})

describe('memoria que puede usar kywai', () => {
  it('lee el límite del contenedor (cgroup v2 y v1)', () => {
    expect(cgroupLimit(files({ '/sys/fs/cgroup/memory.max': '2147483648\n' }))).toBe(2 * 1024 ** 3)
    expect(cgroupLimit(files({ '/sys/fs/cgroup/memory/memory.limit_in_bytes': '1073741824' }))).toBe(1024 ** 3)
  })

  it('sin límite o fuera de un contenedor, null', () => {
    expect(cgroupLimit(files({ '/sys/fs/cgroup/memory.max': 'max' }))).toBeNull()
    expect(cgroupLimit(files({ '/sys/fs/cgroup/memory/memory.limit_in_bytes': '9223372036854771712' }))).toBeNull()
    expect(cgroupLimit(files({}))).toBeNull()
  })
})
