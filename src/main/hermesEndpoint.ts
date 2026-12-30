// Con qué proveedor de modelos trabaja Hermes, elegido en «Configura Hermes» (paso «Conéctalo»): OpenRouter, OmniRoute
// (la pasarela que corre en tu equipo, https://github.com/diegosouzapw/OmniRoute) u otra dirección compatible con la
// API de OpenAI (LiteLLM, un servidor propio…). Para OmniRoute y la dirección propia, kywai añade a config.yaml de
// Hermes un proveedor con nombre (`providers:`) cuya clave no se escribe en el archivo: es `${KYWAI_HERMES_KEY}`, que
// kywai le pasa al lanzarlo (la clave se guarda cifrada en keys.ts). Comprobado con Hermes real: `--provider omniroute`
// con ese bloque llama a <dirección>/chat/completions con la clave como «Bearer».
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { HermesEndpointKind } from '@shared/types'

export type { HermesEndpointKind }

/** Dirección de OmniRoute en tu equipo (su panel y su API van en el puerto 20128). */
export const OMNIROUTE_URL = 'http://127.0.0.1:20128/v1'
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1'
/** Variable con la que Hermes lee la clave de OmniRoute o de la dirección propia (nunca se escribe en config.yaml). */
export const HERMES_KEY_ENV = 'KYWAI_HERMES_KEY'
/** Nombres de los proveedores que kywai escribe en config.yaml de Hermes. */
export const HERMES_ENDPOINT_NAMES: Record<Exclude<HermesEndpointKind, 'openrouter'>, string> = { omniroute: 'omniroute', custom: 'kywai-propio', kywai: 'kywai-creditos' }

/**
 * La clave de OpenRouter «de reserva» de un Hermes: si su OmniRoute no responde (equipo apagado, sin suscripciones,
 * límite alcanzado), Hermes sigue con los modelos gratis de OpenRouter en vez de quedarse parado. En la nube va con
 * «cloud:» (la borra «Quitar cuenta o clave»).
 */
export function hermesReserveKeyId(agentId: string, cloud = process.env.KYWAI_CLOUD === '1'): string {
  return (cloud ? 'cloud:' : '') + 'openrouter-reserva:' + agentId
}

/** El proveedor es uno de los que kywai escribe (su clave va en KYWAI_HERMES_KEY). */
export function isKywaiHermesProvider(name: string | undefined): boolean {
  return !!name && Object.values(HERMES_ENDPOINT_NAMES).includes(name)
}

/** La variable con la que Hermes recibe la clave guardada en kywai para ese proveedor (null si no usa ninguna). */
export function hermesKeyEnv(provider: string | undefined): string | null {
  if (isKywaiHermesProvider(provider)) return HERMES_KEY_ENV
  if (provider === 'openrouter') return 'OPENROUTER_API_KEY'
  return null
}

/**
 * La dirección base tal como la espera Hermes: http(s), sin barra final y sin «/chat/completions» ni «/models» si se
 * pegó la de una llamada. Una dirección sin ruta («http://mi-servidor:4000») lleva /v1, como casi todas las pasarelas.
 * null si no es una dirección web válida.
 */
export function normalizeBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let text = raw.trim()
  if (!text || text.length > 300 || /\s/.test(text)) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text)) return null
  if (!/^https?:\/\//i.test(text)) text = 'http://' + text
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password || url.search || url.hash) return null
  let path = url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|completions|models)$/i, '')
  if (!path) path = '/v1'
  return `${url.protocol}//${url.host}${path}`
}

/** Modelo con el que empieza: el «automático» de la pasarela si lo tiene; si no, el primero. */
export function pickHermesModel(models: string[]): string {
  for (const id of ['auto/smart', 'auto', 'auto/best', 'openrouter/free']) if (models.includes(id)) return id
  return models.find((m) => m.startsWith('auto/')) ?? models[0] ?? ''
}

export type ModelsResult = { ok: true; models: string[] } | { ok: false; reason: 'offline' | 'auth' | 'bad' | 'empty' }

/** Los modelos que ofrece una dirección compatible con OpenAI (GET /models). Sirve también para comprobar la clave. */
export async function fetchEndpointModels(baseUrl: string, key: string, timeoutMs = 8000, fetcher: typeof fetch = fetch): Promise<ModelsResult> {
  let res: Response
  try {
    res = await fetcher(`${baseUrl}/models`, {
      headers: { Accept: 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch {
    return { ok: false, reason: 'offline' }
  }
  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'auth' }
  // Una pasarela que no llega a su destino (en kywai cloud, el relevo sin tu equipo conectado) cuenta como apagada.
  if (res.status === 502 || res.status === 503 || res.status === 504) return { ok: false, reason: 'offline' }
  if (!res.ok) return { ok: false, reason: 'bad' }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    return { ok: false, reason: 'bad' }
  }
  const list = body && typeof body === 'object' ? (body as { data?: unknown }).data : null
  if (!Array.isArray(list)) return { ok: false, reason: 'bad' }
  const models = [...new Set(list.map((m) => (m && typeof m === 'object' ? (m as { id?: unknown }).id : null)).filter((id): id is string => typeof id === 'string' && /^[\w.:/@+-]{1,200}$/.test(id)))]
  // Contesta bien pero sin modelos: OmniRoute recién instalado, sin ningún proveedor conectado en su panel.
  return models.length ? { ok: true, models } : { ok: false, reason: 'empty' }
}

/**
 * config.yaml con el proveedor `name` apuntando a `baseUrl` y la clave por variable. Si ya estaba (de antes, con otra
 * dirección), se reescribe solo su bloque; lo demás del archivo no se toca.
 */
export function upsertHermesProvider(yaml: string, name: string, baseUrl: string, model?: string): string {
  const out = upsertProviderBlock(yaml, name, baseUrl)
  // Sin sección `model:` Hermes se cree sin configurar y no llega a llamar a nadie (pasa en un espacio nuevo o
  // formateado de kywai cloud, 22 nov 2026): se añade con este proveedor. Si ya la tiene, no se toca.
  if (/^model:/m.test(out)) return out
  const base = out.replace(/\s*$/, '')
  return `${base}\nmodel:\n  provider: ${name}\n  default: ${model || 'auto/smart'}\n`
}

function upsertProviderBlock(yaml: string, name: string, baseUrl: string): string {
  const block = [`  ${name}:`, `    base_url: ${baseUrl}`, `    api_key: \${${HERMES_KEY_ENV}}`]
  const lines = yaml.replace(/\r\n/g, '\n').split('\n')
  const top = lines.findIndex((l) => /^providers:\s*(#.*)?$/.test(l))
  if (top < 0) {
    const base = yaml.replace(/\s*$/, '')
    return `${base}${base ? '\n' : ''}providers:\n${block.join('\n')}\n`
  }
  // Fin de la sección `providers:` (la siguiente clave sin sangría).
  let end = lines.length
  for (let i = top + 1; i < lines.length; i++) {
    if (lines[i].trim() && !/^\s/.test(lines[i])) {
      end = i
      break
    }
  }
  const start = lines.findIndex((l, i) => i > top && i < end && new RegExp(`^  ${name.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}:\\s*$`).test(l))
  if (start < 0) {
    lines.splice(top + 1, 0, ...block)
    return lines.join('\n')
  }
  let stop = end
  for (let i = start + 1; i < end; i++) {
    if (lines[i].trim() && !/^ {3,}/.test(lines[i])) {
      stop = i
      break
    }
  }
  lines.splice(start, stop - start, ...block)
  return lines.join('\n')
}

/**
 * Los mejores modelos de la lista para cada dificultad (Fácil, Normal, Difícil), mirando la familia del modelo y su
 * versión. Sirve para OmniRoute, OpenRouter u otra pasarela: los nombres llevan delante el proveedor («cc/», «openai/»…).
 * Si no reconoce ninguno, Normal se queda con el automático de la pasarela y Fácil/Difícil sin poner (usan el de Normal).
 */
type Rank = [RegExp, number]
const NOT_CHAT = /embed|tts|whisper|transcri|speech|audio|image|dall-?e|imagen|veo|sora|moderation|rerank|realtime|search-preview|guard/i
const STRONG: Rank[] = [[/opus/i, 100], [/gpt-?5(?![\w.-]*(mini|nano|chat))/i, 96], [/gemini[\w.-]*pro/i, 92], [/grok-?4(?![\w.-]*(mini|fast))/i, 88], [/sonnet/i, 86], [/kimi-?k2/i, 80], [/glm-?(4\.[5-9]|5)/i, 78], [/deepseek[\w.-]*(r1|reason|v[3-9])/i, 76], [/qwen[\w.-]*(max|coder|235b|480b)/i, 74], [/o[34](?![\w.-]*mini)/i, 84]]
const STANDARD: Rank[] = [[/sonnet/i, 100], [/gpt-?5(?![\w.-]*(mini|nano))/i, 94], [/gemini[\w.-]*pro/i, 90], [/grok-?4/i, 84], [/kimi-?k2/i, 82], [/glm-?(4\.[5-9]|5)/i, 80], [/deepseek/i, 78], [/qwen/i, 72], [/opus/i, 70]]
const LIGHT: Rank[] = [[/haiku/i, 100], [/flash(?![\w.-]*lite)/i, 96], [/gpt-?5[\w.-]*mini/i, 92], [/mini/i, 86], [/flash-?lite|nano/i, 80], [/grok[\w.-]*fast/i, 78], [/gpt-oss/i, 70]]

/** Versión dentro del nombre («claude-opus-4-1» → 4.1, «gpt-5.5» → 5.5); los números de fecha no cuentan. */
function modelVersion(id: string): number {
  const nums = (id.replace(/^[^/]*\//, '').match(/\d+/g) ?? []).map(Number).filter((n) => n < 100)
  return (nums[0] ?? 0) + (nums[1] ?? 0) / 100
}

function bestOf(models: string[], ranks: Rank[], skip: (id: string) => boolean = () => false): string | undefined {
  let best: { id: string; score: number } | undefined
  for (const id of models) {
    if (NOT_CHAT.test(id) || skip(id)) continue
    const hit = ranks.find(([re]) => re.test(id))
    if (!hit) continue
    const score = hit[1] * 1000 + modelVersion(id) * 10 - (/preview|exp|beta/i.test(id) ? 5 : 0)
    if (!best || score > best.score) best = { id, score }
  }
  return best?.id
}

export function pickHermesTiers(models: string[]): { light?: string; standard: string; strong?: string } {
  const standard = bestOf(models, STANDARD) ?? pickHermesModel(models)
  const strong = bestOf(models, STRONG)
  const light = bestOf(models, LIGHT, (id) => /lite|nano/i.test(id) && models.some((m) => /flash|haiku|mini/i.test(m) && !/lite|nano/i.test(m)))
  return { standard, ...(strong && strong !== standard ? { strong } : {}), ...(light && light !== standard ? { light } : {}) }
}

/**
 * config.yaml con la cadena de respaldo de Hermes (`fallback_providers:`, de fábrica en Hermes): si el proveedor
 * principal falla a mitad de una tarea (cupo, límite, sesión caducada), Hermes sigue con el siguiente sin perder la
 * conversación. Sin entradas, se quita el bloque. Lo demás del archivo no se toca.
 */
export function upsertHermesFallbacks(yaml: string, entries: Array<{ provider: string; model: string }>): string {
  const lines = yaml.replace(/\r\n/g, '\n').split('\n')
  const top = lines.findIndex((l) => /^fallback_providers:/.test(l))
  if (top >= 0) {
    let end = lines.length
    for (let i = top + 1; i < lines.length; i++) {
      if (lines[i].trim() && !/^\s|^-/.test(lines[i])) {
        end = i
        break
      }
    }
    lines.splice(top, end - top)
  }
  const safe = entries.filter((e) => /^[\w.-]{1,60}$/.test(e.provider) && /^[\w.:/@+-]{1,200}$/.test(e.model))
  const base = lines.join('\n').replace(/\s*$/, '')
  if (!safe.length) return base ? base + '\n' : ''
  const block = ['fallback_providers:', ...safe.flatMap((e) => [`  - provider: ${e.provider}`, `    model: ${e.model}`])]
  return `${base}${base ? '\n' : ''}${block.join('\n')}\n`
}

export function writeHermesFallbacks(home: string, entries: Array<{ provider: string; model: string }>): void {
  const file = join(home, 'config.yaml')
  const before = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const after = upsertHermesFallbacks(before, entries)
  if (after === before) return
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, after, 'utf8')
}

/** Escribe el proveedor en config.yaml de Hermes (lo crea si falta). */
export function writeHermesProvider(home: string, name: string, baseUrl: string, model?: string): void {
  const file = join(home, 'config.yaml')
  const before = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const after = upsertHermesProvider(before, name, baseUrl, model)
  if (after === before) return
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, after, 'utf8')
}

/**
 * Modelos conocidos del proveedor con el que trabaja cada Hermes (para «Modelos según la dificultad» y el paso «Modelo»
 * de su ventana). Se guardan también en el disco (kywai-modelos.json, en la carpeta de Hermes) para que no se pierdan
 * al reiniciar kywai o al desplegar la nube: antes solo vivían en memoria y, tras reiniciar, la ficha solo ofrecía el
 * modelo actual.
 */
const knownModels = new Map<string, { provider: string; models: string[] }>()
let knownFile: string | null = null
let knownLoaded = false

/** Dónde se guardan (la carpeta de Hermes). Sin llamarla, solo se guardan en memoria (pruebas). */
export function setHermesModelsFile(file: string | null): void {
  knownFile = file
  knownLoaded = false
}

function loadKnown(): void {
  if (knownLoaded || !knownFile) return
  knownLoaded = true
  try {
    const raw = JSON.parse(readFileSync(knownFile, 'utf8')) as Record<string, unknown>
    for (const [id, v] of Object.entries(raw ?? {})) {
      const row = v as { provider?: unknown; models?: unknown }
      if (knownModels.has(id) || typeof row?.provider !== 'string' || !Array.isArray(row.models)) continue
      const models = row.models.filter((m): m is string => typeof m === 'string' && /^[\w.:/@+-]{1,200}$/.test(m))
      if (models.length) knownModels.set(id, { provider: row.provider, models: models.slice(0, 400) })
    }
  } catch {
    // Sin archivo o ilegible: se empieza de cero.
  }
}

export function rememberHermesModels(agentId: string, provider: string, models: string[]): void {
  loadKnown()
  knownModels.set(agentId, { provider, models: [...new Set(models)].slice(0, 400) })
  if (!knownFile) return
  try {
    mkdirSync(dirname(knownFile), { recursive: true })
    writeFileSync(knownFile, JSON.stringify(Object.fromEntries(knownModels)), 'utf8')
  } catch {
    // Si no se puede escribir, al menos queda en memoria.
  }
}

export function hermesModelsFor(agentId: string, provider: string | undefined): string[] {
  loadKnown()
  const k = knownModels.get(agentId)
  return k && k.provider === provider ? k.models : []
}

/**
 * Respaldo de los modelos de cada suscripción, por si Hermes no puede decir cuáles deja tu cuenta (los actuales de
 * Claude y los de ChatGPT/Codex del catálogo de Hermes, codex_models.py). Si tu plan rechaza alguno, el planificador
 * pasa la tarea sola al siguiente nivel.
 */
export const HERMES_ACCOUNT_CATALOG: Record<'openai-codex' | 'anthropic', string[]> = {
  anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'claude-sonnet-5', 'claude-opus-5'],
  'openai-codex': ['gpt-6-luna', 'gpt-6-sol', 'gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-5.6-luna', 'gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.5', 'gpt-5.4-mini']
}

/** Sin los modelos retirados de Claude (2 y 3), que tu cuenta ya no deja usar aunque la API los liste. */
export function cleanAccountModels(models: string[]): string[] {
  return [...new Set(models)].filter((m) => !/^claude-(?:instant|2|3)(?:[-.]|$)/.test(m) && !/^claude-3-/.test(m))
}

/**
 * Los modelos que tu cuenta de Claude o de ChatGPT deja usar en Hermes, preguntados a Hermes igual que su
 * `hermes model` (provider_model_ids: con Claude lee la lista de Anthropic con tu sesión; con ChatGPT, la de tu cuenta
 * de Codex). Lista vacía si no se pudo saber.
 */
export function hermesAccountModels(python: string, provider: 'openai-codex' | 'anthropic', env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const code = ['import json', 'from hermes_cli.models import provider_model_ids', `print(json.dumps({"models": list(provider_model_ids(${JSON.stringify(provider)}))}))`].join('\n')
  return new Promise((resolve) => {
    execFile(python, ['-c', code], { env, timeout: 40_000, maxBuffer: 1 << 20 }, (err, stdout) => {
      if (err) return resolve([])
      try {
        const line = stdout.trim().split('\n').pop() ?? ''
        const parsed = JSON.parse(line) as { models?: unknown }
        const list = Array.isArray(parsed.models) ? parsed.models.filter((m): m is string => typeof m === 'string' && /^[\w.:/@+-]{1,200}$/.test(m)) : []
        resolve(cleanAccountModels(list))
      } catch {
        resolve([])
      }
    })
  })
}

// ---- Nous Portal (la cuenta de Nous Research) ----

/** Enlace y código que imprime `hermes auth add nous --type oauth --no-browser` (comprobado con Hermes real). */
/**
 * Con qué modelos se prueba Hermes con tu suscripción, en orden (los de su catálogo: codex_models.py y el de
 * Anthropic). Se queda con el primero que deje tu plan.
 */
export const HERMES_SUBSCRIPTION_MODELS: Record<'openai-codex' | 'anthropic', string[]> = {
  'openai-codex': ['gpt-6-sol', 'gpt-5.6-sol', 'gpt-5.5', 'gpt-5.4'],
  anthropic: ['claude-sonnet-5', 'claude-opus-5-5', 'claude-sonnet-4-6']
}

export const NOUS_LOGIN_URL = /https:\/\/portal\.nousresearch\.com\/[^\s"'<>]*user_code=[A-Z0-9-]+/
export const NOUS_LOGIN_CODE = /user_code=([A-Z0-9]{4}-[A-Z0-9]{4})/

/** Con qué modelo empieza Hermes con tu cuenta de Nous, si tu plan lo incluye; si no, el primero que te deje usar. */
const NOUS_PREFERRED = ['anthropic/claude-sonnet-5.5', 'anthropic/claude-sonnet-5', 'openai/gpt-5.5', 'google/gemini-3.5-flash', 'deepseek/deepseek-v4-flash']

export function pickNousModels(models: string[], max = 3): string[] {
  const first = NOUS_PREFERRED.filter((m) => models.includes(m))
  return [...new Set([...first, ...models])].slice(0, max)
}

/** El Python con el que corre Hermes (el de su entorno), leído de la primera línea de su programa. */
export function hermesPython(candidates: string[]): string | null {
  for (const file of candidates) {
    // En Windows se le da directamente el python.exe de su entorno (hermes.exe no tiene primera línea «#!»).
    if (/[\\/]python[\d.]*\.exe$/i.test(file)) {
      if (existsSync(file)) return file
      continue
    }
    try {
      const real = realpathSync(file)
      const first = readFileSync(real, 'utf8').slice(0, 300).split('\n')[0]
      const m = /^#!\s*(\S*python[\d.]*)\s*$/.exec(first)
      if (m && existsSync(m[1])) return m[1]
    } catch {
      // Ese no está.
    }
  }
  return null
}

/**
 * Los modelos de Nous que tu cuenta puede usar, preguntados a Hermes igual que en su `hermes model` (el plan gratis
 * solo deja los gratuitos). Lista vacía si no se pudo saber.
 */
export function nousModels(python: string, env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const code = [
    'import json',
    'from hermes_cli.models import get_curated_nous_model_ids, get_pricing_for_provider, check_nous_free_tier, partition_nous_models_by_tier',
    'ids = get_curated_nous_model_ids()',
    'try:\n    free = bool(check_nous_free_tier(force_fresh=True))\nexcept Exception:\n    free = False',
    'try:\n    pricing = get_pricing_for_provider("nous")\nexcept Exception:\n    pricing = {}',
    'sel, _ = partition_nous_models_by_tier(ids, pricing, free)',
    'print(json.dumps({"free": free, "models": sel}))'
  ].join('\n')
  return new Promise((resolve) => {
    execFile(python, ['-c', code], { env, timeout: 40_000, maxBuffer: 1 << 20 }, (err, stdout) => {
      if (err) return resolve([])
      try {
        const line = stdout.trim().split('\n').pop() ?? ''
        const parsed = JSON.parse(line) as { models?: unknown }
        resolve(Array.isArray(parsed.models) ? parsed.models.filter((m): m is string => typeof m === 'string' && /^[\w.:/@+-]{1,200}$/.test(m)) : [])
      } catch {
        resolve([])
      }
    })
  })
}
