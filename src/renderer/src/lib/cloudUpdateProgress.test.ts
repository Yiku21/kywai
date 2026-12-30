import { describe, expect, it } from 'vitest'
import { cloudUpdateProgress, withAskedAt } from './cloudUpdateProgress'

const base = { pending: true, cloud: true, version: '1.30.30' }

describe('barra de «Actualizar ahora» en kywai Cloud', () => {
  it('sin pulsar el botón no hay barra', () => {
    expect(cloudUpdateProgress(base, 1000)).toBeNull()
    expect(cloudUpdateProgress({ pending: false, pedido: 1 }, 1000)).toBeNull()
    expect(cloudUpdateProgress({ pending: true, pedido: 1 }, 1000)).toBeNull()
  })

  it('va por los pasos reales del servidor y nunca retrocede de paso', () => {
    const asked = cloudUpdateProgress({ ...base, pedido: 0 }, 3_000)!
    expect(asked.step).toBe(0)
    expect(asked.pct).toBeGreaterThan(3)
    expect(asked.pct).toBeLessThan(25)
    const copying = cloudUpdateProgress({ ...base, pedido: 0, paso: 'copiando', pasoDesde: 100_000 }, 100_000)!
    expect(copying.step).toBe(1)
    expect(copying.pct).toBe(25)
    const restarting = cloudUpdateProgress({ ...base, pedido: 0, paso: 'reiniciando', pasoDesde: 100_000 }, 110_000)!
    expect(restarting.step).toBe(2)
    expect(restarting.pct).toBeGreaterThan(65)
    expect(restarting.pct).toBeLessThan(95)
  })

  it('el tiempo que falta baja y no llega a cero antes de terminar', () => {
    const early = cloudUpdateProgress({ ...base, pedido: 0 }, 0)!
    const late = cloudUpdateProgress({ ...base, pedido: 0, paso: 'reiniciando', pasoDesde: 0 }, 10 * 60_000)!
    // 26 nov 2026: una actualización dura segundos, no 4 minutos.
    expect(early.secondsLeft).toBe(60)
    expect(late.secondsLeft).toBe(5)
    expect(late.pct).toBeLessThanOrEqual(95)
  })
})

describe('withAskedAt', () => {
  const base = { pending: true, cloud: true, version: '1.30.48' } as const
  it('la barra sale al momento con la hora del clic', () => {
    const p = withAskedAt({ ...base }, 1000)
    expect(p.pedido).toBe(1000)
    expect(cloudUpdateProgress(p, 1000)?.step).toBe(0)
  })
  it('lo que diga la app manda sobre la hora del clic', () => {
    expect(withAskedAt({ ...base, pedido: 500 }, 1000).pedido).toBe(500)
  })
  it('sin clic ni pedido no hay barra', () => {
    expect(cloudUpdateProgress(withAskedAt({ ...base }, null), 1000)).toBeNull()
  })
})
