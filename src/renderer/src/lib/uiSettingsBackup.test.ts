import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { restoreMissing, watchAndSave } from './uiSettingsBackup'

/** El espacio (el motor) con su copia, y una página que se abre contra él. */
function space(initial: Record<string, string> = {}) {
  const copy: Record<string, string> = { ...initial }
  return {
    copy,
    load: async () => ({ ...copy }),
    save: async (patch: Record<string, string | null>) => {
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) delete copy[k]
        else copy[k] = v
      }
    }
  }
}

describe('los ajustes sobreviven a una actualización', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('si el almacén de la página llega vacío tras actualizar, idioma, tema, sonido y cristal vuelven', async () => {
    const espacio = space()
    // Antes de actualizar: el usuario elige sus ajustes y la página los manda al espacio.
    localStorage.setItem('aicowork.lang', 'es')
    localStorage.setItem('aicowork.theme', 'oscuro')
    localStorage.setItem('aicowork.muted', 'true')
    localStorage.setItem('aicowork.uiStyle', 'liquido')
    localStorage.setItem('aicowork.glassLook', '{"frost":0.4}')
    const stop = watchAndSave({ storage: localStorage, save: espacio.save }, {})
    await vi.advanceTimersByTimeAsync(1000)
    stop()
    expect(espacio.copy['aicowork.uiStyle']).toBe('liquido')

    // La actualización deja el almacén vacío (o casi).
    localStorage.clear()
    localStorage.setItem('ai-cowork.chatWidth', '572')
    const n = await restoreMissing({ storage: localStorage, load: espacio.load })
    expect(n).toBe(5)
    expect(localStorage.getItem('aicowork.lang')).toBe('es')
    expect(localStorage.getItem('aicowork.theme')).toBe('oscuro')
    expect(localStorage.getItem('aicowork.muted')).toBe('true')
    expect(localStorage.getItem('aicowork.uiStyle')).toBe('liquido')
    expect(localStorage.getItem('aicowork.glassLook')).toBe('{"frost":0.4}')
    expect(localStorage.getItem('ai-cowork.chatWidth')).toBe('572')
  })

  it('no pisa un ajuste que la página ya tiene, ni recupera borradores', async () => {
    const espacio = space({ 'aicowork.theme': 'oscuro', 'aicowork.lang': 'es' })
    localStorage.setItem('aicowork.theme', 'claro')
    await restoreMissing({ storage: localStorage, load: espacio.load })
    expect(localStorage.getItem('aicowork.theme')).toBe('claro')
    expect(localStorage.getItem('aicowork.lang')).toBe('es')
  })

  it('si el espacio no responde, la página abre igual con lo que tiene', async () => {
    localStorage.setItem('aicowork.lang', 'fr')
    const n = await restoreMissing({ storage: localStorage, load: () => Promise.reject(new Error('502')) })
    expect(n).toBe(0)
    expect(localStorage.getItem('aicowork.lang')).toBe('fr')
  })

  it('un cambio o un ajuste quitado se manda al espacio, y si falla se reintenta', async () => {
    const espacio = space({ 'aicowork.theme': 'oscuro' })
    let fallos = 1
    const save = vi.fn(async (patch: Record<string, string | null>) => {
      if (fallos-- > 0) throw new Error('se está actualizando')
      return espacio.save(patch)
    })
    localStorage.setItem('aicowork.theme', 'oscuro')
    const stop = watchAndSave({ storage: localStorage, save }, { 'aicowork.theme': 'oscuro' })
    localStorage.setItem('aicowork.volume', '0.3')
    localStorage.removeItem('aicowork.theme')
    await vi.advanceTimersByTimeAsync(1000) // falla
    expect(espacio.copy['aicowork.volume']).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000) // reintenta y llega
    stop()
    expect(espacio.copy).toEqual({ 'aicowork.volume': '0.3' })
  })
})
