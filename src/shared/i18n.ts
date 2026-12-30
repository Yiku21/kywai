// Idiomas de kywai, común a la interfaz y al motor. El texto en español del código es la clave: t('Ajustes')
// devuelve «Ajustes» en español y lo que diga el diccionario del idioma (i18n-en.ts, i18n-pt.ts…) en los demás; si
// falta, el inglés y, si tampoco está, el español (src/renderer/src/lib/i18n.test.ts avisa de cada texto sin traducir). Los huecos van entre llaves:
// t('Hace {n} min', { n: 5 }).
//
// Cada proceso fija su idioma: la interfaz, el de su dispositivo (lib/i18n.ts); el motor, el de config.json
// («language»), que la interfaz cambia al elegir idioma en Ajustes. En el motor, donde «t» suele ser una tarea, se
// importa como «tr».

export type Lang = 'es' | 'en' | 'pt' | 'fr' | 'zh' | 'hi'

/** Los idiomas de la app, cada uno con su nombre en su propio idioma. */
export const LANGS: ReadonlyArray<{ id: Lang; name: string }> = [
  { id: 'es', name: 'Español' },
  { id: 'en', name: 'English' },
  { id: 'pt', name: 'Português' },
  { id: 'fr', name: 'Français' },
  { id: 'zh', name: '中文' },
  { id: 'hi', name: 'हिन्दी' }
]

// Los diccionarios no se importan aquí: el motor los lee al pedir cada idioma (main/i18nMain.ts), las pruebas los cargan
// todos (i18nAll.ts) y la interfaz solo el suyo y el inglés
// (renderer/src/lib/langPack.ts), que son 2,9 MB que si no leería al abrir sin usarlos.
const DICTS: Partial<Record<Exclude<Lang, 'es'>, Record<string, string>>> = {}

/** Pone el diccionario de un idioma (sin él, ese idioma sale en inglés si está cargado, y si no en español). */
export function registerDict(id: Exclude<Lang, 'es'>, dict: Record<string, string>): void {
  DICTS[id] = dict
}

// El motor no lee los cinco diccionarios al arrancar (eran 3 MB y ~15 MB de memoria): deja aquí cómo leer cada uno y
// se lee la primera vez que se pide un texto en ese idioma, en el momento (sin esperas). Ver src/main/i18nMain.ts.
const LOADERS: Partial<Record<Exclude<Lang, 'es'>, () => Record<string, string> | undefined>> = {}

/** Cómo leer el diccionario de un idioma cuando haga falta (solo el motor; la interfaz usa registerDict). */
export function registerDictLoader(id: Exclude<Lang, 'es'>, load: () => Record<string, string> | undefined): void {
  LOADERS[id] = load
}

function dictOf(id: Exclude<Lang, 'es'>): Record<string, string> | undefined {
  const dict = DICTS[id]
  if (dict) return dict
  const load = LOADERS[id]
  if (!load) return undefined
  delete LOADERS[id]
  try {
    const loaded = load()
    if (loaded) DICTS[id] = loaded
    return loaded
  } catch (e) {
    console.error('[kywai] no se pudo leer el idioma', id, e)
    return undefined
  }
}

/** ¿Está cargado el diccionario de ese idioma? (el español no lo necesita). */
export function hasDict(id: Lang): boolean {
  return id === 'es' || !!DICTS[id] || !!LOADERS[id]
}

const LOCALES: Record<Lang, string> = { es: 'es-ES', en: 'en-US', pt: 'pt-BR', fr: 'fr-FR', zh: 'zh-CN', hi: 'hi-IN' }

/** Cómo se llama cada idioma dentro de una frase en español. */
const NAMES_ES: Record<Lang, string> = { es: 'español', en: 'inglés', pt: 'portugués', fr: 'francés', zh: 'chino (simplificado)', hi: 'hindi' }

/** El idioma de la app para un código del sistema («pt-BR», «fr», «zh-Hans-CN», «hi-IN»…); inglés si no es ninguno. */
export function langFromLocale(code: string | null | undefined): Lang {
  const base = (code ?? '').toLowerCase().split(/[-_]/)[0]
  return isLang(base) ? base : 'en'
}

/**
 * El idioma de la app según el sistema: el primero de sus idiomas preferidos que tenga kywai. Si el primero es inglés (o
 * uno que no tenemos) pero el formato regional es de otro idioma que sí tenemos («es-ES», «pt-BR»…), ese: un Windows
 * instalado en inglés en España abría kywai en inglés. Luego, otro de sus idiomas; sin nada conocido, inglés. La
 * primera pantalla del asistente deja cambiarlo.
 */
export function langFromSystem(preferred: ReadonlyArray<string | null | undefined>, region?: string | null): Lang {
  const ids = preferred.filter((code): code is string => !!code?.trim()).map((code) => langFromLocale(code))
  if (ids[0] && ids[0] !== 'en') return ids[0]
  const fromRegion = region?.trim() ? langFromLocale(region) : 'en'
  if (fromRegion !== 'en') return fromRegion
  return ids.find((id) => id !== 'en') ?? 'en'
}

let current: Lang = 'es'

export function isLang(value: unknown): value is Lang {
  return LANGS.some((l) => l.id === value)
}

export function lang(): Lang {
  return current
}

export function setCurrentLang(id: Lang): void {
  if (isLang(id)) current = id
}

/** Código BCP 47 para fechas y números (toLocaleString, Intl…). */
export function locale(): string {
  return LOCALES[current]
}

/**
 * Idioma «de esta llamada», si el proceso lo sabe (el motor lo fija con AsyncLocalStorage para escribir una respuesta en
 * el idioma de quien la pidió, no en el de la cuenta). Sin él, vale el del proceso.
 */
let override: (() => Lang | undefined) | null = null

export function setLangOverride(fn: (() => Lang | undefined) | null): void {
  override = fn
}

/** Traduce un texto escrito en español. Los {huecos} se rellenan con vars. */
export function t(text: string, vars?: Record<string, string | number | null | undefined>): string {
  return tIn(override?.() ?? current, text, vars)
}

/** Lo mismo que t(), en un idioma concreto (no el del proceso). */
export function tIn(id: Lang, text: string, vars?: Record<string, string | number | null | undefined>): string {
  const dict = id === 'es' ? undefined : dictOf(id)
  const out = dict?.[text] ?? (id === 'es' ? undefined : dictOf('en')?.[text]) ?? text
  if (!vars) return out
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m))
}

/**
 * Un texto por traducir más tarde, en el idioma de quien lo lea (los avisos de «Te necesita» los crea el motor del
 * servidor, pero cada app los muestra en el suyo). Los huecos pueden ser texto tal cual (lo que escribe un agente,
 * nombres) o, a su vez, otro texto por traducir.
 */
export interface Msg {
  msg: string
  vars?: Record<string, string | number | Msg | null | undefined>
}

/** Un texto por traducir más tarde (translate later): como tr(), pero se escribe en el idioma de quien lo lea. */
export function tl(text: string, vars?: Msg['vars']): Msg {
  return vars ? { msg: text, vars } : { msg: text }
}

export function isMsg(v: unknown): v is Msg {
  return !!v && typeof v === 'object' && typeof (v as Msg).msg === 'string'
}

/** Escribe un Msg (o un texto tal cual) en un idioma. */
export function renderMsg(m: Msg | string, id: Lang = current): string {
  if (!isMsg(m)) return m
  const vars: Record<string, string | number | null | undefined> = {}
  for (const [k, v] of Object.entries(m.vars ?? {})) vars[k] = isMsg(v) ? renderMsg(v, id) : v
  return tIn(id, m.msg, m.vars ? vars : undefined)
}

/** Lo mismo que t(), para el motor (allí «t» suele ser una tarea). */
export const tr = t

/** Para las instrucciones a los agentes: en qué idioma deben escribir lo que verá el usuario. */
export function replyLanguage(known?: string | null): string {
  // Como en Claude (27 dic 2026): se contesta en el idioma en que escribe el usuario, no en el de la app (con la
  // app en inglés y mensajes en español, Hermes contestaba en inglés). El de la app solo cuando no se sabe.
  // `known`: el idioma de su mensaje, si ya se sabe (quien no lo ve, como un agente con su tarea, lo recibe así).
  if (known) return `Responde en ${known}, el idioma en que escribe el usuario. Todo lo que vaya a ver (respuestas, títulos, resúmenes, avisos) va en ${known}, aunque estas instrucciones estén en español.`
  const name = NAMES_ES[current]
  return `Responde en el idioma en que te escribe el usuario (el de su último mensaje); si no se sabe, en ${name}. Todo lo que vaya a ver (respuestas, títulos, resúmenes, avisos) va en ese idioma, aunque estas instrucciones estén en español.`
}

/** Nombre del idioma del usuario, dentro de una frase en español («mensaje breve en inglés…»). */
export function userLanguageName(): string {
  return NAMES_ES[current]
}
