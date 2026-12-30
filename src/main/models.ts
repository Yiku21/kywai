import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AgentConfig, ModelOption } from '@shared/types'
import { CLAUDE_FAMILY_NOTES, claudeOptions, prettyClaude } from './claudeModels'
import { HERMES_ACCOUNT_CATALOG, hermesModelsFor } from './hermesEndpoint'

/** Notas de los modelos de Codex conocidos (las del CLI son genéricas). */
const CODEX_NOTES: Record<string, string> = {
  'gpt-6-luna': 'Muy barato (1/20 de Sol); flojo en terminal',
  'gpt-6.2-sol': 'Nuevo: casi como Astra en código por 1/5; sin medir aún',
  'gpt-6.2-astra': 'Nuevo: apenas mejora a 6.2 Sol y cuesta 4-5 veces más',
  'gpt-6.1-sol': 'El mejor en calidad por minuto',
  'gpt-6-sol': 'Superado por GPT-6.1 Sol',
  'gpt-6-astra': '5 veces la cuota de Sol sin mejorarlo'
}

/** Respaldo si no se puede leer la lista de Codex. */
const CODEX_FALLBACK: ModelOption[] = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
  { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra' },
  { id: 'gpt-6-sol', label: 'GPT-6 Sol' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra' },
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }
].map((o) => ({ ...o, note: CODEX_NOTES[o.id] }))

const GEMINI: ModelOption[] = [
  { id: 'gemini-3.8-flash', label: '3.8 Flash', note: 'El mejor Gemini para código; tiene nivel gratuito' },
  { id: 'gemini-4-hydrogen', label: '4 Hydrogen', note: 'Nuevo: código diario y agentes, 2,5 veces más rápido que 3.8 Flash' },
  { id: 'gemini-4-neon', label: '4 Neon', note: 'Nuevo: el mejor Gemini en agentes; solo con clave de pago' },
  { id: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite', note: 'Muy rápido y barato' },
  { id: 'gemini-3.1-flash-lite', label: '3.1 Flash-Lite', note: 'Rápido; flojo programando' },
  { id: 'gemini-3.1-pro-preview', label: '3.1 Pro', note: 'Solo con clave de pago; lee documentos enormes' },
  { id: '', label: 'Auto', note: 'Con clave gratuita puede intentar Pro (de pago)' }
]

/** Modelos de Muse Code (Meta). Con la suscripción, cada uno gasta la misma cuota de 5 h. */
const MUSE: ModelOption[] = [
  { id: '', label: 'El de Muse Code', note: 'El que tenga configurado (respeta el modo Contributor)' },
  { id: 'muse-spark-1.3', label: 'Spark 1.3', note: 'El más nuevo: mejor en trabajo largo y gasta menos tokens' },
  { id: 'muse-spark-1.2', label: 'Spark 1.2', note: 'Pensado para código; superado por 1.3' },
  { id: 'muse-spark-1.1', label: 'Spark 1.1', note: 'El más antiguo' }
]

function prettyCodex(slug: string): string {
  return slug.replace(/^gpt-/i, 'GPT-').replace(/-([a-z])/g, (_, c: string) => ` ${c.toUpperCase()}`)
}

/** Modelos que el Codex CLI conoce para esta cuenta (~/.codex/models_cache.json). */
function codexOptions(): ModelOption[] {
  try {
    const file = join(homedir(), '.codex', 'models_cache.json')
    if (!existsSync(file)) return CODEX_FALLBACK
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { models?: unknown[]; data?: unknown[] }
    const list = (raw.models ?? raw.data ?? []) as Record<string, unknown>[]
    const out: ModelOption[] = list
      .filter((m) => typeof m.slug === 'string' && m.visibility !== 'hide')
      .map((m) => ({
        id: m.slug as string,
        label: typeof m.display_name === 'string' ? (m.display_name as string).replace(/-/g, ' ') : prettyCodex(m.slug as string),
        note: CODEX_NOTES[m.slug as string] ?? (typeof m.description === 'string' ? (m.description as string).slice(0, 60) : undefined)
      }))
    // Se añaden los conocidos que falten (la caché depende de la versión del CLI).
    for (const f of CODEX_FALLBACK) if (!out.some((o) => o.id === f.id)) out.push(f)
    return out.length ? out : CODEX_FALLBACK
  } catch {
    return CODEX_FALLBACK
  }
}

/** Un modelo de Hermes con nombre bonito y su nota si es de Claude o de ChatGPT/Codex. */
export function hermesModelOption(id: string): ModelOption {
  const claude = prettyClaude(id)
  if (claude) return { id, label: claude, note: CLAUDE_FAMILY_NOTES[claude.split(' ')[0].toLowerCase()] }
  if (/^gpt-/i.test(id)) return { id, label: prettyCodex(id), note: CODEX_NOTES[id] }
  return { id, label: id }
}

/**
 * El proveedor de Hermes; si no quedó apuntado (pasa en espacios conectados con versiones anteriores, que solo guardaban
 * el modelo), se deduce del modelo: «claude-…» es tu cuenta de Claude y «gpt-…», la de ChatGPT.
 */
export function hermesSubscriptionProvider(agent: Pick<AgentConfig, 'model' | 'modelProvider'>): string | undefined {
  const p = agent.modelProvider
  // OmniRoute, una dirección propia, OpenRouter o Nous: su proveedor manda (sus modelos llevan otro formato).
  if (p && !HERMES_ACCOUNT_ALIASES[p]) return p
  if (/^claude-/i.test(agent.model ?? '')) return 'anthropic'
  if (/^gpt-/i.test(agent.model ?? '')) return 'openai-codex'
  return p ? HERMES_ACCOUNT_ALIASES[p] : undefined
}

/** Nombres con los que Hermes llama a las suscripciones de Claude y de ChatGPT (sus alias de proveedor). */
const HERMES_ACCOUNT_ALIASES: Record<string, 'anthropic' | 'openai-codex'> = {
  anthropic: 'anthropic',
  claude: 'anthropic',
  'claude-code': 'anthropic',
  'openai-codex': 'openai-codex',
  codex: 'openai-codex',
  chatgpt: 'openai-codex',
  'chatgpt-codex': 'openai-codex'
}

export function modelOptions(agent: AgentConfig): ModelOption[] {
  switch (agent.provider) {
    case 'claude':
      // Sin preguntar al programa; la ventana pide la lista de verdad con claudeModelOptions (claudeModels.ts).
      return claudeOptions(null)
    case 'codex':
      return codexOptions()
    case 'gemini':
      return GEMINI
    case 'muse':
      return MUSE
    case 'hermes': {
      // Los modelos que dejó tu cuenta o tu OmniRoute al conectarlo (guardados en el disco). Con tu suscripción de Claude
      // o de ChatGPT, si aún no se saben, los de su catálogo. El actual, siempre.
      const provider = hermesSubscriptionProvider(agent)
      let known = hermesModelsFor(agent.id, provider)
      // Con tu suscripción, siempre con su catálogo detrás: si Hermes solo supo decir el modelo actual (o nada), Fácil y
      // Difícil siguen teniendo dónde elegir. Si tu plan rechaza uno, la tarea pasa sola al siguiente nivel.
      if (provider === 'anthropic' || provider === 'openai-codex') known = [...new Set([...known, ...HERMES_ACCOUNT_CATALOG[provider]])]
      const ids = agent.model && !known.includes(agent.model) ? [agent.model, ...known] : known
      return ids.map((id) => {
        const o = hermesModelOption(id)
        return id === agent.model && agent.modelLabel && agent.modelLabel !== id ? { ...o, label: agent.modelLabel } : o
      })
    }
    default:
      return agent.model ? [{ id: agent.model, label: agent.modelLabel || agent.model }] : []
  }
}
