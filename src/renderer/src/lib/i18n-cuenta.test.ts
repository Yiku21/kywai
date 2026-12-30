// El idioma sigue a la persona: un enlace con ?lang lo elige, y un dispositivo que nunca eligió sigue al motor (su cuenta).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { __setLangForTests, langFromLink, syncWithEngine } from './i18n'

beforeEach(() => localStorage.clear())
afterEach(() => {
  __setLangForTests('es')
  window.history.replaceState(null, '', '/')
})

describe('idioma de la cuenta', () => {
  it('un enlace con ?lang lo guarda como elegido y lo quita de la dirección', () => {
    window.history.replaceState(null, '', '/?lang=fr#chat')
    expect(langFromLink()).toBe('fr')
    expect(localStorage.getItem('aicowork.lang')).toBe('fr')
    expect(window.location.search).toBe('')
    expect(window.location.hash).toBe('#chat')
  })

  it('el idioma elegido en Ajustes aguanta aunque la app entre otra vez con el de la cuenta (al actualizar o abrirla)', () => {
    window.history.replaceState(null, '', '/?lang=en')
    expect(langFromLink()).toBe('en')
    // Se cambia en ⚙ → Ajustes → Idioma.
    localStorage.setItem('aicowork.lang', 'es')
    for (let i = 0; i < 3; i++) {
      window.history.replaceState(null, '', '/?lang=en')
      expect(langFromLink()).toBeNull()
      expect(localStorage.getItem('aicowork.lang')).toBe('es')
      expect(window.location.search).toBe('')
    }
  })

  it('quien ya tenía idioma elegido antes de esta versión no lo pierde en la primera entrada', () => {
    localStorage.setItem('aicowork.lang', 'es')
    window.history.replaceState(null, '', '/?lang=en')
    expect(langFromLink()).toBeNull()
    expect(localStorage.getItem('aicowork.lang')).toBe('es')
  })

  it('si el idioma cambia después en Mi cuenta, manda el nuevo', () => {
    window.history.replaceState(null, '', '/?lang=en')
    langFromLink()
    localStorage.setItem('aicowork.lang', 'es')
    window.history.replaceState(null, '', '/?lang=pt')
    expect(langFromLink()).toBe('pt')
    expect(localStorage.getItem('aicowork.lang')).toBe('pt')
  })

  it('un ?lang que no es un idioma de la app se ignora', () => {
    window.history.replaceState(null, '', '/?lang=xx')
    expect(langFromLink()).toBeNull()
    expect(localStorage.getItem('aicowork.lang')).toBeNull()
    expect(window.location.search).toBe('')
  })

  it('sin idioma elegido aquí, sigue al del motor (recarga una vez)', () => {
    const tell = vi.fn(() => Promise.resolve())
    expect(syncWithEngine('en', tell)).toBe('reload')
    expect(localStorage.getItem('aicowork.lang.server')).toBe('en')
    expect(tell).not.toHaveBeenCalled()
    __setLangForTests('en')
    expect(syncWithEngine('en', tell)).toBe('none')
  })

  it('con idioma elegido, el motor sin idioma recibe el de la interfaz', () => {
    localStorage.setItem('aicowork.lang', 'es')
    const tell = vi.fn(() => Promise.resolve())
    expect(syncWithEngine(undefined, tell)).toBe('tell')
    expect(tell).toHaveBeenCalledWith('es')
    tell.mockClear()
    // Elegido aquí y el motor ya tiene otro (lo eligió otro dispositivo): cada uno conserva el suyo.
    expect(syncWithEngine('en', tell)).toBe('none')
    expect(tell).not.toHaveBeenCalled()
  })
})
