import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetSeal, parseSeal, SEAL_URL, verifiedSeal } from './verifiedSeal'

const HOUR = 3600_000
const NOW = Date.UTC(2026, 10, 21, 12, 0, 0)
const lastNight = Math.round((NOW - 3 * HOUR) / 1000)

function answer(body: unknown, ok = true): typeof fetch {
  return vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })) as unknown as typeof fetch
}

describe('sello «Verificado»', () => {
  beforeEach(() => forgetSeal())

  it('lee qué agentes contestaron anoche y cuáles no', () => {
    expect(parseSeal({ ok: true, cuando: lastNight, version: '0.1.1200', agentes: { hermes: true, gemini: false } }, NOW)).toEqual({
      when: lastNight * 1000,
      agents: { hermes: true, gemini: false }
    })
  })

  it('un agente verificado no pierde el sello porque otra prueba de la noche fallara', () => {
    expect(parseSeal({ ok: false, cuando: lastNight, agentes: { kilo: true } }, NOW)?.agents).toEqual({ kilo: true })
  })

  it('una prueba de hace más de dos días ya no da sello', () => {
    const old = Math.round((NOW - 49 * HOUR) / 1000)
    expect(parseSeal({ ok: true, cuando: old, agentes: { hermes: true } }, NOW)).toBeNull()
    const recent = Math.round((NOW - 47 * HOUR) / 1000)
    expect(parseSeal({ ok: true, cuando: recent, agentes: { hermes: true } }, NOW)).not.toBeNull()
  })

  it('sin comprobador (nada probado) no hay etiquetas', () => {
    expect(parseSeal({ ok: false, cuando: 0, version: '', agentes: {} }, NOW)).toBeNull()
    expect(parseSeal({ ok: true, cuando: lastNight, agentes: {} }, NOW)).toBeNull()
  })

  it('no se fía de lo que no es lo esperado', () => {
    for (const data of [null, 'hola', 7, [], { cuando: 'ayer', agentes: { hermes: true } }, { cuando: lastNight }, { cuando: lastNight, agentes: ['hermes'] }]) {
      expect(parseSeal(data, NOW)).toBeNull()
    }
    // Una fecha del futuro, un nombre raro o un valor que no es sí/no se descartan.
    expect(parseSeal({ cuando: Math.round((NOW + 5 * HOUR) / 1000), agentes: { hermes: true } }, NOW)).toBeNull()
    expect(parseSeal({ cuando: lastNight, agentes: { hermes: true, '<b>': true, Claude: true, codex: 'sí', aider: 1 } }, NOW)?.agents).toEqual({ hermes: true })
  })

  it('pregunta una vez y guarda la respuesta unas horas', async () => {
    const fetcher = answer({ ok: true, cuando: lastNight, agentes: { hermes: true } })
    let now = NOW
    expect(await verifiedSeal(fetcher, () => now)).toEqual({ when: lastNight * 1000, agents: { hermes: true } })
    now += 2 * HOUR
    expect((await verifiedSeal(fetcher, () => now))?.agents.hermes).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(vi.mocked(fetcher).mock.calls[0][0]).toBe(SEAL_URL)
    now += 5 * HOUR
    await verifiedSeal(fetcher, () => now)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('dos ventanas que preguntan a la vez comparten la misma consulta', async () => {
    const fetcher = answer({ ok: true, cuando: lastNight, agentes: { hermes: true } })
    const [a, b] = await Promise.all([verifiedSeal(fetcher, () => NOW), verifiedSeal(fetcher, () => NOW)])
    expect(a).toEqual(b)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('sin red no hay sello, y lo reintenta pronto', async () => {
    const down = vi.fn(async () => {
      throw new Error('sin red')
    }) as unknown as typeof fetch
    let now = NOW
    expect(await verifiedSeal(down, () => now)).toBeNull()
    now += 5 * 60_000
    expect(await verifiedSeal(down, () => now)).toBeNull()
    expect(down).toHaveBeenCalledTimes(1)
    now += 20 * 60_000
    const up = answer({ ok: true, cuando: lastNight, agentes: { hermes: true } })
    expect((await verifiedSeal(up, () => now))?.agents).toEqual({ hermes: true })
  })

  it('un error del servidor tampoco da sello', async () => {
    expect(await verifiedSeal(answer({ agentes: { hermes: true }, cuando: lastNight }, false), () => NOW)).toBeNull()
  })

  it('lo guardado caduca aunque no se haya vuelto a preguntar', async () => {
    const almostOld = Math.round((NOW - 45 * HOUR) / 1000)
    const fetcher = answer({ ok: true, cuando: almostOld, agentes: { hermes: true } })
    let now = NOW
    expect(await verifiedSeal(fetcher, () => now)).not.toBeNull()
    now += 4 * HOUR
    expect(await verifiedSeal(fetcher, () => now)).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
