import { describe, expect, it } from 'vitest'
import { aparienciaDelPortal, aparienciaPortal } from './apariencia'

function almacen(inicial: Record<string, string> = {}) {
  const m = new Map(Object.entries(inicial))
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k)
  }
}

describe('apariencia de kywai Colab en la web', () => {
  it('sin elegir nada en Mi kywai, oscuro (como kywai.app)', () => {
    const a = almacen({ 'aicowork.uiStyle': 'liquido' })
    expect(aparienciaDelPortal(a)).toBe('oscuro')
    expect(a.m.get('aicowork.apariencia')).toBe('oscuro')
    expect(a.m.has('aicowork.uiStyle')).toBe(false)
  })
  it('aunque se hubiera elegido claro o automático antes, queda en oscuro y se borra la elección vieja', () => {
    for (const v of ['claro', 'auto']) {
      const a = almacen({ 'kywai-tema': v, 'aicowork.apariencia': 'claro' })
      expect(aparienciaDelPortal(a)).toBe('oscuro')
      expect(a.m.get('aicowork.apariencia')).toBe('oscuro')
      expect(a.m.has('kywai-tema')).toBe(false)
    }
  })
  it('un valor raro o sin almacenamiento cuenta como oscuro', () => {
    expect(aparienciaPortal(() => 'violeta')).toBe('oscuro')
    expect(aparienciaPortal(() => { throw new Error('sin almacenamiento') })).toBe('oscuro')
  })
})
