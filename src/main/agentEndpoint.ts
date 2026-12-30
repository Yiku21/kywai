// «Otra dirección» para los agentes de terminal (Qwen Code, Aider, Goose, gptme): se comprueba la dirección con GET
// /models, se le ponen al agente sus variables y su modelo, y se le quitan al cambiar de forma de conectarse.
// La clave se guarda aparte, cifrada (keys), y solo llega al programa al lanzarlo.
import type { AgentConfig, EndpointModels } from '@shared/types'
import { ENDPOINT_ENV, endpointSetup, normalizeEndpoint } from '@shared/agentEndpoint'

export type { EndpointModels } from '@shared/types'

/** Los modelos que ofrece la dirección (GET /models). 'empty': responde pero sin modelos (OmniRoute sin proveedor). */
export async function endpointModels(raw: string, key: string, ms = 15_000, fetcher: typeof fetch = fetch): Promise<EndpointModels> {
  const base = normalizeEndpoint(raw)
  if (!base) return { ok: false, reason: 'bad' }
  let res: Response
  try {
    res = await fetcher(base + '/models', { headers: key ? { Authorization: 'Bearer ' + key } : {}, signal: AbortSignal.timeout(ms) })
  } catch {
    return { ok: false, reason: 'offline' }
  }
  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'auth' }
  if (res.status >= 502 && res.status <= 504) return { ok: false, reason: 'offline' }
  if (!res.ok) return { ok: false, reason: 'bad' }
  try {
    const raw = (await res.json()) as { data?: Array<{ id?: unknown }>; models?: Array<{ name?: unknown; id?: unknown }> } | Array<{ id?: unknown }>
    // Together contesta la lista suelta, sin «data».
    const body = Array.isArray(raw) ? { data: raw, models: undefined } : raw
    const list = (body.data ?? body.models ?? []).map((m) => (m as { id?: unknown }).id ?? (m as { name?: unknown }).name).filter((id): id is string => typeof id === 'string' && !!id)
    return list.length ? { ok: true, models: [...new Set(list)].slice(0, 500) } : { ok: false, reason: 'empty' }
  } catch {
    return { ok: false, reason: 'bad' }
  }
}

/** Sin clave (Ollama, OmniRoute sin claves) los programas igual piden una: esta no da acceso a nada. */
export const LOCAL_KEY = 'kywai-local'

/** El agente apuntando a esa dirección: sus variables, su modelo y dónde leer la clave. */
export function withEndpoint(agent: AgentConfig, presetId: string, base: string, model: string, hasKey: boolean): AgentConfig {
  const setup = endpointSetup(presetId, base, model)
  if (!agent.cli || !setup) throw new Error('Dirección o modelo no válidos')
  const env = stripEndpoint(agent.cli.env)
  Object.assign(env, setup.env)
  if (!hasKey) env[setup.keyEnv] = LOCAL_KEY
  else delete env[setup.keyEnv]
  return {
    ...agent,
    model: setup.model,
    modelLabel: model,
    cli: {
      ...agent.cli,
      env,
      endpoint: normalizeEndpoint(base) ?? base,
      apiKey: hasKey ? { env: setup.keyEnv, label: 'la clave de esa dirección', url: '' } : undefined
    }
  }
}

/** El agente sin «Otra dirección» (vuelve a su cuenta o a la clave de su proveedor). */
export function withoutEndpoint(agent: AgentConfig): AgentConfig {
  if (!agent.cli?.endpoint) return agent
  const env = stripEndpoint(agent.cli.env)
  delete env.OPENAI_API_KEY
  const { endpoint: _drop, ...cli } = agent.cli
  void _drop
  return { ...agent, model: '', modelLabel: '', cli: { ...cli, env, apiKey: agent.cli.apiKey?.env === 'OPENAI_API_KEY' ? undefined : agent.cli.apiKey } }
}

function stripEndpoint(env: Record<string, string> | undefined): Record<string, string> {
  const out = { ...(env ?? {}) }
  for (const name of ENDPOINT_ENV) delete out[name]
  if (out.OPENAI_API_KEY === LOCAL_KEY) delete out.OPENAI_API_KEY
  return out
}
