/**
 * Citar el session id de una conversación en el chat («revisa la conversación 8821be9c-…»): cada agente solo ve la
 * carpeta de su proyecto, así que antes un id de otro proyecto del mismo equipo no se encontraba por ningún lado.
 * Ahora, si el mensaje lleva un session id (src/shared/chatSession.ts) que es de una conversación de este mismo equipo,
 * de cualquier proyecto, se le da al agente una copia de esa conversación como archivo adjunto (chatTranscript.ts:
 * recortada y sin claves). No sale del equipo: es la propia gente del usuario leyendo lo que ya es suyo.
 * Un id que no es de este equipo (de otro ordenador, de otro espacio o de un programa como Claude Code) no se
 * resuelve; el coordinador lo dice en vez de buscarlo a ciegas (coordinatorGuide.ts).
 */
import type { ChatMessage, ConversationSummary } from '@shared/types'
import { isChatSessionId } from '@shared/chatSession'
import { buildTranscript, transcriptMarkdown } from './chatTranscript'

/** Cuántos ids de un mismo mensaje se resuelven (el resto se ignora). */
export const MAX_CITED_SESSIONS = 3

const UUID_IN_TEXT = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g

/** Los session ids que cita un texto (sin repetir, en minúsculas, como mucho MAX_CITED_SESSIONS). */
export function citedSessionIds(text: string): string[] {
  const found = new Set<string>()
  for (const m of text.match(UUID_IN_TEXT) ?? []) {
    const id = m.toLowerCase()
    if (isChatSessionId(id)) found.add(id)
    if (found.size >= MAX_CITED_SESSIONS) break
  }
  return [...found]
}

export interface SessionLookupDeps {
  /** Conversaciones con mensajes de todos los proyectos (conversations.allConversations). */
  conversations: () => ConversationSummary[]
  messages: (projectId: string, conversationId: string) => ChatMessage[]
  projectName: (projectId: string) => string | undefined
}

export interface CitedSession {
  session: string
  projectId: string
  conversationId: string
  /** Nombre del archivo de la copia. */
  fileName: string
  markdown: string
}

/**
 * Las conversaciones de este equipo que cita `text`. `exceptSession` es la conversación donde se escribe (no hace falta
 * dársela a quien ya está en ella).
 */
export function resolveCitedSessions(text: string, d: SessionLookupDeps, exceptSession?: string): CitedSession[] {
  const ids = citedSessionIds(text).filter((id) => id !== exceptSession)
  if (!ids.length) return []
  const all = d.conversations()
  const out: CitedSession[] = []
  for (const id of ids) {
    const c = all.find((x) => x.chatSessionId === id)
    if (!c) continue
    try {
      const t = buildTranscript(d.messages(c.projectId, c.id))
      if (!t.mensajes.length) continue
      out.push({
        session: id,
        projectId: c.projectId,
        conversationId: c.id,
        fileName: `conversacion-${id.slice(0, 8)}.md`,
        markdown: transcriptMarkdown(t, { session: id, title: c.title, project: d.projectName(c.projectId) })
      })
    } catch {
      /* una conversación que no se lee no tumba el envío */
    }
  }
  return out
}
