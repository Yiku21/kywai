// Memoria propia de cada agente (idea de SuperBot, MIT, escrita desde cero; el equipo, 18 dic 2026). La memoria del
// proyecto (memory.ts) es de todo el equipo y de una carpeta; esta es de un agente y le sigue en todos los proyectos:
// cómo le gusta al usuario que trabaje, lo que aprendió de sus propios errores, sus atajos. Le llega en cada encargo y
// la cuida él con «recordar_para_mi» y «olvidar_de_mi_memoria». Si le preguntas «¿qué recuerdas de mí?», contesta
// con ella.
//
// Es un archivo de texto normal por agente (<carpeta de trabajo>/agentes/<id>/MEMORIA.md) que se puede abrir, leer y
// corregir a mano. Lo secreto se tapa al guardarlo (memoryGuard.ts) y no se guardan teléfonos, correos ni direcciones.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pickRelevant } from '@shared/rankHistory'
import { guardMemoryText } from './memoryGuard'

/** Con 60, lo aprendido hace meses se borraba al apuntar algo nuevo. Al encargo solo va lo que cabe (PROMPT_CHARS). */
export const MAX_AGENT_MEMORY = 300
export const MAX_AGENT_MEMORY_TEXT = 300
/** Lo que entra en cada encargo como mucho: lo más reciente y lo que tiene que ver con la tarea. */
const PROMPT_CHARS = 3000
/** De eso, lo que se guarda para lo más reciente (los gustos del usuario no suelen nombrar la tarea). */
const RECENT_CHARS = 1500

/** Ruta del archivo. El id va limpio para que nunca salga de la carpeta. */
export function agentMemoryPath(root: string, agentId: string): string {
  const safe = agentId.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 64) || 'agente'
  return join(root, 'agentes', safe, 'MEMORIA.md')
}

export interface AgentMemoryEntry {
  /** a1, a2… (para olvidar una). */
  id: string
  /** AAAA-MM-DD. */
  date: string
  text: string
}

const LINE = /^- \[(a\d{1,4})\] (\d{4}-\d{2}-\d{2}) · (.+)$/

/** Las entradas del archivo (las líneas que no tienen la forma se ignoran: las pudo escribir el usuario a mano). */
export function parseAgentMemory(text: string): AgentMemoryEntry[] {
  const out: AgentMemoryEntry[] = []
  for (const raw of text.split('\n')) {
    const m = LINE.exec(raw.trim())
    if (m) out.push({ id: m[1], date: m[2], text: m[3].trim() })
  }
  return out
}

export function formatAgentMemory(agentName: string, entries: AgentMemoryEntry[]): string {
  return [
    `# Memoria de ${agentName}`,
    '',
    'Lo que este agente ha aprendido trabajando contigo. Puedes corregir o borrar líneas a mano.',
    '',
    ...entries.map((e) => `- [${e.id}] ${e.date} · ${e.text}`),
    ''
  ].join('\n')
}

export function readAgentMemory(root: string, agentId: string): AgentMemoryEntry[] {
  const p = agentMemoryPath(root, agentId)
  if (!existsSync(p)) return []
  try {
    return parseAgentMemory(readFileSync(p, 'utf8'))
  } catch {
    return []
  }
}

function nextId(entries: AgentMemoryEntry[]): string {
  const n = entries.reduce((max, e) => Math.max(max, Number(e.id.slice(1)) || 0), 0)
  return `a${n + 1}`
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * Apunta algo en la memoria del agente. Devuelve el texto para el agente. Si ya está (igual), no lo repite; si pasa
 * del máximo, se va lo más antiguo.
 */
export function addAgentMemory(root: string, agent: { id: string; name: string }, raw: string, now = Date.now()): string {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_AGENT_MEMORY_TEXT)
  if (text.length < 5) throw new Error('Falta qué recordar: una frase concreta.')
  const guard = guardMemoryText(text, { byUser: false })
  if (!guard.text) {
    return guard.refused === 'contact'
      ? 'No se guarda: lleva teléfonos, correos o direcciones. Si de verdad hace falta, pregunta antes al usuario.'
      : 'No se guarda: solo era una clave o un dato secreto.'
  }
  const entries = readAgentMemory(root, agent.id)
  if (entries.some((e) => fold(e.text) === fold(guard.text!))) return 'Ya lo tenías en tu memoria.'
  const entry: AgentMemoryEntry = { id: nextId(entries), date: new Date(now).toISOString().slice(0, 10), text: guard.text }
  const kept = [...entries, entry].slice(-MAX_AGENT_MEMORY)
  const p = agentMemoryPath(root, agent.id)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, formatAgentMemory(agent.name, kept), 'utf8')
  return `Guardado en tu memoria como ${entry.id}${guard.masked.length ? ' (con lo secreto tapado)' : ''}.`
}

/** Olvida una entrada por su id (a3). */
export function forgetAgentMemory(root: string, agent: { id: string; name: string }, id: string): string {
  const entries = readAgentMemory(root, agent.id)
  const want = id.trim().toLowerCase()
  const kept = entries.filter((e) => e.id !== want)
  if (kept.length === entries.length) return `No tienes ninguna entrada ${want || '(sin id)'} en tu memoria.`
  writeFileSync(agentMemoryPath(root, agent.id), formatAgentMemory(agent.name, kept), 'utf8')
  return `Olvidada ${want}.`
}

/** Lo que devuelve «mi_memoria». */
export function agentMemoryText(entries: AgentMemoryEntry[]): string {
  if (!entries.length) return 'Tu memoria propia está vacía. Apunta con «recordar_para_mi» lo que te sirva para la próxima vez (cómo le gusta al usuario que trabajes, lo que aprendiste de un error).'
  return ['Tu memoria propia (te sigue en todos los proyectos):', ...entries.map((e) => `- [${e.id}] ${e.date} · ${e.text}`)].join('\n')
}

/**
 * Lo que va en el encargo, en su orden de siempre: todo si cabe; si no, lo más reciente y lo que más tiene que ver con
 * la tarea, aunque sea de hace meses.
 */
function pickMemory(entries: AgentMemoryEntry[], about: string): AgentMemoryEntry[] {
  const newest = [...entries].reverse()
  const picked = new Set(pickRelevant(newest.map((e) => `- [${e.id}] ${e.text}`), about, PROMPT_CHARS, RECENT_CHARS).map((i) => newest[i]))
  return entries.filter((e) => picked.has(e))
}

/** La sección del encargo, o nada si está vacía. `about`: de qué va la tarea. */
export function agentMemorySections(entries: AgentMemoryEntry[], agentName: string, about = ''): string[] {
  if (!entries.length) return []
  const picked = pickMemory(entries, about)
  const left = entries.length - picked.length
  return [
    '',
    `## Tu memoria propia (${agentName}: lo que has aprendido trabajando con este usuario, en cualquier proyecto)`,
    'Tenla en cuenta. Si el usuario pregunta qué recuerdas de él, contesta con esto. Lo que ya no valga, quítalo con «olvidar_de_mi_memoria».',
    ...picked.map((e) => `- [${e.id}] ${e.text}`),
    ...(left ? [`(No caben ${left} más, de las que menos tienen que ver con esto; con «mi_memoria» las ves todas.)`] : [])
  ]
}
