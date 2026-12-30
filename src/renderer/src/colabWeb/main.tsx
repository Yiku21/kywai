// kywai Colab en la web (cuenta.kywai.app/cuenta/pizarras y, en el PC, la app «kywai Colab»): el mismo lienzo que la
// app, empaquetado aparte. Antes de importar la interfaz se carga el diccionario del idioma (como en main.tsx).
import { lang } from '@/lib/i18n'
import { loadLangPacks } from '@/lib/langPack'

void loadLangPacks(lang())
  .catch(() => undefined)
  .then(() => import('./start'))
