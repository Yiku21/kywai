// Varias cuentas de Google Calendar en el calendario de kywai (13 dic 2026: «yo tengo 4, 2 personales y 2 de
// trabajo… asignarle un color a cada uno así solo con mirarlo sabes de qué cuenta es el evento»; «cuando se vincule
// se sincronice… y verifica una vez al día que está sincronizado»; «si le pido a kywai que me agregue un evento en x
// cuenta, también se me cree en el Google Calendar de esa cuenta»).
//
// Las cuentas son las de la app Google Calendar en Apps conectadas (Composio, una o varias). Sus eventos no van al
// project.json de cada proyecto: se guardan una vez para toda la app (main/googleCalendario.ts) y Calendario los
// mezcla con las notas de cada proyecto, pintados del color de su cuenta.
import { tr } from './i18n'
import { horaEnZona, zonaIana } from './ical'

/**
 * De dónde viene una cuenta (15 dic 2026: «aquí solo sale Google Calendar pero los de Microsoft no salen y ningún
 * otro, agrega que se sincronicen los demás»): Google Calendar y Outlook / Microsoft 365 por Apps conectadas, y
 * cualquier otro (Apple iCloud, Yahoo, Proton…) por su enlace iCal, que solo se lee.
 */
export type ProveedorCalendario = 'google' | 'microsoft' | 'ical'

/** La app de Apps conectadas de cada proveedor. */
export const SLUG_PROVEEDOR = { google: 'googlecalendar', microsoft: 'outlook' } as const

/** El nombre de cada proveedor, tal cual (son marcas). */
export const NOMBRE_PROVEEDOR: Record<ProveedorCalendario, string> = { google: 'Google Calendar', microsoft: 'Outlook', ical: 'iCal' }

/** Colores para las cuentas, en el orden en que se reparten (luego la persona elige el que quiera). */
export const COLORES_CUENTA = ['#1f7cf2', '#e8590c', '#2f9e44', '#ae3ec9', '#f08c00', '#0c8599', '#e03131', '#5c7cfa'] as const

/** Un calendario de una cuenta (el principal, Cumpleaños, Familia, Festivos…), como en «Mis calendarios» de Google. */
export interface CalendarioGoogle {
  id: string
  nombre: string
  color: string
  /** Se enseña en kywai (la casilla, como en Google). */
  visible: boolean
  principal?: boolean
}

export interface CuentaGoogle {
  /** El id de la cuenta conectada en Composio (ca_…), o «ical-…» para un enlace iCal. */
  id: string
  /** Google, Microsoft o un enlace iCal (solo se lee). Sin él, Google (lo guardado antes del 15 dic 2026). */
  proveedor?: ProveedorCalendario
  /** El correo o nombre de la cuenta (de Google, o el que puso la persona). */
  nombre: string
  /** El color de la cuenta: el de su calendario principal. */
  color: string
  calendarios: CalendarioGoogle[]
  /** Última vez que se trajeron sus eventos (ms), o null si aún no. */
  sincronizada: number | null
  /** Por qué falló la última vez (para enseñarlo), o null. */
  error: string | null
}

export interface EventoGoogle {
  /** Único en kywai: «cuenta:id del evento en Google». */
  id: string
  cuenta: string
  /** El calendario de la cuenta del que viene. */
  calendario: string
  /** El id del evento en Google. */
  googleId: string
  titulo: string
  at: number
  /** Cuándo termina (ms), si se sabe. */
  fin?: number
  todoElDia?: boolean
  texto?: string
  ubicacion?: string
  /** El enlace del evento en Google Calendar (htmlLink). */
  enlace?: string
  /** Cuántos invitados tiene y cuántos dijeron que sí. */
  invitados?: { total: number; si: number }
}

export interface EstadoGoogleCalendario {
  /** null: no hay Apps conectadas (o no se pudo preguntar); []: hay, pero sin ninguna cuenta de Google Calendar. */
  cuentas: CuentaGoogle[] | null
  eventos: EventoGoogle[]
  /** Los agentes pueden crear eventos (Ajustes → Conectores → Google Calendar → «Permitir que actúe»). */
  puedeCrear: boolean
  /** Lo mismo en Outlook (Ajustes → Conectores → Outlook). */
  puedeCrearMicrosoft?: boolean
  sincronizando: boolean
}

/** Lo que pide la interfaz o un agente para crear un evento en una cuenta. */
export interface NuevoEventoGoogle {
  cuenta: string
  titulo: string
  at: number
  /** Duración en minutos (por defecto 60). */
  minutos?: number
  texto?: string
}

/** Cuánto se trae de cada cuenta: del mes pasado a seis meses vista. */
export const DIAS_ATRAS = 31
export const DIAS_ADELANTE = 186
/** Cada cuánto se comprueba que todo está al día («una vez al día»). */
export const CADA_SINCRONIZACION_MS = 24 * 3_600_000
export const MAX_EVENTOS_CUENTA = 1500

const limpio = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '')

/**
 * «2026-12-13» (todo el día) o «2026-12-13T10:00:00-06:00» a ms. Un día entero se guarda como las 0:00 UTC de ese día:
 * el núcleo puede ir en otra zona que la pantalla (el banco va en UTC), así que cada lado lo pasa a su día con
 * diaGoogleLocal / diaGoogleTexto, y Navidad es el 25 en todas partes.
 */
function cuandoGoogle(v: unknown): { at: number; todoElDia: boolean } | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (typeof o.dateTime === 'string') {
    const at = Date.parse(o.dateTime)
    return Number.isFinite(at) ? { at, todoElDia: false } : null
  }
  if (typeof o.date === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(o.date)
    if (!m) return null
    return { at: Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!), todoElDia: true }
  }
  return null
}

/**
 * La lista de eventos tal como la devuelve GOOGLECALENDAR_EVENTS_LIST (la de la API de Google: `items`, a veces
 * envuelta en `data` o `response_data`). Devuelve los eventos, el token de la página siguiente y el nombre del
 * calendario (en el principal de Google es el correo de la cuenta).
 */
function conItems(data: unknown): Record<string, unknown> {
  let d = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  for (let i = 0; i < 3 && !Array.isArray(d.items); i++) {
    const dentro = d.response_data ?? d.data
    if (!dentro || typeof dentro !== 'object') break
    d = dentro as Record<string, unknown>
  }
  return d
}

export function leerListaGoogle(cuenta: string, calendario: string, data: unknown): { eventos: EventoGoogle[]; siguiente: string | null; nombre: string } {
  const d = conItems(data)
  const eventos: EventoGoogle[] = []
  for (const raw of Array.isArray(d.items) ? d.items : []) {
    if (!raw || typeof raw !== 'object') continue
    const e = raw as Record<string, unknown>
    const googleId = limpio(e.id, 200)
    if (!googleId || e.status === 'cancelled') continue
    const ini = cuandoGoogle(e.start)
    if (!ini) continue
    const fin = cuandoGoogle(e.end)
    // La descripción de Google puede traer HTML: se queda el texto, con sus saltos de línea.
    const texto = limpio(e.description, 1500)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li)>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    const ubicacion = limpio(e.location, 200)
    const enlace = limpio(e.htmlLink, 500)
    const lista = Array.isArray(e.attendees) ? (e.attendees as Array<Record<string, unknown>>).filter((a) => a && typeof a === 'object') : []
    eventos.push({
      id: `${cuenta}:${calendario}:${googleId}`,
      cuenta,
      calendario,
      googleId,
      titulo: limpio(e.summary, 140).replace(/\s+/g, ' ') || tr('Sin título'),
      at: ini.at,
      ...(fin && fin.at > ini.at ? { fin: fin.at } : {}),
      ...(ini.todoElDia ? { todoElDia: true } : {}),
      ...(texto ? { texto } : {}),
      ...(ubicacion ? { ubicacion } : {}),
      ...(/^https:\/\/(www\.)?google\.com\/calendar\//.test(enlace) ? { enlace } : {}),
      ...(lista.length ? { invitados: { total: lista.length, si: lista.filter((a) => a.responseStatus === 'accepted').length } } : {})
    })
  }
  const siguiente = limpio(d.nextPageToken ?? d.next_page_token, 500) || null
  return { eventos, siguiente, nombre: limpio(d.summary, 80) }
}

/** Los calendarios de una cuenta (GOOGLECALENDAR_LIST_CALENDARS: `items` de la API de Google, o `calendars`). */
export function leerCalendariosGoogle(data: unknown): { calendarios: CalendarioGoogle[]; siguiente: string | null } {
  let d = conItems(data)
  if (!Array.isArray(d.items) && Array.isArray(d.calendars)) d = { ...d, items: d.calendars }
  const calendarios: CalendarioGoogle[] = []
  for (const raw of Array.isArray(d.items) ? d.items.slice(0, 50) : []) {
    if (!raw || typeof raw !== 'object') continue
    const c = raw as Record<string, unknown>
    const id = limpio(c.id, 300)
    if (!id || c.deleted === true || calendarios.some((x) => x.id === id)) continue
    calendarios.push({
      id,
      nombre: limpio(c.summaryOverride, 80) || limpio(c.summary, 80) || id,
      color: colorValido(c.backgroundColor) ?? COLORES_CUENTA[0],
      // Como en Google: los que la persona tiene marcados en «Mis calendarios».
      visible: c.selected !== false && c.hidden !== true,
      ...(c.primary === true ? { principal: true } : {})
    })
  }
  return { calendarios, siguiente: limpio(d.nextPageToken ?? d.next_page_token, 500) || null }
}

/** El evento que devuelve GOOGLECALENDAR_CREATE_EVENT (suele venir en `response_data`): su id en Google, o ''. */
export function idEventoCreado(data: unknown): string {
  let d = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  for (let i = 0; i < 3 && typeof d.id !== 'string'; i++) {
    const dentro = d.response_data ?? d.data ?? d.event
    if (!dentro || typeof dentro !== 'object') break
    d = dentro as Record<string, unknown>
  }
  return limpio(d.id, 200)
}

/** Lo que devuelve Microsoft Graph (por Composio): `value`, a veces envuelto en `data` o `response_data`. */
function conValor(data: unknown): Record<string, unknown> {
  let d = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  for (let i = 0; i < 3 && !Array.isArray(d.value); i++) {
    const dentro = d.response_data ?? d.data
    if (!dentro || typeof dentro !== 'object') break
    d = dentro as Record<string, unknown>
  }
  return d
}

/** Los colores con nombre de Outlook (cuando no trae hexColor). */
const COLORES_OUTLOOK: Record<string, string> = {
  lightblue: '#1f7cf2', lightgreen: '#2f9e44', lightorange: '#f08c00', lightgray: '#868e96', lightyellow: '#fab005',
  lightteal: '#0c8599', lightpink: '#e64980', lightbrown: '#a0522d', lightred: '#e03131'
}

/** Los calendarios de una cuenta de Outlook (OUTLOOK_LIST_CALENDARS: `value` de Microsoft Graph). */
export function leerCalendariosOutlook(data: unknown): CalendarioGoogle[] {
  const d = conValor(data)
  const out: CalendarioGoogle[] = []
  for (const raw of Array.isArray(d.value) ? d.value.slice(0, 50) : []) {
    if (!raw || typeof raw !== 'object') continue
    const c = raw as Record<string, unknown>
    const id = limpio(c.id, 400)
    if (!id || out.some((x) => x.id === id)) continue
    out.push({
      id,
      nombre: limpio(c.name, 80) || id,
      color: colorValido(c.hexColor) ?? COLORES_OUTLOOK[String(c.color ?? '').toLowerCase()] ?? COLORES_CUENTA[0],
      visible: true,
      ...(c.isDefaultCalendar === true ? { principal: true } : {})
    })
  }
  return out
}

/** «2026-12-14T15:00:00.0000000» con su zona de Graph (UTC si no dice otra) a ms. */
function cuandoOutlook(v: unknown, todoElDia: boolean): number | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const m = typeof o.dateTime === 'string' ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(o.dateTime) : null
  if (!m) return null
  const [y, mo, d] = [+m[1]!, +m[2]! - 1, +m[3]!]
  if (todoElDia) return Date.UTC(y, mo, d)
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(String(o.dateTime))) {
    const at = Date.parse(String(o.dateTime))
    return Number.isFinite(at) ? at : null
  }
  return horaEnZona(y, mo, d, +m[4]!, +m[5]!, +m[6]!, zonaIana(typeof o.timeZone === 'string' ? o.timeZone : 'UTC') ?? 'UTC')
}

/** Los eventos de OUTLOOK_GET_CALENDAR_VIEW (`value` de Graph) y el enlace a la página siguiente, si hay. */
export function leerListaOutlook(cuenta: string, calendario: string, data: unknown): { eventos: EventoGoogle[]; siguiente: string | null } {
  const d = conValor(data)
  const eventos: EventoGoogle[] = []
  for (const raw of Array.isArray(d.value) ? d.value : []) {
    if (!raw || typeof raw !== 'object') continue
    const e = raw as Record<string, unknown>
    const id = limpio(e.id, 400)
    if (!id || e.isCancelled === true) continue
    const todoElDia = e.isAllDay === true
    const at = cuandoOutlook(e.start, todoElDia)
    if (at == null) continue
    const fin = cuandoOutlook(e.end, todoElDia)
    const cuerpo = e.body && typeof e.body === 'object' ? (e.body as Record<string, unknown>) : {}
    const html = String(cuerpo.contentType ?? '').toLowerCase() === 'html'
    const bruto = limpio(cuerpo.content, 4000) || limpio(e.bodyPreview, 1500)
    const texto = (html ? bruto.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : bruto)
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n(\s*\n)+/g, '\n\n')
      .trim()
      .slice(0, 1500)
    const lugar = e.location && typeof e.location === 'object' ? limpio((e.location as Record<string, unknown>).displayName, 200) : ''
    const enlace = limpio(e.webLink, 800)
    const lista = Array.isArray(e.attendees) ? (e.attendees as Array<Record<string, unknown>>).filter((a) => a && typeof a === 'object') : []
    eventos.push({
      id: `${cuenta}:${calendario}:${id}`,
      cuenta,
      calendario,
      googleId: id,
      titulo: limpio(e.subject, 140).replace(/\s+/g, ' ') || tr('Sin título'),
      at,
      ...(fin != null && fin > at ? { fin } : {}),
      ...(todoElDia ? { todoElDia: true } : {}),
      ...(texto ? { texto } : {}),
      ...(lugar ? { ubicacion: lugar } : {}),
      ...(/^https:\/\/outlook\.(live|office|office365)\.com\//.test(enlace) ? { enlace } : {}),
      ...(lista.length
        ? { invitados: { total: lista.length, si: lista.filter((a) => (a.status as Record<string, unknown> | undefined)?.response === 'accepted').length } }
        : {})
    })
  }
  return { eventos, siguiente: limpio(d['@odata.nextLink'], 2000) || null }
}

/** «2026-12-13T10:00:00» en UTC (lo que se manda a Outlook junto a la zona «UTC»). */
export const fechaUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 19)

/** Un color válido (#rrggbb). */
export function colorValido(v: unknown): string | null {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null
}

/** El primer color que aún no lleva ninguna cuenta (si ya están todos, se repiten en orden). */
export function colorLibre(usados: string[]): string {
  return COLORES_CUENTA.find((c) => !usados.includes(c)) ?? COLORES_CUENTA[usados.length % COLORES_CUENTA.length]!
}

/** ¿Hay que traer otra vez esa cuenta? Nunca traída, o hace más de un día. */
export function tocaSincronizar(sincronizada: number | null, now: number): boolean {
  return sincronizada == null || now - sincronizada >= CADA_SINCRONIZACION_MS
}

/** Con lo traído hace más de esto, el Calendario avisa de que puede faltar algo («más de 1 h sin sincronizar»). */
export const AVISO_ATRASO_MS = 3_600_000

/** ¿Lo que se ve de esa cuenta lleva más de una hora sin traerse? Una que aún no se ha traído cuenta también. */
export function vaAtrasada(sincronizada: number | null, now: number): boolean {
  return sincronizada == null || now - sincronizada > AVISO_ATRASO_MS
}

/**
 * Lo que avisa «Mis calendarios», o null si todo está al día. Un fallo manda sobre el atraso, porque ahí hay algo que
 * arreglar; `desde` es la última vez que se trajo la más vieja. Una cuenta recién añadida (sin traer y sin fallo) no avisa.
 */
export function avisoCalendarios(cuentas: CuentaGoogle[], now: number): { fallan: CuentaGoogle[]; desde: number | null } | null {
  const fallan = cuentas.filter((c) => c.error)
  const viejas = (fallan.length ? fallan : cuentas).flatMap((c) => (c.sincronizada != null && vaAtrasada(c.sincronizada, now) ? [c.sincronizada] : []))
  if (!fallan.length && !viejas.length) return null
  return { fallan, desde: viejas.length ? Math.min(...viejas) : null }
}

/** La cuenta a la que se refiere un agente: por id, por nombre exacto o por parte del nombre («trabajo», «gmail.com»). */
export function buscarCuenta(cuentas: CuentaGoogle[], q: string): CuentaGoogle | null {
  const x = q.trim().toLowerCase()
  if (!x) return cuentas.length === 1 ? cuentas[0]! : null
  const exacta = cuentas.find((c) => c.id === q.trim() || c.nombre.toLowerCase() === x)
  if (exacta) return exacta
  const parecidas = cuentas.filter((c) => c.nombre.toLowerCase().includes(x))
  return parecidas.length === 1 ? parecidas[0]! : null
}

/** «2026-12-13T10:00:00» en la hora local del equipo (lo que pide GOOGLECALENDAR_CREATE_EVENT junto a la zona). */
export function fechaLocal(ms: number): string {
  const d = new Date(ms)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`
}

/** Un día entero de Google (0:00 UTC de ese día) a las 0:00 de ese mismo día en la zona de este equipo. */
export function diaGoogleLocal(ms: number): number {
  const d = new Date(ms)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime()
}

/** Un día entero de Google como «2026-12-25». */
export const diaGoogleTexto = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/** Los eventos con los días enteros puestos en la zona de este equipo (para la pantalla). */
export function eventosGoogleLocales(eventos: EventoGoogle[]): EventoGoogle[] {
  return eventos.map((e) => (e.todoElDia ? { ...e, at: diaGoogleLocal(e.at), ...(e.fin ? { fin: diaGoogleLocal(e.fin) } : {}) } : e))
}

/**
 * Sin repetidos: un mismo calendario suscrito en varias cuentas (los festivos, uno compartido) trae los mismos eventos
 * en cada una. Se queda el primero de cada calendario + evento, y en los de festivos también por nombre y día.
 */
export function sinRepetidos(eventos: EventoGoogle[]): EventoGoogle[] {
  const vistos = new Set<string>()
  return eventos.filter((e) => {
    const claves = [`${e.calendario}\u0000${e.googleId}`]
    if (e.todoElDia && /holiday|feriad|festiv/i.test(e.calendario)) claves.push(`fiesta\u0000${e.titulo.toLowerCase()}\u0000${e.at}`)
    if (claves.some((k) => vistos.has(k))) return false
    for (const k of claves) vistos.add(k)
    return true
  })
}
