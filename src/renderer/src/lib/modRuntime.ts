// Lo que los mods cambian de la interfaz más allá de colores y sonidos (7 dic: «que los usuarios no estén
// limitados»):
//   - «style»: su hoja .css se pone encima de kywai mientras el mod está encendido (ya limpia de todo lo que sale a
//     internet: cleanModCss).
//   - «script»: su código .js corre dentro de kywai con acceso a toda la app, como los mods de Claude Code. Solo si el
//     usuario le dio permiso viéndolo (mods.ts) y solo en la interfaz servida por HTTP (kywai 2.0 y la web), porque la
//     política de la página solo deja cargar scripts de su propio origen (/api/mod-script/…).
// El código recibe `window.kywai` (MOD_API_VERSION): eventos del motor, todas las funciones de la app, sonidos y voz.
import { useEffect } from 'react'
import type { ModInfo } from '@shared/extensions'
import type { CoworkEvent } from '@shared/types'
import { api } from './api'
import { playAlert, type SfxName } from './audio'
import { speakModSound } from './modSounds'

export const MOD_API_VERSION = 1

/** Lo que ve el código de un mod en `window.kywai`. */
export interface KywaiModApi {
  version: number
  /** Todas las funciones de la app (las mismas que usa la interfaz): listMods, sendMessage, getConfig… */
  api: typeof api
  /** Cada evento del motor (mensajes, tareas, archivos…). Devuelve cómo dejar de escuchar. */
  on(fn: (e: CoworkEvent) => void): () => void
  /** Hace sonar un aviso de kywai (o lo que un mod puso en su lugar). */
  sonar(name: SfxName): void
  /** Dice una frase en voz alta con la voz del sistema. */
  decir(text: string): void
  /** Pone una hoja de estilo encima de kywai; devuelve cómo quitarla. */
  estilo(css: string): () => void
}

function addStyle(css: string, id?: string): () => void {
  const el = document.createElement('style')
  if (id) el.dataset.kywaiMod = id
  el.textContent = css
  document.head.appendChild(el)
  return () => el.remove()
}

export function createModApi(): KywaiModApi {
  return {
    version: MOD_API_VERSION,
    api,
    on: (fn) => (api?.onEvent ? api.onEvent(fn) : () => undefined),
    sonar: (name) => playAlert(name),
    decir: (text) => void speakModSound(String(text).slice(0, 500), 1),
    estilo: (css) => addStyle(String(css))
  }
}

/** Mods encendidos con hoja de estilo: la suya, en orden de instalación (el último gana, como en CSS). */
export function useModStylesApplier(mods: ModInfo[]): void {
  useEffect(() => {
    const on = mods.filter((m) => m.enabled && m.style)
    let cancelled = false
    const removers: Array<() => void> = []
    void Promise.all(on.map((m) => api?.modStyle?.(m.name).catch(() => null) ?? Promise.resolve(null))).then((sheets) => {
      if (cancelled) return
      sheets.forEach((css, i) => { if (css) removers.push(addStyle(css, on[i].name)) })
    })
    return () => { cancelled = true; removers.forEach((r) => r()) }
  }, [mods])
}

/** Qué código toca cargar: mods encendidos con permiso para su código tal cual está. */
export function scriptsToRun(mods: ModInfo[]): Array<{ name: string; hash: string }> {
  return mods.filter((m) => m.enabled && m.script && m.scriptAllowed && m.scriptHash).map((m) => ({ name: m.name, hash: m.scriptHash! }))
}

const running = new Map<string, string>()

/**
 * Carga el código de los mods con permiso. Lo que ya corre no se puede «descargar»: si apagas el mod, le quitas el
 * permiso o cambia su código, la interfaz se recarga para quitarlo de verdad.
 */
export function useModScriptsLoader(mods: ModInfo[]): void {
  useEffect(() => {
    if (typeof window === 'undefined' || !/^https?:$/.test(location.protocol)) return
    const want = scriptsToRun(mods)
    const wanted = new Map(want.map((x) => [x.name, x.hash]))
    for (const [name, hash] of running) {
      if (wanted.get(name) !== hash) { location.reload(); return }
    }
    if (!want.length) return
    const w = window as unknown as { kywai?: KywaiModApi }
    w.kywai ??= createModApi()
    for (const { name, hash } of want) {
      if (running.has(name)) continue
      running.set(name, hash)
      const el = document.createElement('script')
      el.src = `/api/mod-script/${encodeURIComponent(name)}.js?v=${hash}`
      el.dataset.kywaiMod = name
      el.onerror = () => console.warn(`[kywai] el código del mod «${name}» no se pudo cargar`)
      document.head.appendChild(el)
    }
  }, [mods])
}
