import { describe, expect, it } from 'vitest'
import { UNSENT_KEY, keepUnsent, takeUnsent } from './composerStore'

function memory(): Storage {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size
    }
  }
}

describe('texto sin enviar tras la recarga por reinicio', () => {
  it('se guarda antes de recargar y vuelve una sola vez', () => {
    const st = memory()
    keepUnsent(st, 'hola equipo')
    expect(st.getItem(UNSENT_KEY)).toBe('hola equipo')
    expect(takeUnsent(st)).toBe('hola equipo')
    expect(takeUnsent(st)).toBe('')
  })

  it('un cuadro vacío no deja nada guardado', () => {
    const st = memory()
    st.setItem(UNSENT_KEY, 'viejo')
    keepUnsent(st, '   ')
    expect(st.getItem(UNSENT_KEY)).toBeNull()
  })
})
