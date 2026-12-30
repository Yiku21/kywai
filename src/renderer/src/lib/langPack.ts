// La interfaz carga solo el diccionario de su idioma (y el inglés, que es el de reserva si falta un texto), no los
// cinco: eran 2,9 MB de los ~7 MB que la ventana leía al abrir. Se carga ANTES de importar la app (main.tsx), porque
// hay textos que se traducen al cargar cada módulo. Cambiar de idioma ya recarga la ventana (lib/i18n.ts).
import { hasDict, registerDict, type Lang } from '@shared/i18n'

type Pack = Exclude<Lang, 'es'>

const LOADERS: Record<Pack, () => Promise<Record<string, string>>> = {
  en: () => import('@shared/i18n-en').then((m) => m.en),
  pt: () => import('@shared/i18n-pt').then((m) => m.pt),
  fr: () => import('@shared/i18n-fr').then((m) => m.fr),
  zh: () => import('@shared/i18n-zh').then((m) => m.zh),
  hi: () => import('@shared/i18n-hi').then((m) => m.hi)
}

/** Los diccionarios que necesita un idioma: ninguno en español, el inglés en inglés y el suyo más el inglés en los demás. */
export function packsFor(id: Lang): Pack[] {
  if (id === 'es') return []
  return id === 'en' ? ['en'] : [id, 'en']
}

/** Carga lo que falte para ese idioma. Si un diccionario no llega a cargarse, la app abre igual (en español o inglés). */
export async function loadLangPacks(id: Lang): Promise<void> {
  await Promise.all(
    packsFor(id)
      .filter((p) => !hasDict(p))
      .map((p) =>
        LOADERS[p]()
          .then((dict) => registerDict(p, dict))
          .catch((e) => console.error('[kywai] no se pudo cargar el idioma', p, e))
      )
  )
}
