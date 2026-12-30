import { describe, expect, it } from 'vitest'
import type { QuotaInfo } from '@shared/types'
import { DESCANSOS_SIN_CUOTA_MS, descansoSinCuota, ESPERA_SIN_HORA_MS, MARGEN_MS, MAX_ESPERA_MS, MAX_ESPERAS, planEsperaCuota, renuevaCuota } from './esperaCuota'

const now = 1_000_000_000_000

describe('esperaCuota', () => {
  it('espera hasta la renovación (más un margen) si llega pronto', () => {
    expect(planEsperaCuota({ now, resetsAt: now + 2 * 3_600_000, esperas: 0 })).toBe(now + 2 * 3_600_000 + MARGEN_MS)
  })

  it('sin hora conocida, vuelve a probar a los 15 min', () => {
    expect(planEsperaCuota({ now, resetsAt: null, esperas: 0 })).toBe(now + ESPERA_SIN_HORA_MS + MARGEN_MS)
  })

  it('no espera si la renovación queda lejos (un límite semanal) ni tras varias esperas', () => {
    expect(planEsperaCuota({ now, resetsAt: now + MAX_ESPERA_MS + 60_000, esperas: 0 })).toBeNull()
    expect(planEsperaCuota({ now, resetsAt: now + 60_000, esperas: MAX_ESPERAS })).toBeNull()
  })

  it('lee la hora de renovación del grupo de cuota, solo si es futura', () => {
    const qs = [{ id: 'claude', resetsAt: now + 1000 }, { id: 'codex', resetsAt: now - 1000 }] as QuotaInfo[]
    expect(renuevaCuota(qs, 'claude', now)).toBe(now + 1000)
    expect(renuevaCuota(qs, 'codex', now)).toBeNull()
    expect(renuevaCuota(qs, undefined, now)).toBeNull()
  })

  it('sin hora de renovación, cada vez que se queda sin cuota descansa más (15 min, 1 h, 3 h, 6 h)', () => {
    expect([0, 1, 2, 3, 9].map((seguidas) => descansoSinCuota({ now, resetsAt: null, seguidas }))).toEqual([
      DESCANSOS_SIN_CUOTA_MS[0], DESCANSOS_SIN_CUOTA_MS[1], DESCANSOS_SIN_CUOTA_MS[2], DESCANSOS_SIN_CUOTA_MS[3], DESCANSOS_SIN_CUOTA_MS[3]
    ])
    expect(DESCANSOS_SIN_CUOTA_MS[1]).toBe(60 * 60_000)
  })

  it('con hora de renovación conocida, descansa hasta entonces (con margen y como mucho un día)', () => {
    expect(descansoSinCuota({ now, resetsAt: now + 5 * 3_600_000, seguidas: 0 })).toBe(5 * 3_600_000 + MARGEN_MS)
    expect(descansoSinCuota({ now, resetsAt: now + 7 * 24 * 3_600_000, seguidas: 0 })).toBe(24 * 3_600_000)
    expect(descansoSinCuota({ now, resetsAt: now - 1000, seguidas: 1 })).toBe(DESCANSOS_SIN_CUOTA_MS[1])
  })
})
