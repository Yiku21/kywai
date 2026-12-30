import { describe, expect, it, vi } from 'vitest'

// El motor lee cada diccionario la primera vez que hace falta (main/i18nMain.ts). Se prueba con una copia nueva del
// módulo, sin los diccionarios que cargan las pruebas al empezar (i18nAll.ts).
async function freshI18n(): Promise<typeof import('./i18n')> {
  vi.resetModules()
  return import('./i18n')
}

describe('diccionarios leídos al pedirlos', () => {
  it('lee el idioma solo al pedir un texto en él, y una sola vez', async () => {
    const i18n = await freshI18n()
    const load = vi.fn(() => ({ Ajustes: 'Paramètres' }))
    i18n.registerDictLoader('fr', load)
    expect(load).not.toHaveBeenCalled()
    expect(i18n.hasDict('fr')).toBe(true)
    expect(i18n.tIn('fr', 'Ajustes')).toBe('Paramètres')
    expect(i18n.tIn('fr', 'Ajustes')).toBe('Paramètres')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('si falta un texto en ese idioma usa el inglés, que también se lee al pedirlo', async () => {
    const i18n = await freshI18n()
    const en = vi.fn(() => ({ Hola: 'Hello' }))
    i18n.registerDictLoader('pt', () => ({}))
    i18n.registerDictLoader('en', en)
    expect(i18n.tIn('pt', 'Hola')).toBe('Hello')
    expect(i18n.tIn('es', 'Hola')).toBe('Hola')
    expect(en).toHaveBeenCalledTimes(1)
  })

  it('si el diccionario no se puede leer, el texto sale en español y la app sigue', async () => {
    const i18n = await freshI18n()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    i18n.registerDictLoader('zh', () => {
      throw new Error('falta el archivo')
    })
    expect(i18n.tIn('zh', 'Ajustes')).toBe('Ajustes')
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})
