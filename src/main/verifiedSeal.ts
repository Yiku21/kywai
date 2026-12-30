// Sello «Verificado» de los agentes del catálogo: se gana cada noche, no se regala.
//
// El comprobador de kywai cloud pide cada noche una consulta real a cada agente de sus cuentas de prueba y publica
// qué agentes contestaron. El catálogo enseña «Verificado» en esos y «Beta» en el resto. Si no hay datos recientes
// (el comprobador no corrió, o este equipo no tiene red) no se enseña ninguna etiqueta: mejor nada que un sello viejo.
import type { VerifiedSeal } from '@shared/types'

/** Solo publica si la noche salió bien, cuándo, con qué versión y qué agentes contestaron. Ni cuentas ni textos. */
export const SEAL_URL = 'https://cuenta.kywai.app/pruebas.json'

/** El sello caduca: una prueba de hace más de dos días ya no dice nada de hoy. */
const FRESH_MS = 48 * 3600_000
/** Cada cuánto se vuelve a preguntar: la prueba es una vez al día. */
const CACHE_MS = 6 * 3600_000
/** Si no se pudo leer (sin red, servidor caído), se reintenta antes. */
const RETRY_MS = 20 * 60_000
const AGENT_ID = /^[a-z0-9][a-z0-9._-]{0,39}$/

/**
 * Lo que publicó la nube, ya comprobado: null si no es lo esperado, si está caducado o si no trae ningún agente.
 * `cuando` llega en segundos.
 */
export function parseSeal(data: unknown, now: number): VerifiedSeal | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const { cuando, agentes } = data as { cuando?: unknown; agentes?: unknown }
  if (typeof cuando !== 'number' || !Number.isFinite(cuando) || cuando <= 0) return null
  const when = cuando * 1000
  // Una fecha del futuro es un reloj mal puesto: no se da por buena.
  if (now - when > FRESH_MS || when - now > 3600_000) return null
  if (!agentes || typeof agentes !== 'object' || Array.isArray(agentes)) return null
  const agents: Record<string, boolean> = {}
  for (const [id, ok] of Object.entries(agentes as Record<string, unknown>).slice(0, 200)) {
    if (AGENT_ID.test(id) && typeof ok === 'boolean') agents[id] = ok
  }
  return Object.keys(agents).length ? { when, agents } : null
}

let cached: { at: number; ok: boolean; seal: VerifiedSeal | null } | null = null
let pending: Promise<VerifiedSeal | null> | null = null

/** El sello de anoche, o null si no hay nada reciente que enseñar. Nunca lanza: sin red, no hay etiquetas. */
export function verifiedSeal(fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<VerifiedSeal | null> {
  if (cached && now() - cached.at < (cached.ok ? CACHE_MS : RETRY_MS)) {
    // Lo guardado también caduca mientras espera en memoria.
    return Promise.resolve(cached.seal && now() - cached.seal.when <= FRESH_MS ? cached.seal : null)
  }
  pending ??= (async () => {
    try {
      const res = await fetcher(SEAL_URL, { signal: AbortSignal.timeout(8_000), cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      cached = { at: now(), ok: true, seal: parseSeal(await res.json(), now()) }
    } catch {
      cached = { at: now(), ok: false, seal: null }
    } finally {
      pending = null
    }
    return cached.seal
  })()
  return pending
}

/** Solo para las pruebas: olvida lo guardado. */
export function forgetSeal(): void {
  cached = null
  pending = null
}
