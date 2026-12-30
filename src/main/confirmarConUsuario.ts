// confirmar_con_usuario (Alma de kywai, el equipo 24 dic 2026): la herramienta con la que un agente pide el sí del usuario
// antes de algo de la lista «de dentro hacia fuera». Sale la tarjeta de permisos de siempre (permissions.ts).
// Publicar o poner en marcha ofrece «Permitir siempre en este proyecto» (regla 6): con eso no vuelve a preguntarse ahí.
// Lo demás (pagar, enviar, borrar…) se pregunta cada vez: solo «Denegar» y «Permitir una vez».
import { tl, tr, type Msg } from '@shared/i18n'
import type { PermissionAnswer } from '@shared/types'
import type { PermissionRequest } from './permissions'

export const CONFIRM_TOOL_NAME = 'confirmar_con_usuario'

export const CONFIRM_KINDS = ['publicar', 'pagar', 'cobra_solo', 'enviar', 'borrar', 'cuenta', 'datos', 'compromiso'] as const
export type ConfirmKind = (typeof CONFIRM_KINDS)[number]

const ACTION: Record<ConfirmKind, () => Msg> = {
  publicar: () => tl('publicar o poner en marcha'),
  pagar: () => tl('hacer un pago'),
  cobra_solo: () => tl('encender algo que cobra'),
  enviar: () => tl('enviar un mensaje en tu nombre'),
  borrar: () => tl('hacer un cambio que no se deshace solo'),
  cuenta: () => tl('cambiar una cuenta o un acceso'),
  datos: () => tl('enviar datos de personas'),
  compromiso: () => tl('comprometerte con algo')
}

export function confirmKind(raw: unknown): ConfirmKind | null {
  return typeof raw === 'string' && (CONFIRM_KINDS as readonly string[]).includes(raw) ? (raw as ConfirmKind) : null
}

/** La petición de permiso. Solo «publicar» se puede dejar permitido para siempre en el proyecto. */
export function confirmRequest(base: Omit<PermissionRequest, 'action' | 'detail' | 'key' | 'floor'>, kind: ConfirmKind, detail: string): PermissionRequest {
  return {
    ...base,
    action: ACTION[kind](),
    detail,
    key: `alma:${kind}`,
    ...(kind === 'publicar' ? {} : { floor: tr('el alma de kywai lo pide cada vez') })
  }
}

/** Cuánto espera la herramienta: menos que los 10 min con que Claude, Codex y Hermes cortan una herramienta. */
export const CONFIRM_WAIT_MS = 9 * 60 * 1000

export const CONFIRM_ROUTINE_TEXT =
  'Esto lo lanza una rutina que el usuario aprobó al crearla. SÍ, si es justo lo que pide la rutina (lo mismo, a los mismos destinatarios, por lo mismo): hazlo sin volver a preguntar. NO, si se sale de ella (otro gasto, otros destinatarios, borrar o publicar algo que la rutina no pide): no lo hagas; déjalo preparado y di al final qué falta y qué tiene que aprobar el usuario.'
export const CONFIRM_AWAY_TEXT =
  'NO: el usuario no está («No estoy») y no va a contestar. No lo hagas: déjalo preparado del todo, sigue con lo demás y di al final qué falta y qué tiene que hacer para lanzarlo.'
export const CONFIRM_TIMEOUT_TEXT =
  'SIN RESPUESTA a tiempo: no lo hagas. Déjalo preparado del todo, sigue con lo demás y di al final, claro, qué falta y qué tiene que aprobar el usuario para lanzarlo.'

/** Lo que lee el agente. */
export function confirmAnswerText(answer: PermissionAnswer): string {
  if (answer === 'deny') return 'NO: el usuario no lo aprueba. No lo hagas ni lo intentes por otro camino. Si era un texto o un detalle, pregúntale qué quiere cambiar (preguntar_usuario) o termina contándolo.'
  if (answer === 'always') return 'SÍ, siempre en este proyecto: hazlo. Para esto mismo en este proyecto ya no hace falta volver a preguntar.'
  return 'SÍ: hazlo ahora, tal cual lo describiste. Si cambia algo (otro importe, otro texto, otros destinatarios), vuelve a preguntar.'
}
