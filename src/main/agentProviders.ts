// Los proveedores guardados de un agente (shared/agentProviders.ts): cambiar de uno a otro con su clave, que va cifrada
// y aparte, y dar al motor la reserva con la que sigue si el que usa falla (agents/providerReserve.ts).
import type { AgentConfig } from '@shared/types'
import { MAX_PROVIDERS, presetOfAgent, providersOf, takesProviders, type AgentProvider, type AgentProviderChange } from '@shared/agentProviders'
import { endpointSetup, normalizeEndpoint } from '@shared/agentEndpoint'
import { tr } from '@shared/i18n'
import { LOCAL_KEY, withEndpoint } from './agentEndpoint'

export interface KeyStore {
  get(id: string): string | null
  set(id: string, key: string): void
  clear(id: string): void
}

const OPENROUTER = 'https://openrouter.ai/api/v1'
const MODEL_RE = /^\S{1,200}$/

/** Dónde va la clave de cada proveedor guardado. `keyId` es donde el agente guarda la que usa. */
const slot = (keyId: string, base: string): string => `${keyId}|${base}`

/** La clave guardada para esa dirección ('' si no tiene): nunca se manda a otra. */
export function providerKeyFor(agent: AgentConfig, keyId: string, base: string, keys: KeyStore): string {
  if (agent.cli?.endpoint === base) return keys.get(keyId) ?? ''
  return agent.cli?.providers?.some((p) => p.base === base) ? (keys.get(slot(keyId, base)) ?? '') : ''
}

/**
 * El agente con todo lo que usa ahora ya en su lista, también si venía de antes de la lista o si iba con la clave de
 * OpenRouter de su ficha: así cambiar de proveedor nunca pierde una clave.
 */
function remembered(agent: AgentConfig, keyId: string, keys: KeyStore): AgentProvider[] {
  const list = providersOf(agent)
  const key = keys.get(keyId)
  if (agent.cli?.endpoint) {
    if (key) keys.set(slot(keyId, agent.cli.endpoint), key)
    return list
  }
  if (!key?.startsWith('sk-or-')) return list
  if (list.some((p) => p.base === OPENROUTER)) {
    keys.set(slot(keyId, OPENROUTER), key)
    return list.map((p) => (p.base === OPENROUTER ? { ...p, hasKey: true } : p))
  }
  const model = agent.model.replace(/^openrouter\//, '') || agent.cli?.env?.OPENAI_MODEL || ''
  if (!MODEL_RE.test(model)) return list
  keys.set(slot(keyId, OPENROUTER), key)
  return [{ base: OPENROUTER, model, hasKey: true }, ...list]
}

/** El agente trabajando con ese proveedor (sin tocar ninguna clave). */
export function agentWith(agent: AgentConfig, p: AgentProvider): AgentConfig {
  const next = withEndpoint(agent, presetOfAgent(agent), p.base, p.model, p.hasKey)
  return { ...next, lightModel: p.light?.model, lightModelLabel: p.light?.label, strongModel: p.strong?.model, strongModelLabel: p.strong?.label }
}

function activate(agent: AgentConfig, keyId: string, p: AgentProvider, list: AgentProvider[], keys: KeyStore): AgentConfig {
  const key = p.hasKey ? keys.get(slot(keyId, p.base)) : null
  if (p.hasKey && !key) throw new Error(tr('Falta la clave de ese proveedor: vuelve a añadirlo'))
  const next = agentWith(agent, p)
  if (key) keys.set(keyId, key)
  else keys.clear(keyId)
  return { ...next, cli: { ...next.cli!, providers: [p, ...list.filter((x) => x.base !== p.base)] } }
}

/** Añade ese proveedor (o le cambia la clave o el modelo). Sin clave nueva vale la que ya tenía esa dirección. */
function put(agent: AgentConfig, keyId: string, list: AgentProvider[], input: { base: string; key: string; model: string }, keys: KeyStore): { p: AgentProvider; list: AgentProvider[] } {
  const base = normalizeEndpoint(input.base)
  const model = input.model.trim()
  if (!base || !MODEL_RE.test(model)) throw new Error(tr('Datos no válidos'))
  const old = list.find((x) => x.base === base)
  if (!old && list.length >= MAX_PROVIDERS) throw new Error(tr('Ya tienes {n} proveedores en este agente: quita uno antes', { n: MAX_PROVIDERS }))
  const key = input.key.trim() || providerKeyFor(agent, keyId, base, keys)
  if (key) keys.set(slot(keyId, base), key)
  const p: AgentProvider = { ...old, base, model, hasKey: !!key }
  return { p, list: old ? list.map((x) => (x === old ? p : x)) : [...list, p] }
}

/** «Guardar y probar» en «Configurar»: usa esa dirección ya, y la que tenía se queda en la lista. */
export function connectProvider(agent: AgentConfig, keyId: string, input: { base: string; key: string; model: string }, keys: KeyStore): AgentConfig {
  const { p, list } = put(agent, keyId, remembered(agent, keyId, keys), input, keys)
  return activate(agent, keyId, p, list, keys)
}

/** Un cambio de «Uso y modelos» → «Proveedores». Devuelve el agente ya cambiado. */
export function changeProvider(agent: AgentConfig, keyId: string, change: AgentProviderChange, keys: KeyStore): AgentConfig {
  if (!takesProviders(agent) || !change || typeof change.base !== 'string') throw new Error(tr('Datos no válidos'))
  const list = remembered(agent, keyId, keys)
  const withList = (providers: AgentProvider[]): AgentConfig => ({ ...agent, cli: { ...agent.cli!, providers } })
  if (change.do === 'add') {
    if (typeof change.key !== 'string' || typeof change.model !== 'string') throw new Error(tr('Datos no válidos'))
    const added = put(agent, keyId, list, change, keys)
    // El que ya está en uso, con otra clave u otro modelo: vale desde ahora.
    return added.p.base === agent.cli?.endpoint ? activate(agent, keyId, added.p, added.list, keys) : withList(added.list)
  }
  const at = list.findIndex((p) => p.base === change.base)
  const p = list[at]
  if (!p) throw new Error(tr('Ese proveedor ya no está en la lista'))
  const inUse = p.base === agent.cli?.endpoint
  switch (change.do) {
    case 'use':
      return activate(agent, keyId, p, list, keys)
    case 'remove':
      if (inUse) throw new Error(tr('Es el que está en uso: elige otro antes de quitarlo'))
      keys.clear(slot(keyId, p.base))
      return withList(list.filter((x) => x !== p))
    case 'reserve':
      return withList(list.map((x) => (x === p ? { ...x, manual: change.on ? undefined : true } : x)))
    case 'move': {
      const to = at + (change.by === -1 ? -1 : 1)
      // El que está en uso siempre va primero.
      if (inUse || !list[to] || list[to].base === agent.cli?.endpoint) return withList(list)
      const next = [...list]
      next.splice(at, 1)
      next.splice(to, 0, p)
      return withList(next)
    }
    default:
      throw new Error(tr('Datos no válidos'))
  }
}

/** Antes de volver a su clave o a su cuenta: el proveedor que usaba se queda guardado, con su clave. */
export function keepProviders(agent: AgentConfig, keyId: string, keys: KeyStore): AgentProvider[] | undefined {
  const list = takesProviders(agent) && agent.cli?.endpoint ? remembered(agent, keyId, keys) : agent.cli?.providers
  return list?.length ? list : undefined
}

/** «Quitar cuenta o clave» o quitar el agente: se borran también las claves de su lista. */
export function forgetProviders(agent: AgentConfig, keyId: string, keys: KeyStore): void {
  for (const p of providersOf(agent)) keys.clear(slot(keyId, p.base))
  if (agent.cli) delete agent.cli.providers
}

/** La reserva del agente, por orden: cada proveedor con el agente ya preparado y las variables con su clave. */
export function reserveOf(agent: AgentConfig, keyId: string, keys: KeyStore): { base: string; agent: AgentConfig; secrets: Record<string, string> }[] {
  if (!takesProviders(agent) || !agent.cli?.endpoint) return []
  return providersOf(agent)
    .slice(1)
    .filter((p) => !p.manual)
    .flatMap((p) => {
      const key = p.hasKey ? keys.get(slot(keyId, p.base)) : null
      if (p.hasKey && !key) return []
      const env = endpointSetup(presetOfAgent(agent), p.base, p.model)?.keyEnv
      // Sin clave lleva la de relleno: así nunca le llega la del proveedor en uso.
      return env ? [{ base: p.base, agent: agentWith(agent, p), secrets: { [env]: key || LOCAL_KEY } }] : []
    })
}
