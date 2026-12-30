import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAway, startAwayPause } from './awayPause'

describe('peluches quietos cuando kywai no está delante', () => {
  afterEach(() => vi.restoreAllMocks())

  it('está fuera si la ventana está oculta o sin foco', () => {
    expect(isAway({ hidden: false, hasFocus: () => true })).toBe(false)
    expect(isAway({ hidden: true, hasFocus: () => true })).toBe(true)
    expect(isAway({ hidden: false, hasFocus: () => false })).toBe(true)
  })

  it('marca la página al irse y la desmarca al volver', async () => {
    let focus = true
    vi.spyOn(document, 'hasFocus').mockImplementation(() => focus)
    const stop = startAwayPause()
    expect(document.documentElement.dataset.away).toBeUndefined()
    focus = false
    window.dispatchEvent(new Event('blur'))
    await new Promise((r) => setTimeout(r, 1))
    expect(document.documentElement.dataset.away).toBe('')
    focus = true
    window.dispatchEvent(new Event('focus'))
    await new Promise((r) => setTimeout(r, 1))
    expect(document.documentElement.dataset.away).toBeUndefined()
    stop()
  })
})
