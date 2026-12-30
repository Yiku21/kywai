// «Otra dirección»: conectar un agente de terminal a cualquier servicio compatible con OpenAI (OpenRouter, OmniRoute,
// el Ollama o LM Studio de tu equipo o una dirección propia), igual que Hermes. Para cada programa, qué variables lee
// (la dirección, la clave y el modelo) y cómo hay que escribir el nombre del modelo. Comprobado con cada programa real.

export type EndpointPreset = 'openrouter' | 'omniroute' | 'ollama' | 'custom'

export const ENDPOINT_PRESETS: Record<Exclude<EndpointPreset, 'custom'>, { url: string; keyUrl?: string; needsKey: boolean }> = {
  openrouter: { url: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/keys', needsKey: true },
  // La pasarela local de OmniRoute (http://127.0.0.1:20128/v1): sus claves salen de su panel («Endpoints»).
  omniroute: { url: 'http://127.0.0.1:20128/v1', needsKey: false },
  // Ollama en este equipo (también vale LM Studio cambiando el puerto a 1234).
  ollama: { url: 'http://127.0.0.1:11434/v1', needsKey: false }
}

/** Lo que recibe el programa: la variable de la clave, el entorno con la dirección y el modelo como lo pide. */
export interface EndpointSetup {
  keyEnv: string
  env: Record<string, string>
  model: string
}

type Recipe = (base: string, model: string) => EndpointSetup

const RECIPES: Record<string, Recipe> = {
  // Qwen Code: su modo «openai» lee la dirección, la clave y el modelo de estas tres variables.
  'qwen-code': (base, model) => ({ keyEnv: 'OPENAI_API_KEY', env: { OPENAI_BASE_URL: base, OPENAI_MODEL: model }, model }),
  // Aider (LiteLLM): «openai/<modelo>» con OPENAI_API_BASE apunta a cualquier servicio compatible.
  aider: (base, model) => ({ keyEnv: 'OPENAI_API_KEY', env: { OPENAI_API_BASE: base }, model: 'openai/' + model }),
  // gptme: su proveedor «local» usa OPENAI_BASE_URL (y OPENAI_API_KEY si la hay).
  gptme: (base, model) => ({ keyEnv: 'OPENAI_API_KEY', env: { OPENAI_BASE_URL: base }, model: 'local/' + model }),
  // Goose: proveedor «openai» con su servidor (OPENAI_HOST) y la ruta de chat (OPENAI_BASE_PATH) por separado.
  goose: (base, model) => {
    const url = new URL(base)
    const path = url.pathname.replace(/^\/+|\/+$/g, '')
    return {
      keyEnv: 'OPENAI_API_KEY',
      env: { GOOSE_PROVIDER: 'openai', OPENAI_HOST: url.origin, OPENAI_BASE_PATH: (path ? path + '/' : '') + 'chat/completions', GOOSE_DISABLE_KEYRING: '1' },
      model
    }
  }
}

/** Agentes que se pueden conectar a otra dirección compatible con OpenAI. */
export function endpointAgent(presetId: string): boolean {
  return presetId in RECIPES
}

/** Cómo queda el programa con esa dirección y ese modelo (sin la clave, que va aparte y cifrada). */
export function endpointSetup(presetId: string, base: string, model: string): EndpointSetup | null {
  const recipe = RECIPES[presetId] as Recipe | undefined
  const clean = normalizeEndpoint(base)
  return recipe && clean && model.trim() ? recipe(clean, model.trim()) : null
}

/** Todas las variables que alguna receta puede poner (para quitarlas al cambiar o quitar la conexión). */
export const ENDPOINT_ENV = ['OPENAI_BASE_URL', 'OPENAI_MODEL', 'OPENAI_API_BASE', 'GOOSE_PROVIDER', 'OPENAI_HOST', 'OPENAI_BASE_PATH']

/**
 * Limpia la dirección de un servicio compatible con OpenAI: http o https, sin usuario ni contraseña, sin «/models» ni
 * «/chat/completions» al final, y con «/v1» si no trae ruta. null si no vale.
 */
export function normalizeEndpoint(raw: string): string | null {
  const text = (raw ?? '').trim()
  if (!text || text.length > 500 || /\s/.test(text)) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) return null
  let path = url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/, '')
  if (!path) path = '/v1'
  return url.origin + path
}

/** El modelo que se elige solo de la lista: el automático de OmniRoute u OpenRouter si lo hay, si no el primero. */
export function pickEndpointModel(models: string[]): string {
  const auto = ['auto/smart', 'auto', 'openrouter/auto', 'openrouter/free'].find((id) => models.includes(id)) ?? models.find((id) => id.startsWith('auto/'))
  return auto ?? models[0] ?? ''
}
