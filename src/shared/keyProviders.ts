// Los proveedores de modelos que se añaden con una clave desde la ventana «Modelos» → «Claves»: dónde se consigue la
// clave, contra qué dirección se comprueba y qué agente trabaja con ella. La clave nunca se pone en el Claude o el Codex
// de tu suscripción (pasarían a cobrarse por uso): cada una lleva su propio agente.
import type { AgentConfig } from './types'
import { normalizeEndpoint } from './agentEndpoint'

export type KeyProviderId = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'groq' | 'deepseek' | 'mistral' | 'together' | 'xai' | 'custom'

export interface KeyProvider {
  id: KeyProviderId
  name: string
  /** Icono de assets/agentes; sin él se enseña su inicial. */
  logo?: string
  /** Dirección de su API, sin barra al final. '' = la escribe la persona («Otro servidor»). */
  base: string
  /** Página donde se consigue la clave. */
  keyUrl?: string
  /**
   * endpoint: compatible con OpenAI, trabaja con Qwen Code apuntando a esa dirección; preset: un agente del catálogo que
   * lee esa clave; gemini: Gemini CLI.
   */
  via: 'endpoint' | 'preset' | 'gemini'
  preset: string
}

export const KEY_PROVIDERS: readonly KeyProvider[] = [
  { id: 'openai', name: 'OpenAI', logo: 'codex', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'anthropic', name: 'Anthropic', logo: 'claude', base: 'https://api.anthropic.com/v1', keyUrl: 'https://console.anthropic.com/settings/keys', via: 'preset', preset: 'continue' },
  { id: 'gemini', name: 'Google Gemini', logo: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta', keyUrl: 'https://aistudio.google.com/apikey', via: 'gemini', preset: 'gemini' },
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'groq', name: 'Groq', base: 'https://api.groq.com/openai/v1', keyUrl: 'https://console.groq.com/keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'deepseek', name: 'DeepSeek', logo: 'deepseek', base: 'https://api.deepseek.com/v1', keyUrl: 'https://platform.deepseek.com/api_keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'mistral', name: 'Mistral', logo: 'mistral-vibe', base: 'https://api.mistral.ai/v1', keyUrl: 'https://console.mistral.ai/api-keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'together', name: 'Together', base: 'https://api.together.xyz/v1', keyUrl: 'https://api.together.ai/settings/api-keys', via: 'endpoint', preset: 'qwen-code' },
  { id: 'xai', name: 'xAI', logo: 'grok', base: 'https://api.x.ai/v1', keyUrl: 'https://console.x.ai/', via: 'endpoint', preset: 'qwen-code' },
  { id: 'custom', name: 'Otro servidor', base: '', via: 'endpoint', preset: 'qwen-code' }
]

export function keyProvider(id: unknown): KeyProvider | undefined {
  return KEY_PROVIDERS.find((p) => p.id === id)
}

const presetOf = (a: AgentConfig): string => a.cli?.presetId ?? (a.provider === 'cli' ? a.id : a.provider)

/** El agente del equipo que ya trabaja con ese proveedor (se le cambia la clave en vez de añadir otro igual). */
export function agentForProvider(p: KeyProvider, agents: readonly AgentConfig[], base = p.base): AgentConfig | undefined {
  const mine = agents.filter((a) => !a.isSubagent && !a.accountId)
  if (p.via !== 'endpoint') return mine.find((a) => presetOf(a) === p.preset)
  const url = normalizeEndpoint(base)
  return url ? mine.find((a) => a.cli?.endpoint === url) : undefined
}

/** El proveedor de un agente que ya va por clave, para enseñar su nombre en «Tus claves». */
export function providerOfAgent(a: AgentConfig): KeyProvider | undefined {
  if (a.cli?.endpoint) return KEY_PROVIDERS.find((p) => p.via === 'endpoint' && p.base && p.base === a.cli?.endpoint)
  return KEY_PROVIDERS.find((p) => p.via !== 'endpoint' && p.preset === presetOf(a))
}

/** Modelos que no conversan (voz, imagen, buscar parecidos, moderar): no sirven para un agente. */
const NOT_CHAT = /embed|whisper|tts|transcri|audio|realtime|image|dall-e|sora|imagen|veo|moderation|guard|rerank|ocr|aqa|davinci|babbage/i

/** Los que sirven para trabajar; si el filtro lo quitara todo, la lista entera (mejor de más que nada). */
export function chatModels(models: readonly string[]): string[] {
  const chat = models.filter((m) => !NOT_CHAT.test(m))
  return chat.length ? chat : [...models]
}
