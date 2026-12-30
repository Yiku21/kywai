// FreeLLMAPI (MIT, github.com/tashfeenahmed/freellmapi): junta los planes gratis de decenas de proveedores (Google,
// Groq, Mistral, OpenRouter…) detrás de una sola dirección compatible con OpenAI y, cuando uno llega a su límite, salta
// solo al siguiente modelo. Corre en el equipo del usuario (su app de escritorio o Docker), con sus propias claves.
//
// kywai no lo instala ni guarda su clave: si está abierto, conecta con un botón a Hermes (el coordinador). Para eso
// usa su propia herramienta (`npx freellmapi setup-hermes --profile kywai`), que lee los modelos que sirve, hace copia
// de config.yaml y añade un proveedor «freellmapi-kywai» sin cambiar el modelo por defecto; la clave queda en el .env
// de Hermes. Después se elige con «/model» en el chat (hermesModels.ts lee ese proveedor).

import { refreshPath, sh } from './setup'
import { which } from './linuxDesktop'

/** Versión fija de su herramienta de configuración (la que se probó). Se sube a mano tras probar otra. */
export const FREELLMAPI_CLI = 'freellmapi@0.8.2'
export const FREELLMAPI_DEFAULT_URL = 'http://127.0.0.1:3001'

/**
 * Los agentes que se conectan, con el programa que delata que están instalados. Solo Hermes: con un perfil propio
 * se añade como un proveedor más. Los demás que admite su herramienta (OpenCode, Kilo, Aider, Goose, Qwen Code,
 * Crush) cambian su modelo por defecto o leen la clave de una variable que kywai no les pasa (probado con
 * freellmapi 0.8.2 y --dry-run, nov 2026), así que no se tocan.
 */
export const FREELLMAPI_AGENTS: { tool: string; bin: string; name: string }[] = [{ tool: 'hermes', bin: 'hermes', name: 'Hermes' }]

/** La dirección de FreeLLMAPI: FREELLMAPI_URL si está, si no la de siempre. */
export function freeLlmApiUrl(env = process.env): string {
  return (env.FREELLMAPI_URL?.trim() || FREELLMAPI_DEFAULT_URL).replace(/\/+$/, '').replace(/\/v1$/, '')
}

/** ¿Está abierto? Responde su panel (sin clave). */
export async function freeLlmApiStatus(url = freeLlmApiUrl()): Promise<{ running: boolean; url: string }> {
  try {
    const r = await fetch(`${url}/`, { signal: AbortSignal.timeout(2500) })
    return { running: r.status < 500, url }
  } catch {
    return { running: false, url }
  }
}

/** ¿Vale la clave única? Se prueba pidiendo la lista de modelos. */
export async function checkFreeLlmApiKey(key: string, url = freeLlmApiUrl()): Promise<'ok' | 'bad-key' | 'down'> {
  try {
    const r = await fetch(`${url}/v1/models`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) })
    if (r.status === 401 || r.status === 403) return 'bad-key'
    return r.ok ? 'ok' : 'down'
  } catch {
    return 'down'
  }
}

export interface FreeLlmApiConnect {
  /** Los agentes que quedaron conectados (por nombre). */
  connected: string[]
  /** Los que estaban pero fallaron, con la última línea de su salida. */
  failed: { name: string; why: string }[]
  /** Por qué no se pudo empezar: sin FreeLLMAPI abierto, clave mala o ningún agente que conectar. */
  error?: 'down' | 'bad-key' | 'no-agents'
}

/** La orden de su herramienta para un agente; la clave va en una variable, no en la línea de órdenes. */
export function setupCommand(tool: string, url: string): string {
  if (!FREELLMAPI_AGENTS.some((a) => a.tool === tool)) throw new Error(`agente desconocido: ${tool}`)
  // Con un perfil propio: se añade junto a lo que había y no cambia el modelo por defecto de nadie (ni el de Hermes).
  return `npx -y ${FREELLMAPI_CLI} setup-${tool} --url ${url} --profile kywai`
}

/** Conecta a FreeLLMAPI cada agente instalado de la lista. La clave no se guarda en kywai. */
export async function connectFreeLlmApi(rawKey: unknown, opts: { run?: typeof sh; url?: string; has?: (bin: string) => boolean } = {}): Promise<FreeLlmApiConnect> {
  const key = typeof rawKey === 'string' ? rawKey.trim() : ''
  const url = opts.url ?? freeLlmApiUrl()
  if (!key || key.length > 400 || /\s/.test(key)) return { connected: [], failed: [], error: 'bad-key' }
  const check = await checkFreeLlmApiKey(key, url)
  if (check !== 'ok') return { connected: [], failed: [], error: check }
  if (!opts.has) await refreshPath()
  const has = opts.has ?? ((bin: string) => !!which(bin))
  const present = FREELLMAPI_AGENTS.filter((a) => has(a.bin))
  if (!present.length) return { connected: [], failed: [], error: 'no-agents' }
  const run = opts.run ?? sh
  const result: FreeLlmApiConnect = { connected: [], failed: [] }
  const saved = process.env.FREELLMAPI_API_KEY
  process.env.FREELLMAPI_API_KEY = key
  try {
    for (const a of present) {
      const r = await run(setupCommand(a.tool, url), 3 * 60_000)
      if (r.code === 0) result.connected.push(a.name)
      else result.failed.push({ name: a.name, why: (r.out.trim().split(/\r?\n/).pop() ?? '').replaceAll(key, '•••').slice(0, 200) })
    }
  } finally {
    if (saved === undefined) delete process.env.FREELLMAPI_API_KEY
    else process.env.FREELLMAPI_API_KEY = saved
  }
  return result
}
