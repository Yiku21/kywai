import { describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ clipboard: {}, Notification: class {} }))

import { pasteCommand } from './dictation'

describe('dictado con atajo global', () => {
  it('cómo se pulsa «pegar» en cada sistema', () => {
    expect(pasteCommand('darwin')?.cmd).toBe('osascript')
    expect(pasteCommand('win32')?.args.join(' ')).toContain("SendKeys('^v')")
    expect(pasteCommand('linux', { WAYLAND_DISPLAY: 'wayland-0' })?.cmd).toBe('wtype')
    expect(pasteCommand('linux', { DISPLAY: ':0' })).toEqual({ cmd: 'xdotool', args: ['key', '--clearmodifiers', 'ctrl+v'] })
    expect(pasteCommand('linux', {})).toBeNull()
  })
})
