import { describe, expect, it } from 'vitest'
import { caminoLinea, opcionesLinea, puntaSvg, rayasDe } from './pizarraLineas'

describe('Líneas como en Miro', () => {
  it('una flecha sin datos lleva flecha al final; una línea, nada', () => {
    expect(opcionesLinea('arrow', {})).toMatchObject({ trazado: 'recta', estilo: 'continua', inicio: 'nada', fin: 'flecha' })
    expect(opcionesLinea('line', {}).fin).toBe('nada')
    expect(opcionesLinea('line', { fin: 'circulo', grosor: 6, trazado: 'codo', estilo: 'rayas' })).toMatchObject({ fin: 'circulo', grosor: 6, trazado: 'codo', estilo: 'rayas' })
    expect(opcionesLinea('line', { grosor: 999, trazado: 'raro' })).toMatchObject({ grosor: 2.5, trazado: 'recta' })
  })
  it('el codo va en horizontal y llega de lado', () => {
    const c = caminoLinea([0, 0], [200, 100], 'codo')
    expect(c.d).toBe('M0,0 H100 V100 H200')
    expect(c.angFin).toBe(0)
  })
  it('la curva empieza y acaba en los puntos', () => {
    const c = caminoLinea([0, 0], [100, 40], 'curva')
    expect(c.d.startsWith('M0,0 C')).toBe(true)
    expect(c.d.endsWith('100,40')).toBe(true)
  })
  it('puntas y rayas', () => {
    expect(puntaSvg('nada', 2)).toBeNull()
    expect(puntaSvg('flecha', 2)?.relleno).toBe(true)
    expect(puntaSvg('abierta', 2)?.relleno).toBe(false)
    expect(rayasDe('continua', 2)).toBeUndefined()
    expect(rayasDe('rayas', 2)).toBe('8 5')
  })
})
