// Qué hace cada botón de una respuesta interactiva (OpenUI): mandar un mensaje al chat o abrir una web. Aparte del
// componente para poder probarlo sin React.

export interface OpenUIActionEvent {
  type: string
  params: Record<string, unknown>
  humanFriendlyMessage: string
}

export type ChatAction = { kind: 'send'; text: string } | { kind: 'open'; url: string } | null

/** Lo largo que puede ser lo que un botón manda al chat (un botón no es un sitio para pegar un documento). */
const MAX_SEND = 2000

/**
 * «Enviar al chat» (@ToAssistant o un botón sin acción) manda su texto como si lo escribiera el usuario; «Abrir»
 * (@OpenUrl) solo abre direcciones http(s). Cualquier otra cosa no hace nada.
 */
export function chatActionOf(event: OpenUIActionEvent): ChatAction {
  if (event.type === 'continue_conversation') {
    const text = String(event.humanFriendlyMessage ?? '').trim().slice(0, MAX_SEND)
    return text ? { kind: 'send', text } : null
  }
  if (event.type === 'open_url') {
    const raw = typeof event.params?.url === 'string' ? event.params.url.trim() : ''
    try {
      const url = new URL(raw)
      return url.protocol === 'https:' || url.protocol === 'http:' ? { kind: 'open', url: url.href } : null
    } catch {
      return null
    }
  }
  return null
}

/** El bloque ``` es de OpenUI («openui» u «openui-lang» como lenguaje). */
export function isOpenUILanguage(className: string | undefined): boolean {
  return /(^|\s)language-openui(-lang)?(\s|$)/.test(className ?? '')
}
