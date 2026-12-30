// Conectar cuentas en el OmniRoute de tu espacio sin copiar direcciones (17 dic 2026: «no es intuitivo y queda feo»).
// Algunos proveedores (OpenAI Codex, xAI, Devin) solo dejan volver del inicio de sesión a una dirección fija de TU
// ordenador (http://localhost:1455/auth/callback…). Con OmniRoute en la nube, allí no escucha nadie y el navegador
// enseña «localhost refused to connect»: había que copiar la barra de direcciones y pegarla en el panel.
// Ahora la app de kywai de tu ordenador escucha un momento en esa dirección (oauthCatcher.ts), recoge la vuelta y se la
// pasa a tu espacio por el puente (deviceBridge.ts); el panel la rellena y pulsa «Connect» solo (omniRouteOAuthHelper.ts).

/** Dónde vuelve cada proveedor: el puerto y la ruta exactos que usa OmniRoute 3.8 (nada más se escucha). */
export const OAUTH_CALLBACKS: readonly { port: number; path: string }[] = [
  { port: 1455, path: '/auth/callback' }, // OpenAI Codex
  { port: 56121, path: '/callback' }, // xAI (Grok)
  { port: 56122, path: '/callback' }, // Grok CLI
  { port: 59653, path: '/callback' } // Devin Desktop
]

export interface OAuthCallbackTarget {
  /** «localhost» o «127.0.0.1», tal como la pide el proveedor. */
  host: 'localhost' | '127.0.0.1'
  port: number
  path: string
}

/** La vuelta de un inicio de sesión si es una de las conocidas en este ordenador; null si no (no se escucha nada). */
export function oauthCallbackTarget(redirectUri: unknown): OAuthCallbackTarget | null {
  if (typeof redirectUri !== 'string' || redirectUri.length > 200) return null
  const m = /^http:\/\/(localhost|127\.0\.0\.1):(\d{2,5})(\/[a-z/]*)$/.exec(redirectUri)
  if (!m) return null
  const port = Number(m[2])
  const path = m[3]
  return OAUTH_CALLBACKS.some((c) => c.port === port && c.path === path) ? { host: m[1] as OAuthCallbackTarget['host'], port, path } : null
}

/** El «state» de un inicio de sesión: lo que lo distingue de cualquier otro (texto corto y sin rarezas). */
export function validOAuthState(state: unknown): state is string {
  return typeof state === 'string' && /^[A-Za-z0-9._~-]{0,200}$/.test(state)
}

/**
 * ¿Es esta la vuelta que se espera? La misma ruta y, si se pidió con «state», el mismo. Devuelve la dirección completa
 * que se le da a OmniRoute (con el host que pidió el proveedor), o null.
 */
export function matchOAuthCallback(target: OAuthCallbackTarget, state: string, requestUrl: string): string | null {
  if (!requestUrl.startsWith('/') || requestUrl.length > 8192 || /[\r\n]/.test(requestUrl)) return null
  let url: URL
  try {
    url = new URL(requestUrl, `http://${target.host}:${target.port}`)
  } catch {
    return null
  }
  if (url.pathname !== target.path) return null
  if (state && url.searchParams.get('state') !== state) return null
  if (!url.searchParams.get('code') && !url.searchParams.get('error')) return null
  return `http://${target.host}:${target.port}${url.pathname}${url.search}`
}
