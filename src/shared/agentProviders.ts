// Varios proveedores guardados para un mismo agente de terminal (Qwen Code, Aider, Goose y gptme): se cambia de uno a
// otro sin volver a pegar la clave y, si el que usa falla, sigue con el siguiente. Aquí solo va lo que se puede ver
// (dirección y modelo): las claves van aparte, cifradas (main/agentProviders.ts).
import type { AgentConfig } from './types'
import { ENDPOINT_PRESETS, endpointAgent, endpointSetup, normalizeEndpoint } from './agentEndpoint'
import { KEY_PROVIDERS } from './keyProviders'

type Tier = { model: string; label: string }

/** Un proveedor guardado. Su dirección lo identifica: hay uno por dirección. */
export interface AgentProvider {
  base: string
  /** El modelo, con el nombre que le da el proveedor. */
  model: string
  hasKey: boolean
  /** No se usa solo cuando falla el que está en uso. */
  manual?: boolean
  /** Los modelos de lo fácil y lo difícil que tenía el agente con este proveedor. */
  light?: Tier
  strong?: Tier
}

export type AgentProviderChange =
  | { do: 'add'; base: string; key: string; model: string }
  | { do: 'use' | 'remove'; base: string }
  | { do: 'reserve'; base: string; on: boolean }
  /** Una posición antes o después en la reserva. */
  | { do: 'move'; base: string; by: -1 | 1 }

/** Los proveedores que caben en un agente. */
export const MAX_PROVIDERS = 8

export const presetOfAgent = (a: AgentConfig): string => a.cli?.presetId ?? a.id

/** ¿Este agente puede guardar varios proveedores? */
export function takesProviders(a: AgentConfig): boolean {
  return a.provider === 'cli' && !!a.cli && !a.isSubagent && !a.accountId && !a.specialty && endpointAgent(presetOfAgent(a))
}

/** El modelo tal como lo llama el proveedor: sin lo que le pone delante cada programa («openai/», «local/»). */
export function plainModel(presetId: string, base: string, model: string): string {
  const prefix = endpointSetup(presetId, base, 'x')?.model.slice(0, -1) ?? ''
  return prefix && model.startsWith(prefix) ? model.slice(prefix.length) : model
}

/** El proveedor que usa ahora, con el modelo que tenga puesto el agente (null si va con su cuenta o su propia clave). */
export function currentProvider(a: AgentConfig): AgentProvider | null {
  const base = a.cli?.endpoint
  if (!base) return null
  const saved = a.cli?.providers?.find((p) => p.base === base)
  const tier = (model?: string, label?: string): Tier | undefined => (model ? { model, label: label || model } : undefined)
  const light = tier(a.lightModel, a.lightModelLabel)
  const strong = tier(a.strongModel, a.strongModelLabel)
  return {
    base,
    model: plainModel(presetOfAgent(a), base, a.model) || saved?.model || '',
    hasKey: !!a.cli?.apiKey,
    ...(saved?.manual ? { manual: true } : {}),
    ...(light ? { light } : {}),
    ...(strong ? { strong } : {})
  }
}

/** Los proveedores del agente, el que usa primero. */
export function providersOf(a: AgentConfig): AgentProvider[] {
  const now = currentProvider(a)
  const rest = (a.cli?.providers ?? []).filter((p) => p.base !== now?.base)
  return now ? [now, ...rest] : rest
}

/** Cómo se llama ese proveedor («OpenRouter», «Ollama»…) o, si no es conocido, su dirección. */
export function providerName(base: string): string {
  const known = KEY_PROVIDERS.find((p) => p.via === 'endpoint' && p.base === base)
  if (known) return known.name
  if (base === ENDPOINT_PRESETS.ollama.url) return 'Ollama'
  if (base === ENDPOINT_PRESETS.omniroute.url) return 'OmniRoute'
  try {
    return new URL(base).host
  } catch {
    return base
  }
}

/** Lo guardado en config.json, limpio: sin repetidos y solo con direcciones y modelos que valen. */
export function cleanProviders(v: unknown): AgentProvider[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: AgentProvider[] = []
  const tier = (t: unknown): Tier | undefined => {
    const x = t as Partial<Tier> | null | undefined
    return typeof x?.model === 'string' && x.model ? { model: x.model, label: typeof x.label === 'string' ? x.label : x.model } : undefined
  }
  for (const raw of v) {
    const p = raw as Partial<AgentProvider> | null
    const base = typeof p?.base === 'string' ? normalizeEndpoint(p.base) : null
    if (!p || !base || typeof p.model !== 'string' || !p.model || out.some((x) => x.base === base)) continue
    const light = tier(p.light)
    const strong = tier(p.strong)
    out.push({ base, model: p.model, hasKey: p.hasKey === true, ...(p.manual === true ? { manual: true } : {}), ...(light ? { light } : {}), ...(strong ? { strong } : {}) })
  }
  return out.length ? out.slice(0, MAX_PROVIDERS) : undefined
}
