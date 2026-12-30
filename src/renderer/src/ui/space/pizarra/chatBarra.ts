// El chat de la barra de agentes de la web de kywai Colab: lo que los agentes contestan, lo que preguntan y cómo contestarles
// sin salir de la pizarra. Sin dependencias, para que lo lean a la vez el lienzo (que lo enseña) y la web (src/renderer/src/colabWeb/chat.ts,
// que lo rellena hablando con el portal). En la app de escritorio nadie lo registra: allí está el chat de verdad.
import type { AgentQuestionAnswer } from '@shared/types'

export interface ChatOpcion {
  texto: string
  detalle: string
  recomendada: boolean
}

export interface ChatPregunta {
  pregunta: string
  varias: boolean
  opciones: ChatOpcion[]
}

export interface ChatMensaje {
  id: string
  autor: 'yo' | 'agente' | 'sistema'
  /** Quién lo escribió (el nombre del agente); vacío si eres tú. */
  nombre: string
  texto: string
  fecha: number
  /** Aún lo está escribiendo. */
  escribiendo: boolean
  error: boolean
  preguntas?: { contestada: boolean; items: ChatPregunta[] }
  plan?: { estado: 'pending' | 'approved' | 'revised' | 'rejected'; tareas: { titulo: string; agente: string }[] }
  permiso?: { id: string; estado: string; acciones: { id: string; etiqueta: string }[] }
}

export interface ChatEstado {
  proyecto: string
  /** Los agentes están trabajando ahora. */
  ocupado: boolean
  mensajes: ChatMensaje[]
}

export interface ChatBarraApi {
  /** Los últimos mensajes de la conversación abierta del proyecto (null si no se pudo leer). */
  cargar: () => Promise<ChatEstado | null>
  /** Contesta las preguntas con opciones de un mensaje. */
  responder: (proyecto: string, mensaje: string, respuestas: AgentQuestionAnswer[]) => Promise<boolean>
  /** Visto bueno o descarte del plan de un mensaje. */
  plan: (proyecto: string, mensaje: string, accion: 'aprobar' | 'rechazar') => Promise<boolean>
  /** Contesta un permiso con una de sus acciones. */
  permiso: (proyecto: string, aviso: string, accion: string) => Promise<boolean>
}

let actual: ChatBarraApi | null = null

/** La web registra aquí cómo hablar con el portal; sin registro (la app), la barra no enseña el botón del chat. */
export function registrarChatBarra(api: ChatBarraApi | null): void {
  actual = api
}

export function chatBarra(): ChatBarraApi | null {
  return actual
}

/** Lo que espera algo tuyo: preguntas sin contestar, un plan por aprobar o un permiso pendiente. */
export function esperaTuRespuesta(m: ChatMensaje): boolean {
  return (!!m.preguntas && !m.preguntas.contestada) || m.plan?.estado === 'pending' || m.permiso?.estado === 'pending'
}
