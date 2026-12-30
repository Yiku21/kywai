// AG-UI (protocolo abierto para conectar una interfaz con agentes, github.com/ag-ui-protocol/ag-ui, MIT; aquí escrito
// desde cero, sin su SDK): otra app (CopilotKit, un panel propio, un bot…) manda un mensaje a kywai con
// POST /api/mobile/v1/agui y recibe la respuesta del equipo como eventos AG-UI por SSE (text/event-stream).
// Entra con el mismo token de un dispositivo emparejado que Órbita (Authorization: Bearer). La parte HTTP está en
// mobileApi.ts; aquí, leer la petición y traducir los eventos de kywai a los de AG-UI.
import type { ChatMessage, CoworkEvent, Task } from '@shared/types'

/** Los eventos de AG-UI que manda kywai (los nombres y campos son los del protocolo). */
export type AguiEvent =
  | { type: 'RUN_STARTED'; threadId: string; runId: string }
  | { type: 'RUN_FINISHED'; threadId: string; runId: string; result?: unknown }
  | { type: 'RUN_ERROR'; message: string; code?: string }
  | { type: 'STEP_STARTED'; stepName: string }
  | { type: 'STEP_FINISHED'; stepName: string }
  | { type: 'TEXT_MESSAGE_START'; messageId: string; role: 'assistant' }
  | { type: 'TEXT_MESSAGE_CONTENT'; messageId: string; delta: string }
  | { type: 'TEXT_MESSAGE_END'; messageId: string }
  | { type: 'CUSTOM'; name: string; value: unknown }

export interface AguiInput {
  threadId?: string
  runId: string
  /** El último mensaje del usuario (lo demás del historial ya lo tiene kywai en la conversación). */
  text: string
}

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/

/** Lee el RunAgentInput de AG-UI. Lanza un Error con el motivo si no vale. */
export function parseAguiInput(input: unknown): AguiInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('El cuerpo debe ser un RunAgentInput de AG-UI')
  const o = input as Record<string, unknown>
  const runId = typeof o.runId === 'string' ? o.runId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128) : ''
  if (!RUN_ID.test(runId)) throw new Error('runId no válido')
  const threadId = typeof o.threadId === 'string' && o.threadId.trim() ? o.threadId.trim().slice(0, 200) : undefined
  const messages = Array.isArray(o.messages) ? o.messages : []
  const last = [...messages].reverse().find((m) => m && typeof m === 'object' && (m as { role?: unknown }).role === 'user') as { content?: unknown } | undefined
  const text = contentText(last?.content).trim()
  if (!text) throw new Error('Falta un mensaje con role «user» y texto')
  if (text.length > 50_000) throw new Error('El mensaje es demasiado largo (50.000 caracteres como mucho)')
  return { threadId, runId, text }
}

function contentText(c: unknown): string {
  if (typeof c === 'string') return c
  if (!Array.isArray(c)) return ''
  return c
    .map((p) => (p && typeof p === 'object' && (p as { type?: unknown }).type === 'text' && typeof (p as { text?: unknown }).text === 'string' ? (p as { text: string }).text : ''))
    .filter(Boolean)
    .join('\n')
}

/** Una línea SSE con un evento. */
export function sseLine(e: AguiEvent): string {
  return `data: ${JSON.stringify(e)}\n\n`
}

/**
 * Traduce los eventos de kywai de una petición (requestId = runId de kywai) a eventos AG-UI. Los mensajes de los
 * agentes llegan enteros cada vez (message.upsert): aquí se manda solo lo nuevo. Las tareas son pasos (STEP_*).
 * Si kywai espera algo de ti (un plan que aprobar o preguntas), sale un CUSTOM y la ejecución AG-UI termina.
 */
export class AguiTranslator {
  private readonly sent = new Map<string, string>()
  private readonly open = new Set<string>()
  private readonly steps = new Map<string, Task['status']>()
  done = false

  constructor(private readonly threadId: string, private readonly aguiRunId: string, private readonly projectId: string, private readonly requestId: string) {}

  start(): AguiEvent[] {
    return [{ type: 'RUN_STARTED', threadId: this.threadId, runId: this.aguiRunId }]
  }

  feed(e: CoworkEvent): AguiEvent[] {
    if (this.done) return []
    if (e.kind === 'message.upsert' && e.message.projectId === this.projectId && e.message.runId === this.requestId) return this.message(e.message)
    if (e.kind === 'task.upsert' && e.task.runId === this.requestId) return this.task(e.task)
    if (e.kind === 'run.finished' && e.runId === this.requestId) {
      return this.finish(e.ok ? { type: 'RUN_FINISHED', threadId: this.threadId, runId: this.aguiRunId } : { type: 'RUN_ERROR', message: 'La petición no terminó bien en kywai', code: 'KYWAI_RUN_FAILED' })
    }
    return []
  }

  private message(m: ChatMessage): AguiEvent[] {
    // Lo que cuentan los agentes mientras hacen una tarea va en los pasos, no como respuesta.
    if (m.author.type !== 'agent' || m.work) return []
    const out: AguiEvent[] = []
    const before = this.sent.get(m.id)
    if (before === undefined) {
      out.push({ type: 'TEXT_MESSAGE_START', messageId: m.id, role: 'assistant' })
      this.open.add(m.id)
    }
    const prev = before ?? ''
    // Si el texto se reescribe (no solo crece), se manda lo que falta desde donde coincide; no se puede borrar en AG-UI.
    let i = 0
    while (i < prev.length && i < m.text.length && prev[i] === m.text[i]) i++
    const delta = m.text.slice(i)
    if (delta && m.text.length > prev.length) out.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: m.id, delta: i < prev.length ? `\n${delta}` : delta })
    this.sent.set(m.id, m.text)
    if (!m.streaming && this.open.has(m.id)) {
      out.push({ type: 'TEXT_MESSAGE_END', messageId: m.id })
      this.open.delete(m.id)
    }
    if (m.proposal) {
      out.push({ type: 'CUSTOM', name: 'kywai.plan', value: { messageId: m.id, conversationId: this.projectId, text: m.text } })
      out.push(...this.finish({ type: 'RUN_FINISHED', threadId: this.threadId, runId: this.aguiRunId, result: { waitingFor: 'plan', messageId: m.id } }))
    } else if (m.questions && !m.questions.answered) {
      out.push({ type: 'CUSTOM', name: 'kywai.questions', value: { messageId: m.id, conversationId: this.projectId, questions: m.questions.items } })
      out.push(...this.finish({ type: 'RUN_FINISHED', threadId: this.threadId, runId: this.aguiRunId, result: { waitingFor: 'questions', messageId: m.id } }))
    }
    return out
  }

  private task(t: Task): AguiEvent[] {
    const was = this.steps.get(t.id)
    this.steps.set(t.id, t.status)
    if (was === t.status) return []
    const out: AguiEvent[] = []
    if (t.status === 'running' && was !== 'running') out.push({ type: 'STEP_STARTED', stepName: t.title })
    if ((t.status === 'done' || t.status === 'failed' || t.status === 'cancelled') && was === 'running') out.push({ type: 'STEP_FINISHED', stepName: t.title })
    return out
  }

  private finish(last: AguiEvent): AguiEvent[] {
    if (this.done) return []
    const out: AguiEvent[] = [...this.open].map((messageId) => ({ type: 'TEXT_MESSAGE_END' as const, messageId }))
    this.open.clear()
    for (const [id, st] of this.steps) if (st === 'running') this.steps.set(id, 'cancelled')
    out.push(last)
    this.done = true
    return out
  }
}
