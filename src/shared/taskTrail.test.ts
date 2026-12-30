import { describe, expect, it } from 'vitest'
import { bumpTrail, TRAIL_MAX } from './taskTrail'

describe('rastro de archivos de una tarea', () => {
  it('suma una vez por toque y deja arriba el último', () => {
    let t = bumpTrail(undefined, 'src/a.ts', 1000)
    t = bumpTrail(t, 'src/b.ts', 2000)
    t = bumpTrail(t, 'src/a.ts', 3000)
    expect(t).toEqual([
      { path: 'src/a.ts', n: 2, at: 3000 },
      { path: 'src/b.ts', n: 1, at: 2000 }
    ])
  })
  it('guarda solo los más recientes y no toca la lista original', () => {
    const first = bumpTrail(undefined, 'f0', 0)
    let t = first
    for (let i = 1; i < TRAIL_MAX + 3; i++) t = bumpTrail(t, `f${i}`, i)
    expect(t).toHaveLength(TRAIL_MAX)
    expect(t[0].path).toBe(`f${TRAIL_MAX + 2}`)
    expect(t.some((f) => f.path === 'f0')).toBe(false)
    expect(first).toEqual([{ path: 'f0', n: 1, at: 0 }])
  })
})
