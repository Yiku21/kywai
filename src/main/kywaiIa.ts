// «Con créditos kywai» (1.213.0; abierto a cuentas con plan en 1.214.0): usar Hermes con Claude, GPT o DeepSeek sin cuenta propia, pagando con créditos kywai.
// Va por el portal de Mi cuenta (`<portal>/api/ia/v1`, compatible con OpenAI): en kywai Cloud con el secreto del
// espacio y en la app del equipo con el token de la cuenta kywai enlazada, igual que el Agente kywai (agents/kywai.ts).
// El portal comprueba la cuenta, los topes y cobra por tokens; la clave de OpenRouter nunca sale de
// allí. Aquí solo se pregunta si se puede usar y lo que cuesta cada nivel.
import type { KywaiIaInfo, KywaiIaNivel } from '@shared/types'
import { kywaiPortal, type KywaiPortal } from './agents/kywai'

export const KYWAI_IA_TIERS = { light: 'kywai/rapido', standard: 'kywai/equilibrado', strong: 'kywai/maximo' } as const

type Fetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

const NIVELES = new Set(Object.values(KYWAI_IA_TIERS))

export function kywaiIaBase(portal: KywaiPortal): string {
  return portal.base + '/api/ia/v1'
}

function nivelesDe(raw: unknown): KywaiIaNivel[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((n) => {
    const o = (n ?? {}) as Record<string, unknown>
    if (typeof o.id !== 'string' || !NIVELES.has(o.id as never) || typeof o.creditosPor10 !== 'number') return []
    return [{ id: o.id as KywaiIaNivel['id'], modelo: typeof o.modelo === 'string' ? o.modelo : '', creditosPor10: o.creditosPor10,
      fuente: o.fuente === 'medido' ? 'medido' as const : 'estimado' as const }]
  })
}

/** Si «Con créditos kywai» se puede usar aquí y lo que cuesta cada nivel cada 10 mensajes. */
export async function kywaiIaInfo(portal: KywaiPortal | null = kywaiPortal(), fetchFn: Fetch = fetch as unknown as Fetch): Promise<KywaiIaInfo> {
  const none: KywaiIaInfo = { available: false, allowed: false, needsLink: !portal, credits: 0, niveles: [] }
  if (!portal) return none
  try {
    const res = await fetchFn(portal.base + '/api/ia/estado', { headers: { Authorization: `Bearer ${portal.token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
    if (res.status === 401) return { ...none, needsLink: true }
    if (!res.ok) return none
    const data = (await res.json()) as Record<string, unknown>
    return {
      available: data.enabled === true, allowed: data.allowed === true, needsLink: false,
      credits: typeof data.credits === 'number' ? data.credits : 0, plan: data.plan !== false, niveles: nivelesDe(data.niveles)
    }
  } catch {
    return none
  }
}
