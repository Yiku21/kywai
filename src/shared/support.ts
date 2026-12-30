// Soporte (solo administradores de kywai Cloud): los avisos de «Reportar un problema» y el chat con quien avisó.
// Lo sirve el portal de Mi cuenta por /api/soporte; quien no es administrador
// recibe admin=false y no ve nada.

export const SUPPORT_STATES = ['nuevo', 'visto', 'resuelto'] as const
export type SupportStatus = (typeof SUPPORT_STATES)[number]

export const SUPPORT_TEXT_MAX = 2000

export interface SupportTicket {
  id: number
  estado: SupportStatus
  /** Segundos. */
  creado: number
  tipo: string
  gravedad: string
  resumen: string
  texto: string
  /** Session id de la conversación, si el aviso la llevaba. */
  sesion: string
  /** Se le puede escribir por el chat (tiene cuenta de kywai Cloud). */
  chat: boolean
  /** Respuestas suyas que el equipo todavía no ha abierto. */
  chatNuevos: number
  version: string
  sistema: string
}

export interface SupportLine {
  id: number
  /** true: lo escribió el equipo («Soporte kywai»). */
  soporte: boolean
  texto: string
  /** Segundos. */
  creado: number
}

export interface SupportInbox {
  /** false: la cuenta no es de administración (o esto no es kywai Cloud): sin pestaña. */
  admin: boolean
  /** Lo que espera al equipo: tickets sin abrir y personas que han contestado. */
  pendientes: number
  tickets: SupportTicket[]
}

export interface SupportThread {
  ticket: SupportTicket
  mensajes: SupportLine[]
}

export interface SupportResult {
  ok: boolean
  aviso: string
}
