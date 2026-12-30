import { plataforma } from './plataforma'
import { langFromSystem, type Lang } from '@shared/i18n'

/**
 * El idioma de kywai según el formato regional del sistema (por la puerta plataforma()).
 */
export function systemLanguage(): Lang {
  try {
    const locale = plataforma().idioma()
    return langFromSystem([locale], locale)
  } catch {
    return 'es'
  }
}
