import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMusic } from '@/lib/music'
import { MusicPanel } from './MusicPanel'

const ytmrs = vi.hoisted(() => vi.fn(async () => ({ supported: false, installed: false, running: false, remote: false })))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  isWeb: true,
  isCloud: true,
  api: { ytmrs }
}))

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  localStorage.setItem('aicowork.music.source.v1', 'ytmrs')
  useMusic.setState({ open: true, mini: false, bar: false, videoId: null, tracks: {}, status: 'idle', queue: [], index: -1 })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
})

it('en kywai Cloud, quien tenía ytm-rs elegida ve YouTube, que suena en la ventana, y ytm-rs no se ofrece', async () => {
  await act(async () => root.render(<MusicPanel />))
  const pick = host.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement
  expect(pick.textContent).toBe('YouTube')
  expect(host.textContent).not.toContain('ábrela desde la app de escritorio')
  expect(ytmrs).not.toHaveBeenCalled()
  await act(async () => pick.click())
  const items = [...host.querySelectorAll('[role="menuitem"]')].map((b) => b.querySelector('span')?.textContent)
  expect(items).toEqual(['Radios'])
})
