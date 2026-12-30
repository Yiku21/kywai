// El aspecto de kywai: un espacio y una apariencia (7 dic 2026: «un tema claro y oscuro y ya; para el espacio 3D,
// Oficina y Ciudad digital»).
// - el espacio 3D es la Oficina ('oficina') o la Ciudad digital ('clasico'); es lo único que se guarda en el servidor;
// - la apariencia es Automática (la del sistema: prefers-color-scheme), Clara u Oscura, en cada dispositivo;
// - de las dos sale el tema que se aplica: Oficina de día ('oficina') o de noche ('sede'), Ciudad oscura ('clasico') o
//   clara ('marfil'). Cualquier otro id guardado de antes (mapas, decorados, colores) pasa a la Ciudad digital.
// Se aplica al momento con data-theme en <html> (las variables de tokens.css cambian) y con la paleta del espacio
// digital (scene/palette.ts). Lo guarda el servidor y lo siguen todos los dispositivos conectados a él (escritorio,
// clientes, navegador y Órbita), salvo los que marquen «Usar un tema propio en este dispositivo».
// La interfaz es siempre de cristal (data-glass='liquid' en <html>) con los colores petróleo (styles/theme-petroleo.css).
import { useSyncExternalStore } from 'react'
import { setScenePalette } from '@/scene/palette'
import { t } from '@/lib/i18n'

/** Los temas que se aplican: Ciudad digital oscura y clara, Oficina de día y de noche. */
export type ThemeId = 'clasico' | 'marfil' | 'oficina' | 'sede'

export interface ThemeInfo<Id extends ThemeId = ThemeId> {
  id: Id
  name: string
  hint: string
}

/** Los dos espacios 3D que se pueden elegir: la Oficina y la Ciudad digital. */
export type Espacio = 'oficina' | 'clasico'
export const CITY: ThemeInfo<'clasico'> = { id: 'clasico', name: t('Ciudad digital'), hint: t('El espacio de siempre: una ciudad de datos con su núcleo') }
export const ESPACIOS: ReadonlyArray<ThemeInfo<Espacio>> = [
  { id: 'oficina', name: t('Oficina'), hint: t('Oficina de empresa: de día con el modo claro y de noche con el oscuro') },
  CITY
]

/** El espacio de cualquier tema (también de los de antes): la Oficina se queda; todo lo demás es la Ciudad digital. */
export function espacioDe(id: unknown): Espacio {
  return id === 'oficina' || id === 'sede' ? 'oficina' : 'clasico'
}

/** La apariencia, en cada dispositivo: 'auto' sigue la del sistema (claro u oscuro). */
export type Apariencia = 'auto' | 'claro' | 'oscuro'
export const APARIENCIAS: ReadonlyArray<Apariencia> = ['auto', 'claro', 'oscuro']
const APARIENCIA_KEY = 'aicowork.apariencia'

export function apariencia(): Apariencia {
  try {
    const v = localStorage.getItem(APARIENCIA_KEY)
    if (v === 'claro' || v === 'oscuro') return v
  } catch {
    /* sin almacenamiento */
  }
  return 'auto'
}

const sistema = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** Si ahora se ve oscuro: lo elegido o, en automático, lo que tenga el sistema (sin saberlo, oscuro). */
export function esOscuro(a: Apariencia = apariencia()): boolean {
  if (a !== 'auto') return a === 'oscuro'
  return sistema ? sistema.matches : true
}

export function aparienciaLabel(a: Apariencia): string {
  return a === 'claro' ? t('Claro') : a === 'oscuro' ? t('Oscuro') : t('Automático')
}

export function setApariencia(a: Apariencia): void {
  try {
    if (a === 'auto') localStorage.removeItem(APARIENCIA_KEY)
    else localStorage.setItem(APARIENCIA_KEY, a)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  applyTheme(current)
  listeners.forEach((l) => l())
}

export function useApariencia(): Apariencia {
  return useSyncExternalStore(subscribe, apariencia)
}

/** El tema que se ve: el espacio con la apariencia de ahora. */
export function temaEfectivo(id: unknown, oscuro: boolean = esOscuro()): ThemeId {
  const e = espacioDe(id)
  if (e === 'oficina') return oscuro ? 'sede' : 'oficina'
  return oscuro ? 'clasico' : 'marfil'
}

export const DEFAULT_THEME: ThemeId = 'clasico'

const STYLE_KEY = 'aicowork.uiStyle'
const TONO_KEY = 'aicowork.remolinoTono'

/** El nombre para mostrar: «Ciudad digital · Oscuro». */
export function themeLabel(id: ThemeId): string {
  return `${ESPACIOS.find((x) => x.id === espacioDe(id))!.name} · ${aparienciaLabel(apariencia())}`
}

const KEY = 'aicowork.theme'
const listeners = new Set<() => void>()

/** El tema guardado en este dispositivo (la Ciudad digital en Clásico si no hay ninguno). */
export function storedTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? espacioDe(saved) : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

let current: ThemeId = DEFAULT_THEME

/** Lo pone en la página (al arrancar, antes de pintar nada, para que no parpadee). */
export function applyTheme(elegido: ThemeId): void {
  const oscuro = esOscuro()
  const id = temaEfectivo(elegido, oscuro)
  current = id
  const root = document.documentElement
  root.dataset.theme = id
  root.dataset.apariencia = oscuro ? 'oscuro' : 'claro'
  // La interfaz flota sobre el espacio: los estilos de los paneles miran data-glass. Desde el 7 dic 2026 hay un solo
  // estilo (el equipo eligió «AF»: azul petróleo con ondas de seda, en claro y oscuro; styles/theme-petroleo.css).
  root.dataset.glass = 'liquid'
  // Lo que quedaba guardado de la antigua «Interfaz» (Sólido, Vidrio líquido o Remolino) ya no sirve.
  try {
    localStorage.removeItem(STYLE_KEY)
    localStorage.removeItem(TONO_KEY)
  } catch {
    /* sin almacenamiento */
  }
  setScenePalette(id)
}

/** Quien guarda el tema en el servidor (para que los demás dispositivos y Órbita se vean igual). */
let tellEngine: ((id: ThemeId) => void) | null = null

/** Al elegir un tema, se le dice también al motor (App lo conecta con api.setUiTheme). */
export function onThemeChosen(fn: ((id: ThemeId) => void) | null): void {
  tellEngine = fn
}

/** «Usar un tema propio en este dispositivo»: si está marcado, este dispositivo ni sigue ni cambia el del servidor. */
const OWN_KEY = 'aicowork.themeOwn'

export function ownTheme(): boolean {
  try {
    return localStorage.getItem(OWN_KEY) === '1'
  } catch {
    return false
  }
}

/** El último tema que se sabe que tiene el servidor (para volver a él al desmarcar el tema propio). */
let serverTheme: ThemeId | null = null

/** Lo pone y lo recuerda en este dispositivo, sin decírselo al servidor. */
function keep(id: ThemeId): void {
  applyTheme(id)
  try {
    localStorage.setItem(KEY, espacioDe(id))
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  listeners.forEach((l) => l())
}

/** Elige un espacio. Admite cualquier id (también los de antes: van a la Ciudad digital). */
export function setTheme(elegido: string): void {
  const id = espacioDe(elegido)
  if (!ownTheme()) {
    serverTheme = id
    tellEngine?.(id)
  }
  keep(id)
}

/**
 * El tema que tiene el servidor (al conectar y cada vez que alguien lo cambia en otro dispositivo): se aplica al
 * momento, salvo que este dispositivo use un tema propio. Un id que esta versión no conoce se ignora.
 */
export function followServerTheme(dado: unknown): void {
  if (typeof dado !== 'string' || !dado) return
  const id = espacioDe(dado)
  serverTheme = id
  if (ownTheme() || id === espacioDe(current)) return
  keep(id)
}

/** Marca o desmarca el tema propio. Al desmarcarlo, vuelve al del servidor (o le pasa el suyo si aún no tiene). */
export function setOwnTheme(on: boolean): void {
  try {
    if (on) localStorage.setItem(OWN_KEY, '1')
    else localStorage.removeItem(OWN_KEY)
  } catch {
    /* sin almacenamiento */
  }
  if (!on) {
    if (serverTheme && serverTheme !== espacioDe(current)) followServerTheme(serverTheme)
    else if (!serverTheme) setTheme(current)
  }
  listeners.forEach((l) => l())
}

export function useOwnTheme(): boolean {
  return useSyncExternalStore(subscribe, ownTheme)
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Avisa en cada cambio del tema o de la Interfaz (lo que usan los hooks de aquí; también para las pruebas). */
export const subscribeTheme = subscribe

export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribe, () => current)
}

// Otra ventana (otra pestaña del navegador) cambió el tema.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY && e.key !== OWN_KEY && e.key !== APARIENCIA_KEY && e.key !== null) return
    applyTheme(storedTheme())
    listeners.forEach((l) => l())
  })
}

// El sistema pasa de claro a oscuro (o al revés): en Automático, kywai cambia con él al momento.
sistema?.addEventListener?.('change', () => {
  if (apariencia() !== 'auto') return
  applyTheme(current)
  listeners.forEach((l) => l())
})
