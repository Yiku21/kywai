// Soporte de kywai Cloud para administradores: la pestaña «Soporte» de la app habla con el portal de Mi cuenta
//, que guarda los avisos y el chat con «Soporte kywai». El espacio se reconoce con
// el mismo secreto que Amigos. Fuera de la nube, o si la cuenta no es de administración, admin=false.
import { SUPPORT_STATES, SUPPORT_TEXT_MAX, type SupportLine, type SupportResult, type SupportStatus, type SupportTicket, type SupportThread, type SupportInbox } from '@shared/support'
import { friendsPortal } from './friends'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

/** El portal de soporte de este espacio (null fuera de kywai Cloud). */
export function supportPortal(env: NodeJS.ProcessEnv = process.env): Portal | null {
  const base = friendsPortal(env)
  return base ? { url: base.url.replace(/\/api\/amigos$/, '/api/soporte'), token: base.token } : null
}

const str = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '')
const num = (x: unknown): number => (Number.isFinite(x) ? (x as number) : 0)

const ticket = (x: unknown): SupportTicket | null => {
  const t = x as Partial<SupportTicket> | null
  if (!t || !Number.isSafeInteger(t.id) || !SUPPORT_STATES.includes(t.estado as SupportStatus)) return null
  return {
    id: t.id!,
    estado: t.estado as SupportStatus,
    creado: num(t.creado),
    tipo: str(t.tipo, 20),
    gravedad: str(t.gravedad, 20),
    resumen: str(t.resumen, 300),
    texto: str(t.texto, 2000),
    sesion: str(t.sesion, 64),
    chat: t.chat === true,
    chatNuevos: Number.isSafeInteger(t.chatNuevos) ? (t.chatNuevos as number) : 0,
    version: str(t.version, 40),
    sistema: str(t.sistema, 120)
  }
}

const line = (x: unknown): SupportLine | null => {
  const m = x as Partial<SupportLine> | null
  if (!m || !Number.isSafeInteger(m.id) || typeof m.texto !== 'string') return null
  return { id: m.id!, soporte: m.soporte === true, texto: m.texto.slice(0, SUPPORT_TEXT_MAX), creado: num(m.creado) }
}

const EMPTY: SupportInbox = { admin: false, pendientes: 0, tickets: [] }

export function createSupport(deps: { portal: () => Portal | null; fetch?: Fetch }) {
  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Soporte solo está en kywai Cloud')
    const res = await (deps.fetch ?? fetch)(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (res.status === 401 || res.status === 403 || res.status >= 500) throw new Error('No se pudo abrir Soporte. Vuelve a intentarlo en un momento.')
    return { status: res.status, data }
  }
  const id = (value: unknown): number => {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Error('Ese aviso no es válido')
    return value
  }
  return {
    /** Los tickets sin resolver (o de un estado) y el número de lo que espera al equipo. */
    async state(estado?: unknown): Promise<SupportInbox> {
      if (!deps.portal()) return EMPTY
      const q = typeof estado === 'string' && (SUPPORT_STATES as readonly string[]).includes(estado) ? `?estado=${estado}` : ''
      let r
      try {
        r = await call(q)
      } catch {
        // Cuenta sin permiso o portal sin respuesta: la pestaña no se enseña y se reintenta más tarde.
        return EMPTY
      }
      if (r.data.admin !== true) return EMPTY
      const tickets = Array.isArray(r.data.tickets) ? r.data.tickets.map(ticket).filter((t): t is SupportTicket => !!t) : []
      return { admin: true, pendientes: Number.isSafeInteger(r.data.pendientes) ? (r.data.pendientes as number) : 0, tickets }
    },
    /** Un ticket con su chat (al abrirlo queda leído). */
    async thread(aviso: unknown): Promise<SupportThread> {
      const { status, data } = await call(`/${id(aviso)}`)
      const t = ticket(data.ticket)
      if (status !== 200 || !t) throw new Error('Ese aviso ya no existe')
      return { ticket: t, mensajes: Array.isArray(data.hilo) ? data.hilo.map(line).filter((m): m is SupportLine => !!m) : [] }
    },
    /** Escribe a quien avisó, como «Soporte kywai». */
    async reply(aviso: unknown, text: unknown): Promise<SupportResult> {
      const body = typeof text === 'string' ? text.trim() : ''
      if (!body) throw new Error('Escribe algo antes de enviar.')
      if (body.length > SUPPORT_TEXT_MAX) throw new Error('El mensaje es demasiado largo: como mucho 2.000 caracteres.')
      const { data } = await call(`/${id(aviso)}/responder`, { method: 'POST', body: { texto: body } })
      return { ok: data.ok === true, aviso: str(data.aviso, 300) }
    },
    /** Marca el aviso como nuevo, visto o resuelto. */
    async setState(aviso: unknown, estado: unknown): Promise<SupportResult> {
      if (typeof estado !== 'string' || !(SUPPORT_STATES as readonly string[]).includes(estado)) throw new Error('Estado no válido')
      const { data } = await call(`/${id(aviso)}/estado`, { method: 'POST', body: { estado } })
      return { ok: data.ok === true, aviso: '' }
    }
  }
}
