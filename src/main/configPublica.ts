// Lo que sale de la configuración hacia fuera del motor (la ventana, la web, Órbita, los mods) nunca lleva secretos
// (revisión de seguridad, 15 dic 2026). Un XSS en la interfaz o un cliente comprometido no se puede llevar así el
// código de acceso web, que abre todo kywai desde otro dispositivo. El código solo viaja por su canal propio
// (cowork:getWebAccess, que usa «Acceso remoto» para enseñar el enlace y el QR).
//
// webAccess va por lista de campos permitidos: un campo nuevo no sale hasta que se añade aquí a propósito.
import type { AppConfig, WebAccessConfig } from '@shared/types'

/** Campos de webAccess que pueden salir del motor. El código (`token`) no está: sale vacío. */
const WEB_ACCESS_PUBLIC = ['enabled', 'port', 'restrictClients'] as const satisfies ReadonlyArray<keyof WebAccessConfig>

function publicWebAccess(w: WebAccessConfig): WebAccessConfig {
  const out: Partial<WebAccessConfig> = {}
  for (const k of WEB_ACCESS_PUBLIC) if (w[k] !== undefined) (out as Record<string, unknown>)[k] = w[k]
  return { ...(out as Omit<WebAccessConfig, 'token'>), token: '' }
}

/** La configuración sin secretos, para mandarla fuera del motor. No cambia la original. */
export function publicConfig(cfg: AppConfig): AppConfig {
  return { ...cfg, webAccess: publicWebAccess(cfg.webAccess ?? { enabled: false, port: 8787, token: '' }) }
}

/** ¿Parece la configuración entera (lo que devuelven getConfig, addAgent, setCoordinator…)? */
export function isAppConfig(x: unknown): x is AppConfig {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  return Array.isArray(o.agents) && typeof o.workspaceRoot === 'string' && !!o.webAccess && typeof o.webAccess === 'object'
}

/** El resultado de una función del motor tal como puede salir: si es la configuración, sin secretos. */
export function withoutSecrets<T>(result: T): T {
  return (isAppConfig(result) ? publicConfig(result) : result) as T
}
