/**
 * «Reportar un problema» (menú de la rueda ⚙ y Ajustes → Acerca de): la persona escribe qué le pasa y llega al panel
 * de administración de kywai Cloud (cuenta.kywai.app → Administración → Problemas, `POST /api/problemas`).
 *
 * Va con lo que ayuda a arreglarlo: versión de kywai, sistema, cómo se usa el equipo, idioma y agentes (nombre,
 * programa y modelo). NUNCA claves, contraseñas, tokens ni el texto de los chats. Desde un espacio de kywai Cloud
 * va firmado con el mismo secreto que la voz incluida, para saber de qué cuenta es; desde la self host va sin cuenta
 * (con el correo si lo deja) y el portal limita los envíos.
 *
 * Lleva siempre el ID de sesión de la conversación desde la que se abre (src/shared/chatSession.ts) o «sin sesión»
 * si se abre fuera de un chat: en `datos.session` y al principio del texto («[sesión …]»), que es lo que el panel
 * guarda entero. Solo el ID: nunca el título ni los mensajes de esa conversación.
 *
 * Solo si la persona marca «Adjuntar esta conversación» (apagada por defecto) viaja además una copia de esa conversación
 * (chatTranscript.ts: últimos mensajes, sin claves, sin archivos) en `conversacion`. El portal la guarda aparte, la
 * enseña a los administradores en solo lectura con registro de quién la abre y la borra a los 14 días. Lo que se enseña
 * en la vista previa del diálogo (`problemConversation`) es exactamente lo que se envía.
 */
import os from 'os'
import { NO_SESSION, isChatSessionId } from '@shared/chatSession'
import type { AgentConfig, ChatMessage, ProblemConversation, ProblemDetails, ProblemReportInput, ProblemWhere } from '@shared/types'
import { buildTranscript } from './chatTranscript'
import { CLOUD_PORTAL } from './clientConfig'
import { maskSecrets } from './memoryGuard'

export const PROBLEM_TEXT_MAX = 4000
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export interface ProblemDeps {
  version: string
  agents: () => AgentConfig[]
  language: () => string
  /** El ID de sesión de una conversación (conversations.chatSessionOf); sin él, todo va «sin sesión». */
  sessionOf?: (projectId: string, conversationId: string) => string | undefined
  /** Los mensajes de esa conversación (conversations.conversationMessages); sin él no se puede adjuntar ninguna. */
  messagesOf?: (projectId: string, conversationId: string) => ChatMessage[]
  env?: NodeJS.ProcessEnv
  fetch?: Fetch
}

const SYSTEM_NAME: Record<string, string> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }

/** El espacio de kywai Cloud desde el que se escribe (su portal y su secreto), o null en la self host. */
function cloudSpace(env: NodeJS.ProcessEnv): { base: string; token: string } | null {
  if (env.KYWAI_CLOUD !== '1') return null
  const url = env.KYWAI_VOZ_URL?.trim()
  const token = env.KYWAI_VOZ_SECRETO?.trim()
  if (!url || !token || !/^https:\/\//.test(url)) return null
  return { base: url.replace(/\/api\/voz\/?$/, ''), token }
}

/** El ID de sesión de la conversación desde la que se escribe, o «sin sesión» (nunca otra cosa que un UUID). */
export function problemSession(d: Pick<ProblemDeps, 'sessionOf'>, where?: ProblemWhere): string {
  const { projectId, conversationId } = where ?? {}
  if (typeof projectId !== 'string' || typeof conversationId !== 'string' || !d.sessionOf) return NO_SESSION
  try {
    const id = d.sessionOf(projectId, conversationId)
    return isChatSessionId(id) ? id : NO_SESSION
  } catch {
    return NO_SESSION
  }
}

/**
 * La copia de la conversación que se adjuntaría (o null si no hay una conversación con mensajes detrás). Es lo que enseña
 * la vista previa y lo que se envía si la persona marca la casilla.
 */
export function problemConversation(d: Pick<ProblemDeps, 'sessionOf' | 'messagesOf'>, where?: ProblemWhere): ProblemConversation | null {
  const session = problemSession(d, where)
  const { projectId, conversationId } = where ?? {}
  if (session === NO_SESSION || typeof projectId !== 'string' || typeof conversationId !== 'string' || !d.messagesOf) return null
  try {
    const t = buildTranscript(d.messagesOf(projectId, conversationId))
    return t.mensajes.length ? { session, ...t } : null
  } catch {
    return null
  }
}

/** La marca de sesión que encabeza el informe (la misma que en los logs). */
export function sessionTag(session: string): string {
  return isChatSessionId(session) ? `[sesión ${session}]` : `[${NO_SESSION}]`
}

/** Lo que se envía con el problema, para enseñarlo antes de enviar. */
export function problemDetails(d: ProblemDeps, where?: ProblemWhere): ProblemDetails {
  const env = d.env ?? process.env
  const cpu = os.cpus()[0]?.model?.replace(/\s+/g, ' ').trim()
  const ram = Math.round(os.totalmem() / 1024 ** 3)
  const system = [`${SYSTEM_NAME[process.platform] ?? process.platform} ${os.release()}`, process.arch, cpu, ram ? `${ram} GB RAM` : '']
    .filter(Boolean)
    .join(' · ')
  const agents = d
    .agents()
    .filter((a) => a.enabled && !a.isSubagent)
    .map((a) => `${a.name} (${[a.provider, a.model].filter(Boolean).join(' · ')})`)
    .slice(0, 30)
  return { version: d.version, system, where: cloudSpace(env) ? 'kywai Cloud' : 'self host', language: d.language(), agents, session: problemSession(d, where) }
}

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\u0000/g, '').trim().slice(0, max) : ''
}

/** Envía el problema al panel de administración. Devuelve el número con el que quedó apuntado. */
export async function sendProblemReport(input: ProblemReportInput, d: ProblemDeps): Promise<{ id: number }> {
  const env = d.env ?? process.env
  // Lo que escribe la persona también se limpia: si pega una clave o una contraseña, no sale de su equipo.
  const text = maskSecrets(clean(input?.text, PROBLEM_TEXT_MAX)).text
  if (text.length < 5) throw new Error('Cuéntanos un poco más de lo que ha pasado')
  const email = clean(input?.email, 254)
  if (email && !EMAIL.test(email)) throw new Error('Ese correo no parece válido')
  const device = clean(input?.device, 300)
  const diagnosis = maskSecrets(clean(input?.diagnosis, 8000)).text
  const space = cloudSpace(env)
  const where = { projectId: input?.projectId, conversationId: input?.conversationId }
  const session = problemSession(d, where)
  // Solo con la casilla marcada y solo de la conversación desde la que se escribe.
  const conversation = input?.attachConversation === true ? problemConversation(d, where) : null
  const body = {
    // El ID de sesión va siempre (también sin los datos del equipo): delante, para que no lo corte el límite del panel.
    texto: `${sessionTag(session)} ${text}`,
    correo: email || undefined,
    ...(conversation ? { conversacion: conversation } : {}),
    ...(input?.includeDetails === false ? {} : { datos: { ...problemDetails(d, where), dispositivo: device || undefined, diagnostico: diagnosis || undefined } })
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (space) headers.Authorization = `Bearer ${space.token}`
  const res = await (d.fetch ?? (fetch as unknown as Fetch))(`${space?.base ?? CLOUD_PORTAL}/api/problemas`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000)
  }).catch(() => {
    throw new Error('No se pudo enviar: revisa la conexión a internet y vuelve a probar')
  })
  const data = (await res.json().catch(() => ({}))) as { id?: unknown; error?: unknown }
  if (res.status === 429) throw new Error(typeof data.error === 'string' ? data.error : 'Has enviado varios avisos seguidos. Prueba dentro de un rato.')
  if (!res.ok || typeof data.id !== 'number') throw new Error('No se pudo enviar el aviso. Vuelve a probar en un momento.')
  return { id: data.id }
}
