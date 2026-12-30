import { describe, expect, it } from 'vitest'
import { kywaiIaBase, kywaiIaInfo } from './kywaiIa'

const portal = { base: 'https://cuenta.kywai.app', token: 'kyl_prueba' }

function fakeFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; auth?: string }> = []
  const fn = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, auth: init?.headers?.Authorization })
    return { ok: status >= 200 && status < 300, status, json: async () => body }
  }
  return { fn, calls }
}

describe('créditos kywai para Hermes', () => {
  it('sin cuenta kywai pide enlazarla', async () => {
    expect(await kywaiIaInfo(null)).toMatchObject({ available: false, allowed: false, needsLink: true })
  })

  it('lee el estado del portal con el token de la cuenta y deja solo niveles conocidos', async () => {
    const { fn, calls } = fakeFetch(200, {
      enabled: true, allowed: true, credits: 296,
      niveles: [
        { id: 'kywai/equilibrado', modelo: 'anthropic/claude-sonnet-5.5', creditosPor10: 25.2, fuente: 'estimado' },
        { id: 'kywai/maximo', modelo: 'anthropic/claude-opus-5.5', creditosPor10: 14, fuente: 'medido' },
        { id: 'openai/otro', modelo: 'x', creditosPor10: 1, fuente: 'estimado' }
      ]
    })
    const info = await kywaiIaInfo(portal, fn)
    expect(calls[0]).toEqual({ url: 'https://cuenta.kywai.app/api/ia/estado', auth: 'Bearer kyl_prueba' })
    expect(info).toMatchObject({ available: true, allowed: true, needsLink: false, credits: 296 })
    expect(info.niveles.map((n) => [n.id, n.fuente])).toEqual([['kywai/equilibrado', 'estimado'], ['kywai/maximo', 'medido']])
  })

  it('prueba solo admin: disponible pero no permitido', async () => {
    const { fn } = fakeFetch(200, { enabled: true, allowed: false, credits: 10, niveles: [] })
    expect(await kywaiIaInfo(portal, fn)).toMatchObject({ available: true, allowed: false })
  })

  it('token caducado o portal caído', async () => {
    expect((await kywaiIaInfo(portal, fakeFetch(401, {}).fn)).needsLink).toBe(true)
    expect(await kywaiIaInfo(portal, fakeFetch(502, {}).fn)).toMatchObject({ available: false, needsLink: false })
    const boom = async () => { throw new Error('red') }
    expect((await kywaiIaInfo(portal, boom)).available).toBe(false)
  })

  it('Hermes va a la ruta compatible con OpenAI del portal', () => {
    expect(kywaiIaBase(portal)).toBe('https://cuenta.kywai.app/api/ia/v1')
  })
})
