// Idioma de la interfaz en este dispositivo. El motor de traducción (t, diccionarios) está en @shared/i18n; aquí se
// elige y se recuerda el idioma, como el tema.
//
// El idioma se elige en ⚙ → Ajustes → Idioma y se recuerda en cada dispositivo. Si nunca se ha elegido, se usa el del
// sistema (el primero de sus idiomas que tenga la app; si no, inglés). Al cambiarlo se avisa al motor (para los avisos y las
// respuestas de Hermes) y la ventana se recarga: así los textos calculados al cargar cada módulo (listas de temas,
// nombres de zonas…) salen ya en el idioma nuevo.
import { isLang, lang, langFromLocale, LANGS, locale, setCurrentLang, t, type Lang } from '@shared/i18n'

export { lang, LANGS, locale, t, type Lang }

const KEY = 'aicowork.lang'

/** El idioma del sistema (o del navegador): el primero de su lista que tenga la app; si ninguno, inglés. */
export function systemLang(): Lang {
  try {
    const list = navigator.languages?.length ? navigator.languages : [navigator.language]
    const known = list.map((l) => langFromLocale(l)).find((id, i) => id !== 'en' || /^en\b/i.test(list[i] ?? ''))
    return known ?? 'en'
  } catch {
    return 'es'
  }
}

/** El idioma del servidor (el de la cuenta) visto la última vez, para los dispositivos que nunca eligieron uno. */
const SERVER_KEY = 'aicowork.lang.server'

/** El idioma guardado en este dispositivo; si nunca se eligió, el del servidor; si no, el del sistema. En las pruebas, español. */
export function storedLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (isLang(saved)) return saved
    const server = localStorage.getItem(SERVER_KEY)
    if (isLang(server) && import.meta.env?.MODE !== 'test') return server
  } catch {
    /* sin almacenamiento */
  }
  if (import.meta.env?.MODE === 'test') return 'es'
  return systemLang()
}

/** El idioma que trajo el último enlace con ?lang (el de la cuenta en Mi cuenta). */
const LINK_KEY = 'aicowork.lang.enlace'

/**
 * Un enlace con ?lang=xx elige el idioma (así abre Mi cuenta tu espacio de kywai Cloud, en el idioma de tu cuenta) y se
 * quita de la dirección. Mi cuenta lo manda en CADA entrada, también cuando la app se reabre tras actualizar: si aquí
 * ya hay un idioma elegido, solo lo cambia cuando el de la cuenta es otro que la última vez (manda lo último que elegiste).
 * Devuelve el idioma que puso el enlace, o null si no cambió nada.
 */
export function langFromLink(): Lang | null {
  try {
    const url = new URL(window.location.href)
    const id = url.searchParams.get('lang')
    if (!url.searchParams.has('lang')) return null
    url.searchParams.delete('lang')
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
    if (!isLang(id)) return null
    const before = localStorage.getItem(LINK_KEY)
    localStorage.setItem(LINK_KEY, id)
    if (isLang(localStorage.getItem(KEY)) && (before === null || before === id)) return null
    localStorage.setItem(KEY, id)
    return id
  } catch {
    return null
  }
}

/** El idioma llegó en el enlace de esta carga: el motor debe adoptarlo aunque ya tuviera otro. */
export const linkedLang: Lang | null = typeof window !== 'undefined' && import.meta.env?.MODE !== 'test' ? langFromLink() : null

setCurrentLang(storedLang())

/**
 * Lo que hace la interfaz con el idioma del motor al arrancar. El motor guarda el de la cuenta y lo comparten todos
 * sus dispositivos: uno que nunca eligió idioma lo sigue (y recarga una vez si cambió); uno que eligió, o un enlace
 * con ?lang, se lo dice al motor si aún no tiene o si es otro.
 */
export function syncWithEngine(engineLang: string | undefined, tellEngine: (id: Lang) => Promise<unknown>): 'reload' | 'tell' | 'none' {
  let chosen = false
  try {
    chosen = isLang(localStorage.getItem(KEY))
    if (!chosen && isLang(engineLang)) {
      localStorage.setItem(SERVER_KEY, engineLang)
      if (engineLang !== lang()) {
        if (import.meta.env?.MODE !== 'test') window.location.reload()
        return 'reload'
      }
      return 'none'
    }
  } catch {
    /* sin almacenamiento: se queda el del sistema */
  }
  if (!isLang(engineLang) || (linkedLang && engineLang !== lang())) {
    tellEngine(lang()).catch(() => {})
    return 'tell'
  }
  return 'none'
}

/** Pone el atributo lang de la página (lectores de pantalla, corrector, guiones). */
export function applyLang(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang()
}

/**
 * Cambia el idioma de este dispositivo, se lo dice al motor (si lo hay) y recarga la ventana para que todo salga ya
 * traducido. `tellEngine` recibe el idioma nuevo (por ejemplo, api.setLanguage).
 */
export async function setLang(id: Lang, tellEngine?: (id: Lang) => Promise<unknown>): Promise<void> {
  if (!isLang(id) || id === lang()) return
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* sin almacenamiento: dura hasta cerrar */
  }
  setCurrentLang(id)
  applyLang()
  try {
    await tellEngine?.(id)
  } catch {
    /* motor antiguo o sin conexión: la interfaz cambia igual */
  }
  if (import.meta.env?.MODE !== 'test') window.location.reload()
}

/** Solo para pruebas: cambia el idioma sin guardar ni recargar. */
export function __setLangForTests(id: Lang): void {
  setCurrentLang(id)
}

// Otra ventana (otra pestaña del navegador) cambió el idioma: recargar para seguirla.
if (typeof window !== 'undefined' && import.meta.env?.MODE !== 'test') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    if (storedLang() !== lang()) window.location.reload()
  })
}
