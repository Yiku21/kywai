// Las direcciones de kywai Cloud (Mi cuenta y los espacios) y los avisos cuando algo falla al conectar.
import { tr } from '@shared/i18n'

/** Mi cuenta de kywai Cloud, donde se inicia sesión para conectar este equipo (`KYWAI_CLOUD_PORTAL` para pruebas). */
export const CLOUD_PORTAL = 'https://cuenta.kywai.app'
/** Los espacios de kywai Cloud viven en `<id>.nube.kywai.app`. */
export const CLOUD_SPACE_DOMAIN = 'nube.kywai.app'

/**
 * La dirección del espacio que da el portal, si es de kywai Cloud: HTTPS, sin puerto ni ruta y en un subdominio de
 * `domain`. Así un portal falso o una respuesta alterada no pueden mandar la llave de este equipo a otro sitio.
 */
export function cloudSpaceOrigin(value: unknown, domain = CLOUD_SPACE_DOMAIN): string | null {
  if (typeof value !== 'string' || value.length > 200) return null
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return null
  const label = url.hostname.endsWith(`.${domain}`) ? url.hostname.slice(0, -domain.length - 1) : ''
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(label)) return null
  return `https://${url.hostname}`
}

/** Qué se le dice a quien conecta con kywai Cloud según lo que respondió el portal o su espacio (ya traducido). */
export function cloudProblem(status: number, code?: string): string {
  if (code === 'denied') return tr('Se rechazó la conexión en Mi cuenta. Si fue sin querer, vuelve a intentarlo.')
  if (code === 'expired' || status === 410 || code === 'INVALID_PAIRING_PASS') return tr('El código caducó antes de confirmarlo. Vuelve a intentarlo.')
  if (status === 429) return tr('Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.')
  return tr('kywai Cloud respondió con un error ({status}). Vuelve a intentarlo en un momento.', { status })
}
