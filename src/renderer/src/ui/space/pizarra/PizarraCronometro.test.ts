import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { leerCronometro, ponerCronometro } from '@/lib/pizarraDoc'
import { mmss, restante } from './PizarraCronometro'

describe('Cronómetro como el Timer de Miro', () => {
  it('cuenta lo que queda en marcha, en pausa y al acabar', () => {
    expect(restante({ total: 60000, fin: 1000 + 30000, pausa: null }, 1000)).toBe(30000)
    expect(restante({ total: 60000, fin: null, pausa: 12000 }, 99999)).toBe(12000)
    expect(restante({ total: 60000, fin: 500, pausa: null }, 1000)).toBe(0)
    expect(mmss(65000)).toBe('1:05')
    expect(mmss(1)).toBe('0:01')
  })
  it('se guarda en la pizarra para que lo vean todos, y se quita', () => {
    const doc = new Y.Doc()
    expect(leerCronometro(doc)).toBeNull()
    ponerCronometro(doc, { total: 300000, fin: 123, pausa: null })
    expect(leerCronometro(doc)).toEqual({ total: 300000, fin: 123, pausa: null })
    ponerCronometro(doc, { total: 300000, fin: null, pausa: 5000 })
    expect(leerCronometro(doc)).toEqual({ total: 300000, fin: null, pausa: 5000 })
    ponerCronometro(doc, null)
    expect(leerCronometro(doc)).toBeNull()
  })
})
