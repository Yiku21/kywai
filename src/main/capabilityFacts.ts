/**
 * «¿Se puede aquí?»: los hechos de este equipo que alimentan la tabla de capacidades (shared/capabilities.ts). Se
 * comprueban de verdad (qué voz hay, si es kywai cloud, si hay un equipo conectado…) y la voz se guarda un minuto:
 * quien coordina los recibe en cada encargo y no puede esperar a que respondan varios programas cada vez.
 */
import type { AgentAccess } from '@shared/types'
import type { CapFacts } from '@shared/capabilities'
import { computerAvailable, computerSummary } from './computerControl'
import { pizarrasPortal } from './pizarras'
import { voiceStatus } from './voz'

/** Lo que solo sabe el motor: los permisos de los agentes y si hay modelos locales respondiendo. */
export interface CapContext {
  access: AgentAccess
  local: CapFacts['local']
  /** El proyecto del encargo (en kywai cloud: para saber desde qué equipo escribe el usuario). */
  projectId?: string
}

/** Cuánto vale lo comprobado antes de volver a mirar. */
export const CAP_FRESH_MS = 60_000
/** Lo más que se espera a la comprobación al preparar un encargo: si tarda más, va lo último que se supo (o nada). */
export const CAP_WAIT_MS = 2500

type Voice = CapFacts['voice']

/** De la voz que hay y del equipo, los hechos de la tabla. Pura: se prueba sin lanzar nada. */
export function capFactsFrom(voice: Voice, ctx: CapContext, env: { cloud: boolean; computer: boolean; pcs?: { list: string[]; here?: string }; colab?: boolean }): CapFacts {
  return {
    cloud: env.cloud,
    access: ctx.access === 'full' ? 'full' : ctx.access === 'ask' ? 'ask' : 'limited',
    voice,
    computer: env.computer,
    ...(env.pcs?.list.length ? { computerPcs: env.pcs.list, ...(env.pcs.here ? { computerHere: env.pcs.here } : {}) } : {}),
    local: ctx.local,
    ...(env.colab !== undefined ? { colab: env.colab } : {})
  }
}

let cached: { at: number; voice: Voice } | null = null
let pending: Promise<Voice> | null = null

async function voiceNow(): Promise<Voice> {
  if (cached && Date.now() - cached.at < CAP_FRESH_MS) return cached.voice
  pending ??= voiceStatus()
    .then((voice) => {
      cached = { at: Date.now(), voice }
      return voice
    })
    .finally(() => {
      pending = null
    })
  return pending
}

const TIMEOUT = Symbol('timeout')

/**
 * Los hechos de ahora. Si la comprobación tarda más de CAP_WAIT_MS, devuelve lo último que se supo (sigue mirando por
 * detrás para la próxima) o null si aún no se sabe nada: entonces la tabla no se enseña, que es mejor que inventarla.
 */
export async function gatherCapFacts(ctx: CapContext, waitMs = CAP_WAIT_MS): Promise<CapFacts | null> {
  let voice: Voice | typeof TIMEOUT
  try {
    voice = await Promise.race([voiceNow(), new Promise<typeof TIMEOUT>((ok) => setTimeout(() => ok(TIMEOUT), waitMs))])
  } catch {
    voice = TIMEOUT
  }
  if (voice === TIMEOUT) {
    if (!cached) return null
    voice = cached.voice
  }
  const cloud = process.env.KYWAI_CLOUD === '1'
  return capFactsFrom(voice, ctx, { cloud, computer: computerAvailable(), ...(cloud ? { pcs: computerSummary(ctx.projectId) } : {}), colab: !!pizarrasPortal() })
}
