/**
 * Copia legible de una conversación, recortada y sin claves. La usan dos cosas:
 * - «Reportar un problema» con la casilla «Adjuntar esta conversación» (problemReport.ts): lo que se enseña antes de
 *   enviar es exactamente lo que viaja.
 * - Cuando la persona cita en el chat el session id de otra conversación de su equipo, para que el agente la lea
 *   (sessionLookup.ts).
 * Nunca lleva archivos adjuntos (solo cuántos), ni claves, ni contraseñas, ni mensajes de otras conversaciones.
 */
import type { ChatMessage } from '@shared/types'
import { maskSecrets } from './memoryGuard'

/** Últimos mensajes que se copian y límite de cada uno y del total (el aviso entero cabe de sobra en el panel). */
export const TRANSCRIPT_MESSAGES = 60
export const TRANSCRIPT_MESSAGE_CHARS = 4000
export const TRANSCRIPT_TOTAL_CHARS = 120_000

export interface TranscriptLine {
  /** Quién escribe: «persona», «kywai» o el id del agente. */
  de: string
  /** ISO 8601 UTC. */
  hora: string
  texto: string
}

export interface Transcript {
  mensajes: TranscriptLine[]
  /** Mensajes anteriores que se quedaron fuera por el recorte. */
  omitidos: number
}

function who(m: ChatMessage): string {
  if (m.author.type === 'user') return 'persona'
  if (m.author.type === 'agent') return String(m.author.agentId).replace(/[^\w.:-]/g, '').slice(0, 40) || 'agente'
  return 'kywai'
}

/** Los últimos mensajes de la conversación, cada uno sin claves y recortado; el total no pasa de TRANSCRIPT_TOTAL_CHARS. */
export function buildTranscript(messages: readonly ChatMessage[], opts: { maxMessages?: number; maxTotal?: number } = {}): Transcript {
  const maxMessages = opts.maxMessages ?? TRANSCRIPT_MESSAGES
  const maxTotal = opts.maxTotal ?? TRANSCRIPT_TOTAL_CHARS
  const usable = messages.filter((m) => typeof m.text === 'string' && (m.text.trim() || m.attachments?.length))
  const lines: TranscriptLine[] = []
  let total = 0
  // De los más nuevos a los más viejos: si no cabe todo, se pierde lo del principio, no lo último que pasó.
  for (let i = usable.length - 1; i >= 0 && lines.length < maxMessages; i--) {
    const m = usable[i]
    let texto = maskSecrets(m.text.replace(/\u0000/g, '')).text.trim()
    if (texto.length > TRANSCRIPT_MESSAGE_CHARS) texto = `${texto.slice(0, TRANSCRIPT_MESSAGE_CHARS)}… [recortado]`
    if (m.attachments?.length) texto = `${texto}${texto ? '\n' : ''}[${m.attachments.length} archivo${m.attachments.length === 1 ? '' : 's'} adjunto${m.attachments.length === 1 ? '' : 's'}, no incluido${m.attachments.length === 1 ? '' : 's'}]`
    if (total + texto.length > maxTotal && lines.length) break
    total += texto.length
    lines.push({ de: who(m), hora: new Date(m.createdAt || 0).toISOString(), texto })
  }
  lines.reverse()
  return { mensajes: lines, omitidos: Math.max(0, usable.length - lines.length) }
}

/** La misma copia como texto Markdown, para dársela a un agente. */
export function transcriptMarkdown(t: Transcript, head: { session: string; title?: string; project?: string }): string {
  const out = [`# Conversación ${head.session}`]
  if (head.title) out.push(`Título: ${head.title}`)
  if (head.project) out.push(`Proyecto: ${head.project}`)
  out.push('Copia de solo lectura, sin claves y recortada.')
  if (t.omitidos) out.push(`(Faltan los ${t.omitidos} mensajes más antiguos.)`)
  out.push('')
  for (const m of t.mensajes) out.push(`## ${m.de} · ${m.hora}`, m.texto, '')
  return out.join('\n')
}
