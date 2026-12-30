import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { InboxItem } from '@shared/types'
import { CALL_GAP_MS, WAIT_MS, WaitingCall, callText, dueCalls } from './waitingCall'

const item = (id: string, kind: InboxItem['kind'], createdAt: number, extra: Partial<InboxItem> = {}): InboxItem => ({ id, kind, title: `Aviso ${id}`, actions: [], createdAt, ...extra }) as InboxItem

describe('nota de voz si algo espera en «Te necesita»', () => {
  const now = 10 * 60 * 60_000
  it('solo los que piden algo, abiertos, de más de 30 min y no llamados ya', () => {
    const items = [
      item('a', 'question', now - WAIT_MS - 1),
      item('b', 'done', now - WAIT_MS - 1),
      item('c', 'plan', now - 5 * 60_000),
      item('d', 'blocked', now - 2 * WAIT_MS),
      item('e', 'permission', now - 2 * WAIT_MS, { resolvedAt: now }),
      item('f', 'question', now - 2 * WAIT_MS, { dismissedAt: now })
    ]
    expect(dueCalls(items, new Set(), 0, now).map((i) => i.id)).toEqual(['d', 'a'])
    expect(dueCalls(items, new Set(['d']), 0, now).map((i) => i.id)).toEqual(['a'])
    // Como mucho una nota por hora.
    expect(dueCalls(items, new Set(), now - CALL_GAP_MS + 1, now)).toEqual([])
  })

  it('el texto dice cuántos y cuál es el más antiguo', () => {
    const one = callText([item('a', 'question', now - 45 * 60_000)], now)
    expect(one.spoken).toMatch(/45 minutos: Aviso a/)
    expect(one.text).toMatch(/• Aviso a/)
    expect(callText([item('a', 'question', now - WAIT_MS), item('b', 'plan', now - WAIT_MS)], now).spoken).toMatch(/2 cosas/)
  })

  it('manda voz y texto una vez; sin voz, solo el texto', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'llamada-'))
    let t = now
    const send = vi.fn(() => true)
    const speak = vi.fn(async (_text: string, _l: string, wav: string) => writeFileSync(wav, 'RIFF'))
    const toOgg = vi.fn(async (_wav: string, ogg: string) => (writeFileSync(ogg, 'OggS'), true))
    const items = [item('a', 'question', now - WAIT_MS - 1)]
    const call = new WaitingCall({ openInbox: () => items, canCall: () => true, send, speak, toOgg, dir, now: () => t })
    expect(await call.check()).toBe(true)
    expect(send).toHaveBeenCalledWith(expect.stringMatching(/Aviso a/), join(dir, 'aviso-voz.ogg'))
    expect(await call.check()).toBe(false)
    expect(existsSync(join(dir, 'avisos-voz.json'))).toBe(true)
    // Al reiniciar recuerda a quién ya llamó.
    t += CALL_GAP_MS
    const again = new WaitingCall({ openInbox: () => items, canCall: () => true, send, speak, toOgg, dir, now: () => t })
    expect(await again.check()).toBe(false)
    items.push(item('b', 'plan', t - WAIT_MS))
    speak.mockRejectedValueOnce(new Error('sin voces'))
    expect(await again.check()).toBe(true)
    expect(send).toHaveBeenLastCalledWith(expect.stringMatching(/Aviso b/), undefined)
    // Sin Telegram conectado no hace nada.
    const off = new WaitingCall({ openInbox: () => items, canCall: () => false, send, speak, toOgg, dir: mkdtempSync(join(tmpdir(), 'llamada-')), now: () => t })
    expect(await off.check()).toBe(false)
  })
})
