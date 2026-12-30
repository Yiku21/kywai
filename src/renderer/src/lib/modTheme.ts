// Temas que traen los mods (kywai-mod.json → «themes»): colores de la interfaz que se ponen encima del tema de kywai.
// Se eligen en ⚙ → Extensiones → Mods y valen solo en este dispositivo (se guardan en su almacén local, no en el
// servidor). Solo cambian los colores de tokens.css que el mod declara (lista cerrada en MOD_THEME_COLORS, valores
// #hex, rgb() o hsl()): ni el 3D del espacio ni Órbita los siguen.
import { useEffect } from 'react'
import { MOD_THEME_COLORS, type ModInfo, type ModTheme } from '@shared/extensions'

const KEY = 'aicowork.modTheme'
export const MOD_THEME_CHANGED = 'kywai:mod-theme-changed'

/** Un tema de mod se nombra «mod/tema». */
export const modThemeRef = (mod: string, id: string): string => `${mod}/${id}`

export function storedModTheme(): string | null {
  try {
    return localStorage.getItem(KEY) || null
  } catch {
    return null
  }
}

/** Elige el tema de un mod (null = volver al tema de kywai) y lo aplica al momento. */
export function setModTheme(ref: string | null): void {
  try {
    if (ref) localStorage.setItem(KEY, ref)
    else localStorage.removeItem(KEY)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  window.dispatchEvent(new Event(MOD_THEME_CHANGED))
}

/** El tema elegido, si su mod sigue instalado y encendido y el tema sigue existiendo. */
export function findModTheme(mods: ModInfo[], ref: string | null): ModTheme | null {
  if (!ref) return null
  const [mod, id] = ref.split('/')
  const m = mods.find((x) => x.enabled && x.name === mod)
  return m?.themes?.find((x) => x.id === id) ?? null
}

let applied: string[] = []

/** Pone (o quita) los colores del tema en <html>; lo de dentro de style gana a los temas de kywai. */
export function applyModTheme(theme: ModTheme | null, root: HTMLElement = document.documentElement): void {
  for (const k of applied) root.style.removeProperty(`--${k}`)
  applied = []
  root.style.removeProperty('color-scheme')
  if (!theme) return
  for (const k of MOD_THEME_COLORS) {
    const v = theme.colors[k]
    if (!v) continue
    root.style.setProperty(`--${k}`, v)
    applied.push(k)
  }
  root.style.setProperty('color-scheme', theme.dark ? 'dark' : 'light')
}

/** Mantiene puesto el tema de mod elegido: al cargar, al cambiarlo y al encender, apagar o quitar su mod. */
export function useModThemeApplier(mods: ModInfo[]): void {
  useEffect(() => {
    const run = (): void => applyModTheme(findModTheme(mods, storedModTheme()))
    run()
    window.addEventListener(MOD_THEME_CHANGED, run)
    return () => window.removeEventListener(MOD_THEME_CHANGED, run)
  }, [mods])
}
