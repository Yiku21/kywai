import { beforeEach, describe, expect, it, vi } from 'vitest'

// La paleta del espacio 3D no hace falta para esto.
vi.mock('@/scene/palette', () => ({ setScenePalette: () => {} }))

/** Un dispositivo nuevo: almacenamiento vacío y el módulo cargado de cero. */
async function device() {
  localStorage.clear()
  vi.resetModules()
  const theme = await import('./theme')
  const sent: string[] = []
  theme.onThemeChosen((id) => sent.push(id))
  return { theme, sent }
}

describe('tema compartido por el servidor', () => {
  beforeEach(() => localStorage.clear())

  it('sigue el espacio del servidor; los temas de antes pasan a la Ciudad digital', async () => {
    const { theme } = await device()
    theme.followServerTheme('oficina')
    expect(theme.storedTheme()).toBe('oficina')
    theme.followServerTheme('mundo-bosque')
    expect(theme.storedTheme()).toBe('clasico')
    expect(document.documentElement.dataset.world).toBeUndefined()
    theme.followServerTheme('sede')
    expect(theme.storedTheme()).toBe('oficina')
  })

  it('al elegir se le dice al servidor solo el espacio', async () => {
    const { theme, sent } = await device()
    theme.setTheme('sede')
    theme.setTheme('mundo-matrix')
    expect(sent).toEqual(['oficina', 'clasico'])
  })

  it('con tema propio ni sigue ni cambia el del servidor, y al quitarlo vuelve al del servidor', async () => {
    const { theme, sent } = await device()
    theme.setOwnTheme(true)
    theme.setTheme('oficina')
    expect(sent).toEqual([])
    theme.followServerTheme('clasico')
    expect(theme.storedTheme()).toBe('oficina')
    theme.setOwnTheme(false)
    expect(theme.storedTheme()).toBe('clasico')
    expect(sent).toEqual([])
  })

  it('si el servidor aún no tiene tema, al quitar el propio le pasa el de este dispositivo', async () => {
    const { theme, sent } = await device()
    theme.setOwnTheme(true)
    theme.setTheme('oficina')
    theme.setOwnTheme(false)
    expect(sent).toEqual(['oficina'])
  })
})

describe('apariencia clara u oscura (7 dic 2026)', () => {
  beforeEach(() => localStorage.clear())

  it('la Oficina es de día en claro y de noche en oscuro; la Ciudad, Perla u oscura', async () => {
    const { theme } = await device()
    theme.setTheme('oficina')
    theme.setApariencia('claro')
    expect(document.documentElement.dataset.theme).toBe('oficina')
    theme.setApariencia('oscuro')
    expect(document.documentElement.dataset.theme).toBe('sede')
    theme.setTheme('clasico')
    expect(document.documentElement.dataset.theme).toBe('clasico')
    theme.setApariencia('claro')
    expect(document.documentElement.dataset.theme).toBe('marfil')
    expect(theme.apariencia()).toBe('claro')
    theme.setApariencia('auto')
    expect(theme.apariencia()).toBe('auto')
  })
})

describe('el estilo único', () => {
  beforeEach(() => localStorage.clear())

  it('siempre es de cristal, también al cambiar de espacio', async () => {
    const { theme } = await device()
    theme.setTheme('clasico')
    expect(document.documentElement.dataset.glass).toBe('liquid')
    theme.setTheme('oficina')
    expect(document.documentElement.dataset.glass).toBe('liquid')
  })
})

describe('un solo estilo de interfaz', () => {
  it('siempre de cristal, con cualquier espacio y apariencia, y olvida la antigua Interfaz', async () => {
    const { applyTheme } = (await device()).theme
    localStorage.setItem('aicowork.uiStyle', 'remolino')
    applyTheme('clasico')
    expect(document.documentElement.dataset.glass).toBe('liquid')
    expect(document.documentElement.dataset.ui).toBeUndefined()
    expect(localStorage.getItem('aicowork.uiStyle')).toBeNull()
    applyTheme('oficina')
    expect(document.documentElement.dataset.glass).toBe('liquid')
  })
})
