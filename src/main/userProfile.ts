// El perfil de quien usa kywai (perfil-cloud.json en los datos de la app): cómo quiere que le llamen y a qué se dedica.
// Lo escribe «Tu perfil» de Mi cuenta; quien coordina lo lee en cada encargo como datos para adaptar el trabajo, nunca
// como órdenes. (La entrevista de negocio de la bienvenida se quitó el 15 dic 2026: está en el repo kywai-marketing.
// Lo que ya contestó alguien se queda en su archivo y sigue llegando a quien coordina.)
import { promises as fsp } from 'node:fs'

export interface UserProfile {
  name: string
  reference: string
  interests: string
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** Lee y limpia el perfil guardado (vacío si no hay o no se entiende). */
export function parseProfile(raw: string): UserProfile {
  let value: unknown = {}
  try {
    value = JSON.parse(raw)
  } catch {
    value = {}
  }
  const p = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  return { name: str(p.name, 80), reference: str(p.reference, 16), interests: str(p.interests, 400) }
}

export async function readProfile(path: string): Promise<UserProfile> {
  try {
    return parseProfile(await fsp.readFile(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('No se pudo leer el perfil')
    return parseProfile('{}')
  }
}

/** Guarda cambiando solo lo que llega (lo demás se conserva, también lo que no conoce esta versión). */
export async function saveProfile(path: string, patch: Partial<UserProfile>): Promise<UserProfile> {
  let saved: Record<string, unknown> = {}
  try {
    const raw = JSON.parse(await fsp.readFile(path, 'utf8')) as unknown
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) saved = raw as Record<string, unknown>
  } catch {
    saved = {}
  }
  const next = { ...saved, ...(await readProfile(path)), ...patch }
  await fsp.writeFile(path + '.tmp', JSON.stringify(next), { mode: 0o600 })
  await fsp.rename(path + '.tmp', path)
  return next
}

/** El perfil para quien coordina: el JSON tal cual. */
export function profileForCoordinator(raw: string): string {
  return raw.trim() ? raw : ''
}
