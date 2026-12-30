// «Configura Hermes» → «Conéctalo» (OpenRouter, OmniRoute u otra dirección compatible) y el encendido de OmniRoute al
// abrir kywai, sacado de index.ts tal cual (1.31.0).
import { join } from 'node:path'
import { homedir } from 'node:os'
import type { AgentConfig, HermesEndpointResult } from '@shared/types'
import { getConfig, saveConfig } from './config'
import { cloudHermesOmniRoute, startOmniRoute, teamUsesLocalOmniRoute } from './omniroute'
import { ensureSpaceOmniRoute, spaceConnections, spaceHermesKey } from './omniRouteSpace'
import { keys } from './keys'
import { hermesHome } from './hermesModels'
import { HERMES_ACCOUNT_CATALOG, HERMES_ENDPOINT_NAMES, hermesAccountModels, hermesReserveKeyId, OMNIROUTE_URL, writeHermesFallbacks, OPENROUTER_URL, fetchEndpointModels, hermesPython, normalizeBaseUrl, pickHermesTiers, rememberHermesModels, writeHermesProvider } from './hermesEndpoint'
import { emit } from './events'
import { addInbox, resolveInboxWhere } from './inbox'
import { tl, tr } from '@shared/i18n'
import { CLOUD } from './cloudAgentKeys'
import { kywaiPortal } from './agents/kywai'
import { KYWAI_IA_TIERS, kywaiIaBase, kywaiIaInfo } from './kywaiIa'

/**
 * «Configura Hermes» → «Conéctalo»: Hermes trabaja con OpenRouter, con OmniRoute (en tu equipo) o con otra dirección
 * compatible con OpenAI. Se comprueba la dirección y la clave pidiendo su lista de modelos, se escribe el proveedor en
 * config.yaml de Hermes (la clave no: va cifrada en kywai y se le pasa al lanzarlo) y se elige el modelo automático.
 * Después la ventana lo prueba con un mensaje de verdad («Probar»).
 */
/** El Python del entorno de Hermes (en la nube, en el equipo o en Windows). */
export function hermesPythonPath(): string | null {
  return hermesPython([
    '/opt/kywai-hermes/agent/.hermes/bin/hermes',
    join(homedir(), '.hermes', 'hermes-agent', 'venv', 'bin', 'hermes'),
    join(homedir(), '.local', 'bin', 'hermes'),
    join(hermesHome(), 'hermes-agent', 'venv', 'bin', 'hermes'),
    join(hermesHome(), 'hermes-agent', 'venv', 'Scripts', 'python.exe')
  ])
}

/**
 * Pregunta a Hermes qué modelos deja tu cuenta de Claude o de ChatGPT y los guarda (el que ya funciona, siempre). Si
 * Hermes no lo sabe decir, se guarda su catálogo de respaldo.
 */
export const hermesModelsAsked = new Set<string>()
export async function refreshHermesAccountModels(agentId: string, provider: 'openai-codex' | 'anthropic', working?: string): Promise<void> {
  const python = hermesPythonPath()
  const listed = python ? await hermesAccountModels(python, provider) : []
  const models = listed.length ? listed : HERMES_ACCOUNT_CATALOG[provider]
  rememberHermesModels(agentId, provider, working && !models.includes(working) ? [working, ...models] : models)
}

export async function connectHermesEndpoint(agentId: unknown, kind: unknown, url: unknown, key: unknown): Promise<HermesEndpointResult> {
  const agent = getConfig().agents.find((a) => a.id === agentId && a.provider === 'hermes' && !a.isSubagent)
  if (!agent) throw new Error(tr('Ese agente no está en tu equipo.'))
  if (kind !== 'openrouter' && kind !== 'omniroute' && kind !== 'custom' && kind !== 'kywai') throw new Error(tr('Datos no válidos'))
  if (kind === 'kywai') return connectKywaiCredits(agent)
  // En la nube, «OmniRoute» es el del ESPACIO (viene en su imagen: se prepara y se enciende ahí, nunca en tu ordenador) y
  // usa las suscripciones que conectaste en Mi cuenta. El OmniRoute del ordenador ya no se usa con Hermes en la nube.
  const how = CLOUD && kind === 'omniroute' ? cloudHermesOmniRoute(typeof url === 'string' ? url : '') : null
  let spaceKey = ''
  if (how === 'space') {
    if (await ensureSpaceOmniRoute()) return { ok: false, reason: 'offline' }
    // Sin ninguna suscripción conectada, no hay nada que probar: la ventana manda a Mi cuenta.
    if (!(await spaceConnections().catch(() => [])).length) return { ok: false, reason: 'empty' }
    spaceKey = await spaceHermesKey().catch(() => '')
    if (!spaceKey) return { ok: false, reason: 'offline' }
  }
  const typedSecret = spaceKey ? '' : typeof key === 'string' ? key.trim() : ''
  if ((typedSecret && !/^[\x21-\x7e]{8,400}$/.test(typedSecret)) || (kind === 'openrouter' && !typedSecret)) return { ok: false, reason: 'key' }
  const secret = spaceKey || typedSecret
  const base = how === 'space' ? OMNIROUTE_URL : kind === 'openrouter' ? OPENROUTER_URL : normalizeBaseUrl(typeof url === 'string' && url.trim() ? url : kind === 'omniroute' ? OMNIROUTE_URL : '')
  if (!base) return { ok: false, reason: 'url' }
  const listed = await fetchEndpointModels(base, secret)
  if (!listed.ok) return { ok: false, reason: listed.reason }
  const provider = kind === 'openrouter' ? 'openrouter' : HERMES_ENDPOINT_NAMES[kind]
  // Con OmniRoute u otra pasarela, kywai elige el mejor modelo que tengas para cada dificultad (Fácil, Normal, Difícil).
  const tiers = kind === 'openrouter' ? { standard: 'openrouter/free' } : pickHermesTiers(listed.models)
  const model = tiers.standard
  if (kind !== 'openrouter') writeHermesProvider(hermesHome(), provider, base)
  // En la nube, las claves de los agentes van con «cloud:» (las borra «Quitar cuenta o clave»).
  const keyId = (CLOUD ? 'cloud:' : '') + agent.id
  // La de OpenRouter se guarda también de reserva: si un día su OmniRoute no responde, Hermes sigue con ella.
  const openRouterKey = kind === 'openrouter' ? secret : agent.modelProvider === 'openrouter' ? keys().get(keyId) : null
  if (openRouterKey) keys().set(hermesReserveKeyId(agent.id, CLOUD), openRouterKey)
  if (secret) keys().set(keyId, secret)
  else keys().clear(keyId)
  agent.modelProvider = provider
  agent.model = model
  agent.modelLabel = kind === 'openrouter' ? 'OpenRouter Free' : model
  if (kind !== 'openrouter') {
    const t2 = tiers as { light?: string; strong?: string }
    agent.lightModel = t2.light
    agent.lightModelLabel = t2.light
    agent.strongModel = t2.strong
    agent.strongModelLabel = t2.strong
  }
  rememberHermesModels(agent.id, provider, kind === 'openrouter' ? [model] : listed.models)
  // Con el OmniRoute del espacio, si se acaba su cupo Hermes sigue con la clave de OpenRouter de reserva (si la hay).
  if (how === 'space') writeHermesFallbacks(hermesHome(), keys().get(hermesReserveKeyId(agent.id, true)) ? [{ provider: 'openrouter', model: 'openrouter/free' }] : [])
  saveConfig()
  emit({ kind: 'config.updated', config: getConfig() })
  return { ok: true, provider, model, models: listed.models.length }
}
/**
 * «Con créditos kywai»: Hermes con Claude, GPT o DeepSeek pagando con créditos kywai, por el portal de Mi cuenta. Sin
 * clave que pegar: usa el secreto del espacio (nube) o el token de la cuenta kywai enlazada (app del equipo). Fácil,
 * Normal y Difícil van a los tres niveles (rápido, equilibrado y máximo).
 */
async function connectKywaiCredits(agent: AgentConfig): Promise<HermesEndpointResult> {
  const portal = kywaiPortal()
  if (!portal) return { ok: false, reason: 'cuenta' }
  const info = await kywaiIaInfo(portal)
  if (info.needsLink) return { ok: false, reason: 'cuenta' }
  if (!info.available) return { ok: false, reason: 'offline' }
  if (!info.allowed) return { ok: false, reason: info.plan === false ? 'plan' : 'prueba' }
  const base = kywaiIaBase(portal)
  const listed = await fetchEndpointModels(base, portal.token)
  if (!listed.ok) return { ok: false, reason: listed.reason }
  const provider = HERMES_ENDPOINT_NAMES.kywai
  writeHermesProvider(hermesHome(), provider, base)
  const keyId = (CLOUD ? 'cloud:' : '') + agent.id
  // La de OpenRouter (si la había) queda de reserva, como al pasar a OmniRoute.
  const openRouterKey = agent.modelProvider === 'openrouter' ? keys().get(keyId) : null
  if (openRouterKey) keys().set(hermesReserveKeyId(agent.id, CLOUD), openRouterKey)
  keys().set(keyId, portal.token)
  agent.modelProvider = provider
  agent.model = KYWAI_IA_TIERS.standard
  agent.modelLabel = KYWAI_IA_TIERS.standard
  agent.lightModel = KYWAI_IA_TIERS.light
  agent.lightModelLabel = KYWAI_IA_TIERS.light
  agent.strongModel = KYWAI_IA_TIERS.strong
  agent.strongModelLabel = KYWAI_IA_TIERS.strong
  rememberHermesModels(agent.id, provider, listed.models)
  saveConfig()
  emit({ kind: 'config.updated', config: getConfig() })
  return { ok: true, provider, model: KYWAI_IA_TIERS.standard, models: listed.models.length }
}

/**
 * Al abrir kywai: si algún Hermes del equipo trabaja con el OmniRoute de este equipo y no contesta, se enciende. Si no
 * se puede, se avisa en «Te necesita» (y el aviso se cierra solo cuando vuelve a funcionar).
 */
export async function autoStartOmniRoute(): Promise<void> {
  if (!teamUsesLocalOmniRoute(getConfig().agents)) return
  const up = await startOmniRoute().catch(() => false)
  if (up) {
    resolveInboxWhere((i) => i.key === 'omniroute-apagado', tr('OmniRoute ya funciona'))
    return
  }
  addInbox({
    kind: 'blocked',
    key: 'omniroute-apagado',
    title: tl('Hermes usa OmniRoute, pero no se pudo encender'),
    detail: tl('Ábrelo en Ajustes → Agentes → Hermes → OmniRoute y pulsa «Instalar y preparar OmniRoute». Lo que pasó queda en omniroute.log, en la carpeta de datos de kywai.'),
    actions: [{ id: 'dismiss', label: tl('Entendido') }]
  })
}
