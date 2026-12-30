import { beforeEach, describe, expect, it } from 'vitest'
import { prepararDemoWeb } from './preparar'

/** Un almacén como el del navegador: sus claves salen con Object.keys. */
function almacen(datos: Record<string, string>): Storage {
  const s = Object.create({
    getItem(this: Record<string, string>, k: string) { return Object.hasOwn(this, k) ? this[k] : null },
    setItem(this: Record<string, string>, k: string, v: string) { this[k] = v },
    removeItem(this: Record<string, string>, k: string) { delete this[k] }
  })
  return Object.assign(s, datos) as Storage
}

describe('la demo de la web', () => {
  let w: Parameters<typeof prepararDemoWeb>[0]
  beforeEach(() => {
    w = {
      innerWidth: 1280,
      location: { search: '?lang=fr' } as Location,
      localStorage: almacen({ 'kywai-lang': 'es', 'kywai-theme': 'dark', 'aicowork.lang': 'zh', 'kywai.introduccion.vista': '1' }),
      sessionStorage: almacen({ 'kywai.volvio': '1', 'aicowork.remolinoVista': 'colab' })
    }
  })

  it('empieza en el idioma de la web, en oscuro, sin sonido y en el chat', () => {
    prepararDemoWeb(w)
    expect(w.localStorage.getItem('aicowork.lang')).toBe('fr')
    expect(w.localStorage.getItem('aicowork.apariencia')).toBe('oscuro')
    expect(w.localStorage.getItem('aicowork.muted')).toBe('true')
    expect(w.__KYWAI_VENTANA__).toBe('chats|chat|')
  })

  it('olvida la visita anterior sin tocar lo que guarda la web', () => {
    prepararDemoWeb(w)
    expect(w.sessionStorage.getItem('kywai.volvio')).toBeNull()
    expect(w.sessionStorage.getItem('aicowork.remolinoVista')).toBeNull()
    expect(w.localStorage.getItem('kywai.introduccion.vista')).toBeNull()
    expect(w.localStorage.getItem('kywai-lang')).toBe('es')
    expect(w.localStorage.getItem('kywai-theme')).toBe('dark')
  })

  it('en un móvil deja el chat a la vista, con el Panel cerrado', () => {
    prepararDemoWeb(w)
    expect(w.localStorage.getItem('kywai.espacioTrabajo.abierto')).toBeNull()
    prepararDemoWeb({ ...w, innerWidth: 390 })
    expect(w.localStorage.getItem('kywai.espacioTrabajo.abierto')).toBe('0')
    expect(w.localStorage.getItem('aicowork.espacio.modo')).toBe('2d')
  })

  it('un idioma desconocido deja el del navegador', () => {
    w.location = { search: '?lang=xx' } as Location
    prepararDemoWeb(w)
    expect(w.localStorage.getItem('aicowork.lang')).toBeNull()
  })

  it('sin almacenamiento, abre igual', () => {
    Object.defineProperty(w, 'localStorage', { get() { throw new Error('bloqueado') } })
    expect(() => prepararDemoWeb(w)).not.toThrow()
    expect(w.__KYWAI_VENTANA__).toBe('chats|chat|')
  })
})
