import { describe, expect, it } from 'vitest'
import { isRepeatable, repeatCount, repeatRhythm, requestRhythm, requestSimilarity, rhythmCommand, templateNameFrom } from './repeatRequests'
import { parseRoutineCommand } from './routines'
import type { RoutineTrigger } from './types'

const now = Date.UTC(2026, 10, 22)
const day = 86_400_000

describe('encargos que se repiten', () => {
  it('cuenta las peticiones parecidas aunque cambien detalles', () => {
    const past = [
      { text: 'Hazme el informe semanal de ventas de la tienda con los productos que más se venden', at: now - 14 * day },
      { text: 'prepara el informe semanal de ventas de la tienda y los productos que mas venden', at: now - 7 * day },
      { text: 'Escribe un poema sobre el mar', at: now - 2 * day }
    ]
    expect(repeatCount('Prepárame el informe semanal de ventas de la tienda con los productos más vendidos', past, now)).toBe(2)
  })

  it('lo viejo, las órdenes y lo muy corto no cuentan', () => {
    const past = [{ text: 'revisa las dependencias del proyecto y avisa de fallos de seguridad', at: now - 90 * day }]
    expect(repeatCount('revisa las dependencias del proyecto y avisa de fallos de seguridad', past, now)).toBe(0)
    expect(isRepeatable('/video el mar')).toBe(false)
    expect(isRepeatable('hola')).toBe(false)
  })

  it('peticiones distintas no se parecen', () => {
    expect(requestSimilarity('arregla el fallo del login en la web', 'haz un vídeo vertical sobre gatos')).toBe(0)
  })

  it('nombre corto para el botón', () => {
    expect(templateNameFrom('prepara el informe semanal de ventas de la tienda con los productos')).toBe('Prepara el informe semanal de ventas de')
    expect(templateNameFrom('revisa https://x.com/a y dime qué falla').length).toBeLessThanOrEqual(40)
  })
})

describe('ritmo de lo que se repite', () => {
  // 23 nov 2026 es lunes. Hora local, como las rutinas.
  const at = (d: number, h = 9, m = 10): number => new Date(2026, 10, d, h, m).getTime()

  it('el mismo día de la semana, tres semanas seguidas', () => {
    expect(repeatRhythm([at(9), at(16, 10, 0), at(23, 9, 40)])).toEqual({ type: 'weekly', days: [1], time: '09:30' })
  })

  it('días seguidos: entre semana, de lunes a viernes; con fin de semana, cada día', () => {
    expect(repeatRhythm([at(24), at(25), at(26)])).toEqual({ type: 'weekly', days: [1, 2, 3, 4, 5], time: '09:00' })
    expect(repeatRhythm([at(19), at(20), at(23)])).toEqual({ type: 'weekly', days: [1, 2, 3, 4, 5], time: '09:00' })
    expect(repeatRhythm([at(20), at(21), at(22)])).toEqual({ type: 'daily', time: '09:00' })
  })

  it('sin ritmo claro no propone nada', () => {
    expect(repeatRhythm([at(23, 9), at(23, 10), at(23, 11)])).toBeNull()
    expect(repeatRhythm([at(2), at(11), at(23)])).toBeNull()
    expect(repeatRhythm([at(9, 9), at(16, 20), at(23, 9)])).toBeNull()
    expect(repeatRhythm([at(16), at(23)])).toBeNull()
    expect(repeatRhythm([at(14), at(17), at(18)])).toBeNull()
  })

  it('mira las últimas veces, no una suelta de hace tiempo', () => {
    expect(repeatRhythm([at(3), at(9), at(16), at(23)])).toMatchObject({ type: 'weekly', days: [1] })
  })

  it('un arreglo que no acaba de salir no es una costumbre', () => {
    const past = (text: string) => [{ text, at: at(24) }, { text, at: at(25) }]
    const fix = 'Arregla el botón de guardar del formulario de clientes'
    expect(requestRhythm(fix, past(fix), at(26))).toBeNull()
    const still = 'El botón de guardar del formulario sigue sin funcionar en clientes'
    expect(requestRhythm(still, past(still), at(26))).toBeNull()
    const report = 'Prepara el informe de ventas de la tienda y los fallos de ayer'
    expect(requestRhythm(report, past(report), at(26))).toMatchObject({ type: 'weekly' })
  })

  it('la orden que sale la entiende «/rutina» y da el mismo horario', () => {
    const triggers: RoutineTrigger[] = [
      { type: 'daily', time: '09:00' },
      { type: 'weekly', days: [1, 2, 3, 4, 5], time: '08:30' },
      ...[0, 1, 2, 3, 4, 5, 6].map((d): RoutineTrigger => ({ type: 'weekly', days: [d], time: '23:30' }))
    ]
    for (const trigger of triggers) {
      expect(parseRoutineCommand(rhythmCommand(trigger, 'Prepara el informe:\nventas y stock')!)).toMatchObject({ trigger, request: 'Prepara el informe:\nventas y stock' })
    }
  })
})
