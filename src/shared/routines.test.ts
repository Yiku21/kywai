import { describe, expect, it } from 'vitest'
import { dayKey, monthGrid, routineSlots } from './routines'

describe('calendario de rutinas', () => {
  const base = { enabled: true, lastSlotAt: undefined, scheduleFrom: 0, createdAt: 0 }
  const at = (m: number, d: number, h = 0, min = 0): number => new Date(2026, m - 1, d, h, min).getTime()
  const NOW = at(11, 29, 10)

  it('proyecta lo que falta de las rutinas con horario y nada de lo que no tiene hora', () => {
    const slots = routineSlots(
      [
        { ...base, id: 'a', name: 'Diaria', trigger: { type: 'daily', time: '09:00' } as const },
        { ...base, id: 'b', name: 'Lunes', trigger: { type: 'weekly', days: [1], time: '08:30' } as const },
        { ...base, id: 'c', name: 'Hook', trigger: { type: 'webhook' } as const },
        { ...base, id: 'd', name: 'Una vez', trigger: { type: 'once', date: '2026-12-03', time: '18:00' } as const }
      ],
      at(11, 29),
      at(12, 7),
      NOW
    )
    // Hoy a las 9 ya pasó; desde mañana, cada día a las 9 (30 nov a 6 dic).
    expect(slots.filter((s) => s.routineId === 'a').map((s) => new Date(s.at).getDate())).toEqual([30, 1, 2, 3, 4, 5, 6])
    expect(slots.filter((s) => s.routineId === 'b').map((s) => new Date(s.at).toISOString().slice(0, 10) && new Date(s.at).getDay() + ':' + new Date(s.at).getDate())).toEqual(['1:30'])
    expect(slots.some((s) => s.routineId === 'c')).toBe(false)
    expect(slots.filter((s) => s.routineId === 'd')).toHaveLength(1)
    expect(slots.every((s) => s.kind === 'next')).toBe(true)
    // Ordenadas por hora.
    expect([...slots].sort((x, y) => x.at - y.at)).toEqual(slots)
  })

  it('las apagadas salen atenuadas pero cada N horas solo si están encendidas; el historial sale como pasado', () => {
    const interval = { ...base, id: 'i', name: 'Cada 6 h', trigger: { type: 'interval', hours: 6 } as const, scheduleFrom: NOW }
    const on = routineSlots([interval], at(11, 29), at(11, 30, 12), NOW)
    expect(on.map((s) => s.at - NOW)).toEqual([6, 12, 18, 24].map((h) => h * 3_600_000))
    expect(routineSlots([{ ...interval, enabled: false }], at(11, 29), at(12, 5), NOW)).toEqual([])
    const off = routineSlots([{ ...base, enabled: false, id: 'o', name: 'Apagada', trigger: { type: 'daily', time: '12:00' } as const }], at(11, 29), at(11, 31), NOW)
    expect(off.map((s) => [s.enabled, s.kind])).toEqual([[false, 'next'], [false, 'next']])
    const past = routineSlots([{ ...base, id: 'p', name: 'Con historial', trigger: { type: 'webhook' } as const, runs: [{ at: at(11, 20, 9), status: 'ok', reason: 'webhook' }, { at: at(10, 1, 9), status: 'failed', reason: 'webhook' }] }], at(11, 1), at(12, 1), NOW)
    expect(past).toEqual([{ routineId: 'p', name: 'Con historial', at: at(11, 20, 9), enabled: true, kind: 'past', status: 'ok' }])
  })

  it('el mes se dibuja en 6 semanas de lunes a domingo', () => {
    const g = monthGrid(2026, 10) // noviembre de 2026 empieza en domingo
    expect(g).toHaveLength(42)
    expect(g[0].getDay()).toBe(1)
    expect(dayKey(g[0])).toBe('2026-10-26')
    expect(dayKey(g[6])).toBe('2026-11-01')
    expect(dayKey(g[41])).toBe('2026-12-06')
    expect(g.filter((d) => d.getMonth() === 10)).toHaveLength(30)
    expect(monthGrid(2026, 5)[0].getDay()).toBe(1)
  })
})
