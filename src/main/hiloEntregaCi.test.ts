// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '@shared/types'

const env = vi.hoisted(() => ({ solo: false, ajeno: false, hilo: {} as { ciFixes?: number }, enviado: [] as string[] }))
vi.mock('./config', () => ({ getConfig: () => ({ ...(env.solo ? { vigilarPr: true } : {}) }) }))
vi.mock('./events', () => ({ emit: () => {} }))
vi.mock('./projects', () => ({ workRoot: () => '/x', APP_DIRS: new Set() }))
vi.mock('./conversations', () => ({ inConversation: (_p: string, _c: string, fn: () => unknown) => fn(), hiloInfoOf: () => env.hilo, patchHilo: (_p: string, _c: string, fn: (h: object) => object) => void (env.hilo = fn(env.hilo)), conversationView: () => ({ tasks: [] }), listConversations: () => [] }))
vi.mock('./hilos', () => ({ sendToHilo: async (_p: string, _c: string, i: { text: string }) => (env.enviado.push(i.text), { runId: 'r' }) }))
vi.mock('./hiloRama', () => ({ hiloPrChecks: async () => ({ failing: [{ name: 'Pruebas' }], pending: 0, total: 1, number: 7, url: 'https://github.com/yo/repo/pull/7' }) }))
vi.mock('./diagnosticoPr', async (orig) => ({ ...(await orig<typeof import('./diagnosticoPr')>()), diagnosticarPr: async () => ({ ajeno: env.ajeno, comprobaciones: [{ nombre: 'Pruebas', fallos: [{ texto: 'suma mal', donde: 'src/a.ts:4' }] }] }) }))

import { watchHiloPr, type EntregaDeps } from './hiloEntrega'

describe('las comprobaciones en rojo del PR de un hilo', () => {
  let dichos: ChatMessage[]
  const mirar = async (): Promise<void> => {
    watchHiloPr('p', 'c', 'yo/repo', 'rama', { push: (m: ChatMessage) => void dichos.push(m) } as unknown as EntregaDeps, 2, 10)
    await vi.advanceTimersByTimeAsync(50)
  }
  beforeEach(() => {
    vi.useFakeTimers()
    Object.assign(env, { solo: false, ajeno: false, hilo: {}, enviado: [] })
    dichos = []
  })
  afterEach(() => vi.useRealTimers())

  it('de fábrica dicen qué falló, ofrecen «Hacerlo» y el hilo no trabaja solo', async () => {
    await mirar()
    expect(env.enviado).toEqual([])
    expect(dichos).toHaveLength(1)
    expect(dichos[0]!.text).toContain('src/a.ts:4 — suma mal')
    expect(dichos[0]!.ciOffer?.request).toContain('src/a.ts:4 — suma mal')
  })

  it('con el arreglo automático encendido, el hilo vuelve a trabajar dos veces como mucho', async () => {
    env.solo = true
    for (let i = 0; i < 3; i++) await mirar()
    expect(env.enviado).toHaveLength(2)
    expect(dichos).toHaveLength(1)
    expect(dichos[0]!.ciOffer).toBeUndefined()
  })

  it('si GitHub no las arrancó, solo lo cuentan', async () => {
    Object.assign(env, { solo: true, ajeno: true })
    await mirar()
    expect(env.enviado).toEqual([])
    expect(dichos[0]!.ciOffer).toBeUndefined()
  })
})
