import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConversationSummary } from '@shared/types'

const listConversations = vi.fn()
vi.mock('@/lib/api', async (original) => ({ ...(await original<typeof import('@/lib/api')>()), api: { listConversations: (id: string) => listConversations(id) } }))
const { useHilos } = await import('./useHilos')
const { useCowork } = await import('@/store/cowork')

function renderHook<T>(hook: () => T): { result: { current: T }; unmount: () => void } {
  const result = {} as { current: T }
  function Probe(): null {
    result.current = hook()
    return null
  }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Probe />))
  return { result, unmount: () => act(() => root.unmount()) }
}

const chat = (id: string, hilo = true) => ({ id, title: id, ...(hilo ? { hilo: { state: 'listo' } } : {}) }) as unknown as ConversationSummary
const flush = () => act(async () => void (await Promise.resolve()))
const tick = () => useCowork.setState((s) => ({ conversationsTick: s.conversationsTick + 1 }))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  listConversations.mockReset().mockResolvedValue([chat('principal', false), chat('a')])
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useHilos', () => {
  it('muchos a la vez hacen una sola petición, y otra sola con cada aviso', async () => {
    const all = Array.from({ length: 10 }, () => renderHook(() => useHilos('p1')))
    await flush()
    expect(listConversations).toHaveBeenCalledTimes(1)
    for (const h of all) expect(h.result.current.map((c) => c.id)).toEqual(['a'])
    listConversations.mockResolvedValue([chat('a'), chat('b')])
    act(tick)
    await flush()
    expect(listConversations).toHaveBeenCalledTimes(2)
    for (const h of all) expect(h.result.current.map((c) => c.id)).toEqual(['a', 'b'])
    for (const h of all) h.unmount()
    act(tick)
    expect(listConversations).toHaveBeenCalledTimes(2)
  })

  it('una ráfaga de tareas la pide como mucho una vez por segundo', async () => {
    vi.useFakeTimers()
    const h = renderHook(() => useHilos('p1'))
    await flush()
    for (let i = 0; i < 5; i++) act(() => useCowork.setState((s) => ({ taskStatusTick: s.taskStatusTick + 1 })))
    expect(listConversations).toHaveBeenCalledTimes(1)
    await act(async () => void vi.advanceTimersByTime(1000))
    expect(listConversations).toHaveBeenCalledTimes(2)
    h.unmount()
  })

  it('una respuesta vieja que llega tarde no pisa a la nueva', async () => {
    let late: (v: ConversationSummary[]) => void = () => undefined
    listConversations.mockReturnValueOnce(new Promise((r) => (late = r)))
    const h = renderHook(() => useHilos('p1'))
    act(tick)
    await flush()
    await act(async () => late([chat('vieja')]))
    expect(h.result.current.map((c) => c.id)).toEqual(['a'])
    h.unmount()
  })

  it('sin proyecto no pide nada', () => {
    const h = renderHook(() => useHilos(undefined))
    expect(h.result.current).toEqual([])
    expect(listConversations).not.toHaveBeenCalled()
    h.unmount()
  })
})
