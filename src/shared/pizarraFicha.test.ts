import { describe, expect, it } from 'vitest'
import { campoDeLinea, enlaceSeguro, esCampoPosit, positVacio, segmentosRicos, tonoDe, tonoDeFicha } from './pizarraFicha'
import { altoDocumento } from './pizarraDocumento'

describe('tonoDe (el color de un estado o de un marco)', () => {
  it('reconoce los estados del tablero', () => {
    expect(tonoDe('Hecho · fusionado')).toBe('hecho')
    expect(tonoDe('En marcha')).toBe('marcha')
    expect(tonoDe('Esperando el sí de Noa')).toBe('espera')
    expect(tonoDe('Fallos')).toBe('fallo')
    expect(tonoDe('Ideas')).toBe('idea')
    expect(tonoDe('Merged')).toBe('hecho')
  })
  it('lo que no dice nada claro no lleva color', () => {
    expect(tonoDe('Registro del equipo')).toBeNull()
    expect(tonoDe('Fichas de detalle · 29 nov')).toBeNull()
    expect(tonoDe('')).toBeNull()
  })
  it('un fallo gana aunque diga otra cosa', () => {
    expect(tonoDe('Hecho pero no funciona en Windows')).toBe('fallo')
  })
})

describe('tonoDeFicha', () => {
  it('manda el campo Estado', () => {
    expect(tonoDeFicha('## Panel derecho\n_30 nov · Claude · idea_\nTexto\n**Estado:** Hecho · fusionado')).toBe('hecho')
  })
  it('si no hay estado usa el tipo de la línea gris', () => {
    expect(tonoDeFicha('## Algo\n_30 nov · Codex · fallo_\nTexto')).toBe('fallo')
  })
  it('sin nada, sin color', () => {
    expect(tonoDeFicha('## Algo\nTexto normal')).toBeNull()
  })
})

describe('campos de ficha', () => {
  it('lee «**Nombre:** valor» y «**Nombre**: valor»', () => {
    expect(campoDeLinea('**Estado:** Hecho')).toEqual({ nombre: 'Estado', valor: 'Hecho' })
    expect(campoDeLinea('**PR**: kywai #567')).toEqual({ nombre: 'PR', valor: 'kywai #567' })
    expect(campoDeLinea('Texto con **negrita:** dentro')).toBeNull()
  })
  it('pendiente y nota van como pósit, salvo que no falte nada', () => {
    expect(esCampoPosit('Pendiente')).toBe(true)
    expect(esCampoPosit('Nota')).toBe(true)
    expect(esCampoPosit('Dónde')).toBe(false)
    expect(positVacio('nada')).toBe(true)
    expect(positVacio('Probar en Windows')).toBe(false)
  })
  it('un pósit suma alto a la ficha para que no se corte', () => {
    const sin = altoDocumento('## A\n**Dónde:** x')
    const con = altoDocumento('## A\n**Pendiente:** x')
    expect(con).toBe(sin + 8)
  })
})

describe('segmentosRicos (negritas y enlaces)', () => {
  it('convierte direcciones y [texto](url) en enlaces', () => {
    expect(segmentosRicos('Mira https://kywai.app/precios. Y [el PR](https://github.com/a/b/pull/1)')).toEqual([
      { t: 'Mira ', negrita: false },
      { t: 'https://kywai.app/precios', negrita: false, url: 'https://kywai.app/precios' },
      { t: '. Y ', negrita: false },
      { t: 'el PR', negrita: false, url: 'https://github.com/a/b/pull/1' }
    ])
  })
  it('mantiene las negritas', () => {
    expect(segmentosRicos('**Dónde:** https://a.io')).toEqual([
      { t: 'Dónde:', negrita: true },
      { t: ' ', negrita: false },
      { t: 'https://a.io', negrita: false, url: 'https://a.io' }
    ])
  })
  it('solo abre enlaces web', () => {
    expect(enlaceSeguro('https://a.io')).toBe(true)
    expect(enlaceSeguro('javascript:alert(1)')).toBe(false)
    expect(enlaceSeguro('file:///etc/passwd')).toBe(false)
  })
})
