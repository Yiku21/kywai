import { describe, expect, it } from 'vitest'
import { enTurno, llegoAlTope, pctGastado, sumarGasto, turnoCerca, turnoValido } from './turnoNoche'
import type { QuotaInfo } from './types'

const a = (iso: string): number => Date.parse(iso)
const q = (id: string, extra: Partial<QuotaInfo>): QuotaInfo => ({ id, label: id, remainingPct: null, ...extra }) as QuotaInfo

describe('turno de noche', () => {
  it('solo acepta horas y topes con sentido', () => {
    expect(turnoValido({ desde: 23, hasta: 7, tope: 20, zona: 'America/Chicago' })).toEqual({ desde: 23, hasta: 7, tope: 20, zona: 'America/Chicago' })
    for (const mal of [null, { desde: 23, hasta: 23, tope: 20 }, { desde: 24, hasta: 7, tope: 20 }, { desde: 23, hasta: 7, tope: 0 }, { desde: 23, hasta: 7 }]) expect(turnoValido(mal)).toBeNull()
  })

  it('cruza la medianoche en la zona del usuario', () => {
    const t = { desde: 23, hasta: 7, tope: 20, zona: 'America/Chicago' }
    expect(enTurno(t, a('2026-12-28T05:30:00Z'))).toBe(true) // 23:30
    expect(enTurno(t, a('2026-12-28T12:59:00Z'))).toBe(true) // 6:59
    expect(enTurno(t, a('2026-12-28T13:00:00Z'))).toBe(false) // 7:00
    expect(turnoCerca(t, a('2026-12-28T02:00:00Z'), 4)).toBe(true) // 20:00
    expect(turnoCerca(t, a('2026-12-28T00:00:00Z'), 4)).toBe(false) // 18:00
  })

  it('suma lo que baja y no descuenta cuando la cuota se renueva', () => {
    let g = sumarGasto({}, [q('claude', { remainingPct: 12 })])
    g = sumarGasto(g, [q('claude', { remainingPct: 4 })])
    g = sumarGasto(g, [q('claude', { remainingPct: 100 })])
    g = sumarGasto(g, [q('claude', { remainingPct: 93 })])
    expect(pctGastado(g.claude!)).toBe(15)
    expect(llegoAlTope(g, 20)).toBeNull()
    expect(llegoAlTope(g, 15)?.label).toBe('claude')
  })

  it('los créditos cuentan sobre lo que había al empezar, y lo ilimitado no cuenta', () => {
    const libre = q('local', { unlimited: true, remainingPct: 100 })
    let g = sumarGasto({}, [q('kywai', { credits: { total: 200 } as QuotaInfo['credits'] }), libre])
    g = sumarGasto(g, [q('kywai', { credits: { total: 150 } as QuotaInfo['credits'] }), libre])
    expect(pctGastado(g.kywai!)).toBe(25)
    expect(g.local).toBeUndefined()
  })
})
