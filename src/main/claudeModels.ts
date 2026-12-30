// Los modelos que ofrece Claude Code, preguntados al propio programa: al arrancar en modo «stream-json» contesta con su
// lista (la misma de «/model») sin gastar uso. Así un modelo nuevo (Opus 5.6…) sale solo en kywai, sin escribirlo a mano.
import type { AgentConfig, ModelOption } from '@shared/types'
import { withAccount } from './agents/accounts'
import { obj } from './agents/spawn'
import { probeClaudeInit } from './quotaProbe'

/** Lo que manda `claude` de cada modelo: su nombre para «--model», cuál es de verdad y cómo se llama. */
export interface ClaudeModel {
  value: string
  resolved: string
  name: string
}

export interface ClaudeModelList {
  models: ClaudeModel[]
  version: string | null
}

/** Las familias de Claude Code: su nombre corto lleva siempre al modelo más nuevo de cada una. */
const FAMILIES: ModelOption[] = [
  { id: 'haiku', label: 'Haiku', note: 'Muy rápido y barato; flojo programando' },
  { id: 'sonnet', label: 'Sonnet', note: 'Rápido; casi como Opus por la mitad de cuota' },
  { id: 'opus', label: 'Opus', note: 'El mejor en diseño y en lo difícil; gasta más' },
  { id: 'fable', label: 'Fable', note: 'En Pro se cobra aparte; en Max gasta su propia cuota' }
]

/** Qué nota lleva cada familia (también la usan los modelos de Claude en Hermes). */
export const CLAUDE_FAMILY_NOTES: Record<string, string | undefined> = Object.fromEntries(FAMILIES.map((o) => [o.id, o.note]))

/** Respaldo si el programa no contesta (no está instalado, es antiguo…). */
const KNOWN = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5']

/** Modelos que un Claude Code anterior a esta versión acepta por su nombre completo aunque no los ponga en su lista. */
const NEWER: { id: string; since: [number, number, number] }[] = [
  { id: 'claude-opus-5-6', since: [2, 1, 354] },
  { id: 'claude-sonnet-5-6', since: [2, 1, 354] }
]

const ID_RE = /^[\w.:\-/@[\]]{1,120}$/

/** «claude-sonnet-5-5» → «Sonnet 5.5»; «claude-haiku-4-5-20251001» → «Haiku 4.5». */
export function prettyClaude(id: string): string | null {
  const m = /^claude-([a-z]+)-(\d+)(?:[-.](\d{1,2}))?(?:-\d{8})?$/.exec(id)
  if (!m) return null
  return `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? '.' + m[3] : ''}`
}

/** La respuesta de `claude` a «initialize» → su lista de modelos. null si no la trae (versiones muy antiguas). */
export function parseClaudeModels(response: unknown): ClaudeModelList | null {
  const r = obj(response)
  if (!Array.isArray(r?.models)) return null
  const models: ClaudeModel[] = []
  for (const raw of r.models) {
    const m = obj(raw)
    const value = m?.value
    // «default» es «el que diga tu plan»: en kywai cada nivel lleva uno concreto.
    if (typeof value !== 'string' || value === 'default' || !ID_RE.test(value)) continue
    models.push({
      value,
      resolved: typeof m?.resolvedModel === 'string' ? m.resolvedModel : value,
      name: typeof m?.displayName === 'string' ? m.displayName.trim().slice(0, 32) : ''
    })
  }
  return models.length ? { models, version: typeof r.claude_code_version === 'string' ? r.claude_code_version : null } : null
}

function olderThan(version: string | null, since: [number, number, number]): boolean {
  const v = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number)
  if (!v) return true
  for (let i = 0; i < 3; i++) if (v[i] !== since[i]) return v[i] < since[i]
  return false
}

function pinned(id: string, name = ''): ModelOption {
  const label = prettyClaude(id) ?? (name || id)
  const note = CLAUDE_FAMILY_NOTES[label.split(' ')[0].toLowerCase()]
  return note ? { id, label, note } : { id, label }
}

/** Lo que se enseña: primero «el más nuevo» de cada familia y después cada versión, para quien quiera fijar una. */
export function claudeOptions(list: ClaudeModelList | null): ModelOption[] {
  if (!list) return [...FAMILIES, ...KNOWN.map((id) => pinned(id))]
  const newest = FAMILIES.flatMap((f): ModelOption[] => {
    const m = list.models.find((x) => x.value === f.id)
    // Sin él en la lista se deja igual: el nombre corto vale siempre y, si tu plan no lo tiene, la tarea pasa al siguiente.
    if (!m) return [f]
    const now = prettyClaude(m.resolved)
    return [now ? { ...f, now } : f]
  })
  const out = new Map<string, ModelOption>()
  const add = (o: ModelOption): void => {
    if (!out.has(o.id)) out.set(o.id, o)
  }
  for (const n of NEWER) if (olderThan(list.version, n.since)) add(pinned(n.id))
  for (const m of list.models) if (FAMILIES.some((f) => f.id === m.value) && prettyClaude(m.resolved)) add(pinned(m.resolved))
  for (const m of list.models) if (!FAMILIES.some((f) => f.id === m.value)) add(pinned(m.value, m.name))
  return [...newest, ...out.values()]
}

const FRESH_MS = 60 * 60_000
/** Si no contestó, se vuelve a intentar pronto: puede estar instalándose. */
const RETRY_MS = 60_000
/** Lo que espera la ventana; si tarda más, sale el respaldo y la lista buena queda para la próxima vez. */
const WAIT_MS = 8_000

interface Entry {
  list: ClaudeModelList | null
  at: number
  pending: Promise<ClaudeModelList | null> | null
}
const cache = new Map<string, Entry>()

/** Los modelos de Claude para un agente (cada cuenta, los suyos). Nunca falla. */
export async function claudeModelOptions(agent: Pick<AgentConfig, 'provider' | 'accountId'>, probe: typeof probeClaudeInit = probeClaudeInit, now = Date.now(), waitMs = WAIT_MS): Promise<ModelOption[]> {
  const key = agent.accountId ?? ''
  const entry: Entry = cache.get(key) ?? { list: null, at: 0, pending: null }
  cache.set(key, entry)
  if (!entry.pending && now - entry.at >= (entry.list ? FRESH_MS : RETRY_MS)) {
    entry.pending = Promise.resolve()
      .then(() => probe(withAccount(agent, {})))
      .then(parseClaudeModels)
      .catch(() => null)
      .then((list) => {
        entry.list = list ?? entry.list
        entry.at = now
        entry.pending = null
        return entry.list
      })
  }
  if (!entry.pending) return claudeOptions(entry.list)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<ClaudeModelList | null>((resolve) => {
    timer = setTimeout(() => resolve(entry.list), waitMs)
  })
  const list = await Promise.race([entry.pending, late])
  clearTimeout(timer)
  return claudeOptions(list)
}

/** Solo para pruebas. */
export function resetClaudeModels(): void {
  cache.clear()
}
