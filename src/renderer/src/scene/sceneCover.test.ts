import { describe, expect, it } from 'vitest'
import { COVER_SELECTOR, sceneCovered } from './sceneCover'

describe('ventana encima del espacio 3D', () => {
  it('cuenta como tapado solo con un diálogo modal abierto', () => {
    const asked: string[] = []
    const doc = (found: boolean) => ({ querySelector: (sel: string) => (asked.push(sel), found ? ({} as Element) : null) })
    expect(sceneCovered(doc(true) as unknown as Document)).toBe(true)
    expect(sceneCovered(doc(false) as unknown as Document)).toBe(false)
    expect(asked).toEqual([COVER_SELECTOR, COVER_SELECTOR])
  })
})
