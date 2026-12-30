import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, setApariencia, setTheme, storedTheme, themeLabel } from '@/lib/theme'
import { PALETTES, palette } from '@/scene/palette'
import { AgentSkinGroup, ThemeGrid } from './ThemeDialog'
import { useAgentSkin } from '@/scene/agentSkin'
import { useObjetoAcabado } from '@/lib/objetos'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  localStorage.removeItem('aicowork.theme')
  localStorage.removeItem('aicowork.apariencia')
  applyTheme(storedTheme())
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  setApariencia('auto')
  setTheme('clasico')
})

const group = (label: string): HTMLButtonElement[] =>
  [...host.querySelectorAll(`[role="radiogroup"][aria-label="${label}"] > [role="radio"]`)] as HTMLButtonElement[]

// 7 dic 2026: «un tema claro y oscuro y ya; para el espacio 3D, Oficina (día y noche automático) y Ciudad digital».
describe('apariencia y espacio 3D', () => {
  it('solo hay tres apariencias y dos espacios', async () => {
    await act(async () => root.render(<ThemeGrid />))
    expect(group('Apariencia').map((b) => b.textContent)).toEqual(['Automático', 'Claro', 'Oscuro'])
    expect(group('Espacio 3D').map((b) => b.textContent?.split(/(?=[A-Z][a-z]+ de )/)[0])).toHaveLength(2)
    expect(group('Espacio 3D')[0]!.textContent).toContain('Oficina')
    expect(group('Espacio 3D')[1]!.textContent).toContain('Ciudad digital')
  })

  it('la Oficina va de día en claro y de noche en oscuro, con su paleta', async () => {
    await act(async () => root.render(<ThemeGrid />))
    await act(async () => group('Espacio 3D')[0]!.click())
    expect(storedTheme()).toBe('oficina')
    await act(async () => group('Apariencia')[1]!.click())
    expect(document.documentElement.dataset.theme).toBe('oficina')
    expect(palette).toBe(PALETTES.oficina)
    await act(async () => group('Apariencia')[2]!.click())
    expect(document.documentElement.dataset.theme).toBe('sede')
    expect(palette).toBe(PALETTES.sede)
    expect(group('Apariencia')[2]!.getAttribute('aria-checked')).toBe('true')
    expect(themeLabel('sede')).toBe('Oficina · Oscuro')
  })

  it('la Ciudad digital es oscura o clara', async () => {
    await act(async () => root.render(<ThemeGrid />))
    await act(async () => group('Espacio 3D')[1]!.click())
    await act(async () => group('Apariencia')[2]!.click())
    expect(document.documentElement.dataset.theme).toBe('clasico')
    await act(async () => group('Apariencia')[1]!.click())
    expect(document.documentElement.dataset.theme).toBe('marfil')
    expect(storedTheme()).toBe('clasico')
  })

  it('un tema de antes guardado en el dispositivo pasa a la Ciudad digital', () => {
    localStorage.setItem('aicowork.theme', 'mundo-bosque')
    expect(storedTheme()).toBe('clasico')
    localStorage.setItem('aicowork.theme', 'sede')
    expect(storedTheme()).toBe('oficina')
  })
})

// 13 dic 2026: «Objetos» (open-bot-avatar) como aspecto nuevo, con su acabado; Peluche sigue de fábrica.
describe('aspecto de los agentes', () => {
  afterEach(() => useAgentSkin.getState().setSkin('peluche'))

  it('se elige Peluche u Objetos, y con Objetos su acabado', async () => {
    await act(async () => root.render(<AgentSkinGroup />))
    const skins = group('Aspecto de los agentes')
    expect(skins.map((b) => b.querySelector('[class*=cardName]')?.textContent)).toEqual(['Peluche', 'Objetos'])
    expect(skins[0]!.getAttribute('aria-checked')).toBe('true')
    expect(group('Acabado de los objetos')).toHaveLength(0)
    await act(async () => skins[1]!.click())
    expect(useAgentSkin.getState().skin).toBe('objetos')
    expect(group('Acabado de los objetos').map((b) => b.textContent)).toEqual(['Liso', 'Afelpado', 'Cristal'])
    await act(async () => group('Acabado de los objetos')[2]!.click())
    expect(useObjetoAcabado.getState().acabado).toBe('cristal')
  })
})
