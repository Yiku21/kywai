// kywai Colab en la web: el chat de la barra de agentes. Todo sale por el portal (con la sesión de Mi cuenta) al espacio de
// kywai Cloud de quien lo pide; ver kywai Cloud (/api/pizarras-chat).
import type { AgentQuestionAnswer } from '@shared/types'
import type { ChatBarraApi, ChatEstado } from '@/ui/space/pizarra/chatBarra'

async function pedir(ruta: string, cuerpo?: unknown): Promise<Response | null> {
  try {
    const res = await fetch(ruta, {
      method: cuerpo === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      headers: cuerpo === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json' },
      ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) })
    })
    if (res.status === 401) {
      window.location.reload()
      return null
    }
    return res
  } catch {
    return null
  }
}

export const chatWeb: ChatBarraApi = {
  async cargar(): Promise<ChatEstado | null> {
    const res = await pedir('/api/pizarras-chat')
    if (!res?.ok) return null
    const d = (await res.json().catch(() => null)) as (ChatEstado & { ok?: boolean }) | null
    return d && Array.isArray(d.mensajes) ? { proyecto: d.proyecto, ocupado: !!d.ocupado, mensajes: d.mensajes } : null
  },
  async responder(proyecto: string, mensaje: string, respuestas: AgentQuestionAnswer[]): Promise<boolean> {
    return !!(await pedir('/api/pizarras-chat/responder', { proyecto, mensaje, respuestas }))?.ok
  },
  async plan(proyecto: string, mensaje: string, accion: 'aprobar' | 'rechazar'): Promise<boolean> {
    return !!(await pedir('/api/pizarras-chat/plan', { proyecto, mensaje, accion }))?.ok
  },
  async permiso(proyecto: string, aviso: string, accion: string): Promise<boolean> {
    return !!(await pedir('/api/pizarras-chat/pendiente', { proyecto, id: aviso, accion }))?.ok
  }
}
