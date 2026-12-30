// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { ModInfo, ModTheme } from '@shared/extensions'
import { applyModTheme, findModTheme, modThemeRef, setModTheme, storedModTheme } from './modTheme'

const theme: ModTheme = { id: 'noche', title: 'Noche', dark: true, colors: { 'bg-app': '#101010', cyan: '#ff00aa', 'text-1': '#fafafa' } }
const mod = (over: Partial<ModInfo> = {}): ModInfo => ({ name: 'colores', title: 'Colores', description: '', source: '', enabled: true, commands: [], hooks: [], panels: [], themes: [theme], sounds: [], permissions: [], hooksAllowed: false, shadowed: [], ...over })
const root = (): HTMLElement => document.documentElement

describe('temas de colores de los mods', () => {
  afterEach(() => {
    applyModTheme(null)
    setModTheme(null)
  })

  it('pone los colores del tema en <html> y los quita al volver', () => {
    applyModTheme(theme)
    expect(root().style.getPropertyValue('--bg-app')).toBe('#101010')
    expect(root().style.getPropertyValue('--cyan')).toBe('#ff00aa')
    expect(root().style.getPropertyValue('color-scheme')).toBe('dark')
    applyModTheme(null)
    expect(root().style.getPropertyValue('--bg-app')).toBe('')
    expect(root().style.getPropertyValue('--cyan')).toBe('')
    expect(root().style.getPropertyValue('color-scheme')).toBe('')
  })

  it('cambiar de tema no deja colores del anterior', () => {
    applyModTheme(theme)
    applyModTheme({ id: 'otro', title: 'Otro', dark: false, colors: { 'bg-panel': '#ffffff' } })
    expect(root().style.getPropertyValue('--bg-app')).toBe('')
    expect(root().style.getPropertyValue('--bg-panel')).toBe('#ffffff')
    expect(root().style.getPropertyValue('color-scheme')).toBe('light')
  })

  it('el tema elegido solo vale si su mod sigue instalado, encendido y con ese tema', () => {
    const ref = modThemeRef('colores', 'noche')
    expect(findModTheme([mod()], ref)).toBe(theme)
    expect(findModTheme([mod({ enabled: false })], ref)).toBeNull()
    expect(findModTheme([mod({ themes: [] })], ref)).toBeNull()
    expect(findModTheme([mod({ name: 'otro' })], ref)).toBeNull()
    expect(findModTheme([mod()], null)).toBeNull()
    // Un mod antiguo sin «themes» no rompe nada.
    expect(findModTheme([{ ...mod(), themes: undefined } as unknown as ModInfo], ref)).toBeNull()
  })

  it('la elección se recuerda en este dispositivo', () => {
    setModTheme('colores/noche')
    expect(storedModTheme()).toBe('colores/noche')
    setModTheme(null)
    expect(storedModTheme()).toBeNull()
  })
})
