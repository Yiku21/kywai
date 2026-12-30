import { beforeEach, describe, expect, it } from 'vitest'
import { ACENTO_DEFAULT, ACENTOS, acento, applyAcento, isAcento, setAcento } from './acento'
import { glassWaves } from './glassWaves'

describe('acento', () => {
  beforeEach(() => {
    localStorage.clear()
    setAcento(ACENTO_DEFAULT)
  })
  it('de fábrica es el cobre', () => {
    expect(acento()).toBe('cobre')
    applyAcento()
    expect(document.documentElement.dataset.acento).toBe('cobre')
  })
  it('al elegir otro, se guarda, se marca en la página y la cinta toma su color, quieta', () => {
    setAcento('verde')
    expect(acento()).toBe('verde')
    expect(localStorage.getItem('aicowork.acento')).toBe('verde')
    expect(document.documentElement.dataset.acento).toBe('verde')
    expect(glassWaves().color).toBe(ACENTOS.find((a) => a.id === 'verde')?.onda)
    expect(glassWaves().speed).toBe(0)
  })
  it('solo acepta los acentos de la lista', () => {
    expect(isAcento('violeta')).toBe(true)
    expect(isAcento('magenta')).toBe(false)
  })
})
