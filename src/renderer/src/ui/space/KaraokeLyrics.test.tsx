import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Lyrics } from '@shared/lyrics'
import { KaraokeLyrics } from './KaraokeLyrics'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

const lyrics: Lyrics = {
  found: true,
  synced: Array.from({ length: 10 }, (_, i) => ({ ms: i * 5000, text: `Línea ${i}` })),
  plain: null,
  source: 'lrclib'
}

describe('letra karaoke', () => {
  it('centra la línea que suena midiendo dentro de la lista (no desde el panel)', async () => {
    const scrolls: number[] = []
    // La lista está 450 px más abajo que el panel: con offsetTop la letra bajaba de más.
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(9999)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'OL' ? 300 : 20
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = this.tagName === 'OL' ? 450 : 450 + 36 + Number(this.parentElement ? [...this.parentElement.children].indexOf(this) : 0) * 34
      return { top, bottom: top + 20, left: 0, right: 0, width: 0, height: 20, x: 0, y: top, toJSON: () => ({}) } as DOMRect
    })
    HTMLElement.prototype.scrollTo = function (this: HTMLElement, opts?: ScrollToOptions | number) {
      if (typeof opts === 'object' && typeof opts.top === 'number') scrolls.push(opts.top)
    } as typeof HTMLElement.prototype.scrollTo
    await act(async () => root.render(<KaraokeLyrics lyrics={lyrics} position={() => 20_000} playing={false} showTranslation={false} />))
    // Línea 4: 36 + 4·34 = 172 px dentro de la lista; centrada en 300 px → 172 − 150 + 10 = 32.
    expect(scrolls.at(-1)).toBe(32)
  })
})
