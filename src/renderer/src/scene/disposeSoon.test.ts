import { afterEach, describe, expect, it, vi } from 'vitest'
import { DISPOSE_DELAY_MS, disposeSoon } from './disposeSoon'

describe('disposeSoon', () => {
  afterEach(() => vi.useRealTimers())

  it('suelta lo viejo solo cuando el sustituto ya ha tenido tiempo de dibujarse', () => {
    vi.useFakeTimers()
    const a = { dispose: vi.fn() }
    const b = { dispose: vi.fn() }
    disposeSoon(a, null, b, undefined)
    vi.advanceTimersByTime(DISPOSE_DELAY_MS - 1)
    expect(a.dispose).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(a.dispose).toHaveBeenCalledTimes(1)
    expect(b.dispose).toHaveBeenCalledTimes(1)
  })
})
