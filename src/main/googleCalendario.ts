// Los calendarios de fuera en el calendario de kywai, con varias cuentas (ver shared/googleCalendario.ts): Google
// Calendar y Outlook / Microsoft 365 a través del portal de Mi cuenta (/api/apps/ejecutar, que solo deja leer y crear
// eventos en cuentas de la persona), y cualquier otro por su enlace iCal (.ics), que se descarga de aquí y solo se lee. Se trae al vincular una cuenta nueva, al abrir la app si hace más de
// un día y, con la app abierta, una vez al día. Lo guardado vive en google-calendar.json, junto a los proyectos.
import { enReposo } from './reposo'
import { randomBytes } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import {
  COLORES_CUENTA,
  DIAS_ADELANTE,
  DIAS_ATRAS,
  MAX_EVENTOS_CUENTA,
  colorLibre,
  colorValido,
  fechaLocal,
  fechaUtc,
  idEventoCreado,
  leerCalendariosGoogle,
  leerCalendariosOutlook,
  leerListaGoogle,
  leerListaOutlook,
  SLUG_PROVEEDOR,
  sinRepetidos,
  tocaSincronizar,
  vaAtrasada,
  type CalendarioGoogle,
  type CuentaGoogle,
  type EstadoGoogleCalendario,
  type EventoGoogle,
  type NuevoEventoGoogle,
  type ProveedorCalendario
} from '@shared/googleCalendario'
import { leerIcal, urlIcal } from '@shared/ical'
import { isPublicIp, webApiHostOk } from '@shared/webApi'
import type { ConnectorAccount } from '@shared/connectors'

export const SLUG = SLUG_PROVEEDOR.google
/** Como mucho estos enlaces iCal, y así de grande cada .ics. */
const MAX_ICAL = 10
const MAX_BYTES_ICAL = 8 * 1024 * 1024
/** Cada cuánto se mira si a alguna cuenta le toca ponerse al día. */
const TICK_MS = 60 * 60_000
/** Como mucho estos calendarios por cuenta (cada uno es una acción de Apps conectadas al día). */
const MAX_CALENDARIOS = 8
const MAX_PAGINAS = 4

/** Lo que este módulo necesita del portal (Connectors de connectors.ts). */
export interface PortalCalendario {
  accounts(slug: string, check?: boolean): Promise<{ accounts: ConnectorAccount[]; canAct: boolean } | null>
  execute(tool: string, account: string, args: Record<string, unknown>): Promise<unknown>
}

interface Guardado {
  cuentas: Record<
    string,
    { proveedor?: ProveedorCalendario; url?: string; nombre?: string; color?: string; sincronizada?: number; error?: string; calendarios?: CalendarioGoogle[] }
  >
  eventos: EventoGoogle[]
}

type CuentaViva = ConnectorAccount & { proveedor: ProveedorCalendario }

let archivo: string | null = null
let datos: Guardado = { cuentas: {}, eventos: [] }
/** Las cuentas de Google y Microsoft que dice el portal (null: no se pudo preguntar o no hay portal). */
let cuentasVivas: CuentaViva[] | null = null
let puedeCrear = false
let puedeCrearMicrosoft = false
let sincronizando = false
let portal: PortalCalendario | null = null
let avisar: (estado: EstadoGoogleCalendario) => void = () => undefined
let timer: ReturnType<typeof setInterval> | null = null

function leer(): Guardado {
  try {
    if (!archivo || !existsSync(archivo)) return { cuentas: {}, eventos: [] }
    const j = JSON.parse(readFileSync(archivo, 'utf8')) as Partial<Guardado>
    return {
      cuentas: j.cuentas && typeof j.cuentas === 'object' ? j.cuentas : {},
      eventos: Array.isArray(j.eventos) ? j.eventos.filter((e) => e && typeof e.id === 'string' && typeof e.at === 'number') : []
    }
  } catch {
    return { cuentas: {}, eventos: [] }
  }
}

function guardar(): void {
  if (!archivo) return
  try {
    mkdirSync(dirname(archivo), { recursive: true })
    writeFileSync(`${archivo}.tmp`, JSON.stringify(datos))
    renameSync(`${archivo}.tmp`, archivo)
  } catch {
    // Sin poder escribir: se queda en memoria hasta la próxima vez.
  }
}

function cambiado(): void {
  guardar()
  avisar(estadoGoogleCalendario())
}

/** Los enlaces iCal guardados (no dependen del portal). */
function cuentasIcal(): CuentaViva[] {
  return Object.entries(datos.cuentas)
    .filter(([, g]) => g.proveedor === 'ical' && g.url)
    .map(([id, g]) => ({ id, name: g.nombre ?? '', proveedor: 'ical' as const }))
}

/** Las cuentas que se enseñan: las que el portal dice que están conectadas y los enlaces iCal, con lo guardado de cada una. */
function cuentas(): CuentaGoogle[] {
  const lista: CuentaViva[] = [
    ...(cuentasVivas ??
      Object.entries(datos.cuentas)
        .filter(([, g]) => g.proveedor !== 'ical')
        .map(([id, g]) => ({ id, name: '', proveedor: g.proveedor ?? ('google' as const) }))),
    ...cuentasIcal()
  ]
  return lista.map((a) => {
    const g = datos.cuentas[a.id] ?? {}
    const calendarios = g.calendarios ?? []
    const principal = calendarios.find((c) => c.principal) ?? calendarios[0]
    return {
      id: a.id,
      proveedor: a.proveedor,
      nombre: g.nombre || a.name || principal?.nombre || (a.proveedor === 'microsoft' ? tr('Cuenta de Microsoft') : a.proveedor === 'ical' ? tr('Calendario iCal') : tr('Cuenta de Google')),
      color: g.color ?? principal?.color ?? COLORES_CUENTA[0],
      calendarios,
      sincronizada: typeof g.sincronizada === 'number' ? g.sincronizada : null,
      error: g.error ?? null
    }
  })
}

export function estadoGoogleCalendario(): EstadoGoogleCalendario {
  const todas = cuentas()
  const ids = new Set(todas.map((a) => a.id))
  const visibles = new Set(todas.flatMap((c) => c.calendarios.filter((k) => k.visible).map((k) => `${c.id}:${k.id}`)))
  return {
    // Sin portal pero con enlaces iCal: se enseñan esos.
    cuentas: cuentasVivas || cuentasIcal().length ? todas : null,
    eventos: sinRepetidos(datos.eventos.filter((e) => ids.has(e.cuenta) && visibles.has(`${e.cuenta}:${e.calendario}`))),
    puedeCrear,
    puedeCrearMicrosoft,
    sincronizando
  }
}

/** El color de cada calendario (por «cuenta:calendario»), para pintar sus eventos. */
export function colorDe(e: Pick<EventoGoogle, 'cuenta' | 'calendario'>): string {
  const c = datos.cuentas[e.cuenta]
  return c?.calendarios?.find((k) => k.id === e.calendario)?.color ?? c?.color ?? COLORES_CUENTA[0]
}

/** Conserva el color y la casilla que se eligieron aquí para los calendarios que ya estaban. */
function conLoElegido(antes: CalendarioGoogle[] | undefined, nuevos: CalendarioGoogle[]): CalendarioGoogle[] {
  const viejos = new Map((antes ?? []).map((c) => [c.id, c]))
  return nuevos.map((c) => {
    const viejo = viejos.get(c.id)
    return viejo ? { ...c, color: viejo.color, visible: viejo.visible } : c
  })
}

async function traerCuenta(p: PortalCalendario | null, a: CuentaViva, now: number): Promise<void> {
  const g = (datos.cuentas[a.id] ??= {})
  g.proveedor = a.proveedor
  try {
    if (a.proveedor === 'microsoft') {
      if (!p) return
      await traerMicrosoft(p, a.id, now)
    } else if (a.proveedor === 'ical') await traerIcal(a.id, now)
    else if (p) await traerGoogle(p, a.id, now)
    else return
    g.sincronizada = now
    delete g.error
  } catch (e) {
    g.error = e instanceof Error ? e.message.slice(0, 300) : String(e)
  }
}

async function traerGoogle(p: PortalCalendario, id: string, now: number): Promise<void> {
  const g = (datos.cuentas[id] ??= {})
  // Primero sus calendarios (el principal, Cumpleaños, Festivos…), conservando el color y la casilla que se eligieron aquí.
  const lista = leerCalendariosGoogle(await p.execute('GOOGLECALENDAR_LIST_CALENDARS', id, {})).calendarios.slice(0, MAX_CALENDARIOS)
  const calendarios = lista.length ? lista : [{ id: 'primary', nombre: g.nombre || tr('Cuenta de Google'), color: colorLibre(Object.values(datos.cuentas).map((x) => x.color ?? '')), visible: true, principal: true }]
  g.calendarios = conLoElegido(g.calendarios, calendarios)
  {
    const principal = g.calendarios.find((c) => c.principal)
    // En el principal de Google, el nombre es el correo de la cuenta.
    if (principal && !g.nombre) g.nombre = principal.nombre
    g.color ??= principal?.color ?? g.calendarios[0]?.color
    const desde = new Date(now - DIAS_ATRAS * 86_400_000).toISOString()
    const hasta = new Date(now + DIAS_ADELANTE * 86_400_000).toISOString()
    const eventos: EventoGoogle[] = []
    for (const cal of g.calendarios) {
      let pagina: string | null = null
      for (let i = 0; i < MAX_PAGINAS; i++) {
        const out = leerListaGoogle(
          id,
          cal.id,
          await p.execute('GOOGLECALENDAR_EVENTS_LIST', id, {
            calendarId: cal.id,
            timeMin: desde,
            timeMax: hasta,
            singleEvents: true,
            orderBy: 'startTime',
            maxResults: 250,
            ...(pagina ? { pageToken: pagina } : {})
          })
        )
        eventos.push(...out.eventos)
        pagina = out.siguiente
        if (!pagina || eventos.length >= MAX_EVENTOS_CUENTA) break
      }
    }
    datos.eventos = [...datos.eventos.filter((e) => e.cuenta !== id), ...eventos.slice(0, MAX_EVENTOS_CUENTA)]
  }
}

/** Outlook / Microsoft 365: sus calendarios y, de cada uno, lo que pasa del mes pasado a seis meses vista. */
async function traerMicrosoft(p: PortalCalendario, id: string, now: number): Promise<void> {
  const g = (datos.cuentas[id] ??= {})
  const lista = leerCalendariosOutlook(await p.execute('OUTLOOK_LIST_CALENDARS', id, {})).slice(0, MAX_CALENDARIOS)
  const calendarios = lista.length ? lista : [{ id: '', nombre: g.nombre || tr('Cuenta de Microsoft'), color: colorLibre(Object.values(datos.cuentas).map((x) => x.color ?? '')), visible: true, principal: true }]
  g.calendarios = conLoElegido(g.calendarios, calendarios)
  const principal = g.calendarios.find((c) => c.principal)
  g.color ??= principal?.color ?? g.calendarios[0]?.color
  const desde = new Date(now - DIAS_ATRAS * 86_400_000).toISOString().slice(0, 19)
  const hasta = new Date(now + DIAS_ADELANTE * 86_400_000).toISOString().slice(0, 19)
  const eventos: EventoGoogle[] = []
  for (const cal of g.calendarios) {
    const base = { start_datetime: desde, end_datetime: hasta, ...(cal.id && !cal.principal ? { calendar_id: cal.id } : {}) }
    // Con «top» trae más de una vez; si esta versión de la herramienta no lo admite, sin él.
    const leer = (): Promise<unknown> => p.execute('OUTLOOK_GET_CALENDAR_VIEW', id, { ...base, top: 500 }).catch(() => p.execute('OUTLOOK_GET_CALENDAR_VIEW', id, base))
    // Si falla uno que no es el principal (Festivos, uno compartido), los demás siguen.
    const data = cal.principal || !cal.id ? await leer() : await leer().catch(() => null)
    if (data == null) continue
    eventos.push(...leerListaOutlook(id, cal.id, data).eventos)
    if (eventos.length >= MAX_EVENTOS_CUENTA) break
  }
  datos.eventos = [...datos.eventos.filter((e) => e.cuenta !== id), ...eventos.slice(0, MAX_EVENTOS_CUENTA)]
}

/** Descarga un .ics: solo https, de servidores públicos (ni la red de casa ni la de la nube), con tope de tamaño. */
let descargar = async (url: string): Promise<string> => {
  let actual = url
  for (let saltos = 0; saltos < 4; saltos++) {
    const u = new URL(actual)
    if (u.protocol !== 'https:' || !webApiHostOk(u.hostname)) throw new Error(tr('Ese enlace no es de un calendario público.'))
    const ips = (await lookup(u.hostname, { all: true })).map((x) => x.address)
    if (!ips.length || !ips.every(isPublicIp)) throw new Error(tr('Ese enlace no es de un calendario público.'))
    const r = await fetch(actual, { redirect: 'manual', signal: AbortSignal.timeout(30_000), headers: { accept: 'text/calendar, text/plain, */*' } })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      actual = new URL(r.headers.get('location')!, actual).toString()
      continue
    }
    if (!r.ok) throw new Error(tr('El calendario respondió {codigo}.', { codigo: String(r.status) }))
    const largo = Number(r.headers.get('content-length') ?? 0)
    if (largo > MAX_BYTES_ICAL) throw new Error(tr('Ese calendario es demasiado grande.'))
    const texto = await r.text()
    if (texto.length > MAX_BYTES_ICAL) throw new Error(tr('Ese calendario es demasiado grande.'))
    if (!/BEGIN:VCALENDAR/i.test(texto.slice(0, 2000))) throw new Error(tr('Ese enlace no es un calendario iCal (.ics).'))
    return texto
  }
  throw new Error(tr('Ese enlace no es de un calendario público.'))
}

/** Para las pruebas: descargar sin red. */
export function descargarIcalPara(f: (url: string) => Promise<string>): void {
  descargar = f
}

async function traerIcal(id: string, now: number): Promise<void> {
  const g = datos.cuentas[id]
  if (!g?.url) return
  const cal = leerIcal(await descargar(g.url), now - DIAS_ATRAS * 86_400_000, now + DIAS_ADELANTE * 86_400_000, MAX_EVENTOS_CUENTA)
  if (cal.nombre && !g.nombre) g.nombre = cal.nombre
  const color = g.calendarios?.[0]?.color ?? g.color ?? cal.color ?? colorLibre(Object.values(datos.cuentas).map((x) => x.color ?? ''))
  g.color ??= color
  g.calendarios = conLoElegido(g.calendarios, [{ id: 'ical', nombre: g.nombre || cal.nombre || tr('Calendario iCal'), color, visible: true, principal: true }])
  const eventos: EventoGoogle[] = cal.eventos.map((e) => ({
    id: `${id}:ical:${e.uid}`,
    cuenta: id,
    calendario: 'ical',
    googleId: e.uid,
    titulo: e.titulo || tr('Sin título'),
    at: e.at,
    ...(e.fin ? { fin: e.fin } : {}),
    ...(e.todoElDia ? { todoElDia: true } : {}),
    ...(e.texto ? { texto: e.texto } : {}),
    ...(e.ubicacion ? { ubicacion: e.ubicacion } : {}),
    ...(e.enlace ? { enlace: e.enlace } : {})
  }))
  datos.eventos = [...datos.eventos.filter((e) => e.cuenta !== id), ...eventos]
}

/** Añade un calendario por su enlace iCal y lo trae ya. */
export async function anadirIcal(url: unknown, nombre?: unknown): Promise<EstadoGoogleCalendario> {
  const u = urlIcal(url)
  if (!u) throw new Error(tr('Pega un enlace iCal que empiece por https:// o webcal://.'))
  if (Object.values(datos.cuentas).some((g) => g.url === u)) throw new Error(tr('Ese calendario ya está añadido.'))
  if (cuentasIcal().length >= MAX_ICAL) throw new Error(tr('Ya tienes {n} calendarios por enlace: quita uno para añadir otro.', { n: String(MAX_ICAL) }))
  const id = `ical-${randomBytes(6).toString('hex')}`
  const n = typeof nombre === 'string' ? nombre.trim().slice(0, 80) : ''
  datos.cuentas[id] = { proveedor: 'ical', url: u, ...(n ? { nombre: n } : {}) }
  await traerCuenta(null, { id, name: n, proveedor: 'ical' }, Date.now())
  const g = datos.cuentas[id]!
  if (!g.sincronizada) {
    // No se pudo leer: no se queda a medias.
    const motivo = g.error ?? tr('No se pudo leer ese calendario.')
    delete datos.cuentas[id]
    datos.eventos = datos.eventos.filter((e) => e.cuenta !== id)
    throw new Error(motivo)
  }
  cambiado()
  return estadoGoogleCalendario()
}

/** Quita un calendario por enlace (los de Google y Microsoft se quitan en Apps conectadas). */
export function quitarIcal(cuenta: unknown): EstadoGoogleCalendario {
  const g = typeof cuenta === 'string' ? datos.cuentas[cuenta] : undefined
  if (!g || g.proveedor !== 'ical') throw new Error(tr('Calendario no válido'))
  delete datos.cuentas[cuenta as string]
  datos.eventos = datos.eventos.filter((e) => e.cuenta !== cuenta)
  cambiado()
  return estadoGoogleCalendario()
}

/** De qué proveedor es una cuenta guardada. */
export function proveedorDe(cuenta: unknown): ProveedorCalendario | null {
  const g = typeof cuenta === 'string' ? datos.cuentas[cuenta] : undefined
  return g ? (g.proveedor ?? 'google') : null
}

/**
 * Al abrir el Calendario: los enlaces iCal con más de una hora se traen otra vez. Solo ellos, porque se descargan
 * directamente; Google y Outlook gastan acciones de Apps conectadas, y esos esperan a su día o a «Sincronizar ahora».
 */
export async function refrescarEnlaces(now = Date.now()): Promise<EstadoGoogleCalendario> {
  const viejos = cuentasIcal().filter((a) => vaAtrasada(datos.cuentas[a.id]?.sincronizada ?? null, now))
  if (sincronizando || !viejos.length) return estadoGoogleCalendario()
  sincronizando = true
  avisar(estadoGoogleCalendario())
  try {
    for (const a of viejos) await traerCuenta(null, a, now)
  } finally {
    sincronizando = false
    cambiado()
  }
  return estadoGoogleCalendario()
}

/**
 * Pone al día las cuentas: pregunta al portal cuáles hay (una nueva se trae al momento) y trae las que llevan más de
 * un día sin traerse (`todas`: también las demás, el botón «Sincronizar ahora»).
 */
export async function sincronizarGoogleCalendario(opts: { todas?: boolean; comprobar?: boolean; now?: number } = {}): Promise<EstadoGoogleCalendario> {
  const p = portal
  if (sincronizando) return estadoGoogleCalendario()
  sincronizando = true
  avisar(estadoGoogleCalendario())
  try {
    if (!p) {
      const now = opts.now ?? Date.now()
      for (const a of cuentasIcal()) if (opts.todas || tocaSincronizar(datos.cuentas[a.id]?.sincronizada ?? null, now)) await traerCuenta(null, a, now)
      return estadoGoogleCalendario()
    }
    // Google pregunta a Composio si hace falta; Microsoft, ya con lo que se acaba de preguntar.
    const vivas = await p.accounts(SLUG, opts.comprobar === true).catch(() => null)
    const ms = vivas ? await p.accounts(SLUG_PROVEEDOR.microsoft, false).catch(() => null) : null
    if (vivas && ms) {
      cuentasVivas = [...vivas.accounts.map((a) => ({ ...a, proveedor: 'google' as const })), ...ms.accounts.map((a) => ({ ...a, proveedor: 'microsoft' as const }))]
      puedeCrear = vivas.canAct
      puedeCrearMicrosoft = ms.canAct
      // Una cuenta que se quitó en Google, Microsoft o en Conectores: fuera también sus eventos. Los iCal se quedan.
      const ids = new Set([...cuentasVivas.map((a) => a.id), ...cuentasIcal().map((a) => a.id)])
      for (const id of Object.keys(datos.cuentas)) if (!ids.has(id)) delete datos.cuentas[id]
      datos.eventos = datos.eventos.filter((e) => ids.has(e.cuenta))
    }
    const now = opts.now ?? Date.now()
    for (const a of [...(cuentasVivas ?? []), ...cuentasIcal()]) {
      if (opts.todas || tocaSincronizar(datos.cuentas[a.id]?.sincronizada ?? null, now)) await traerCuenta(p, a, now)
    }
  } finally {
    sincronizando = false
    cambiado()
  }
  return estadoGoogleCalendario()
}

/** Cambia el color de una cuenta (todos sus calendarios que llevaban el suyo) o de uno de sus calendarios. */
export function colorGoogleCalendario(cuenta: unknown, calendario: unknown, color: unknown): EstadoGoogleCalendario {
  const c = colorValido(color)
  const g = typeof cuenta === 'string' ? datos.cuentas[cuenta] : undefined
  if (!c || !g) throw new Error(tr('Color no válido'))
  if (typeof calendario === 'string' && calendario) {
    const k = g.calendarios?.find((x) => x.id === calendario)
    if (!k) throw new Error(tr('Color no válido'))
    k.color = c
    if (k.principal) g.color = c
  } else {
    for (const k of g.calendarios ?? []) if (k.principal || k.color === g.color) k.color = c
    g.color = c
  }
  cambiado()
  return estadoGoogleCalendario()
}

/** Enseña u oculta un calendario de una cuenta (la casilla de «Mis calendarios»). */
export function verCalendarioGoogle(cuenta: unknown, calendario: unknown, visible: unknown): EstadoGoogleCalendario {
  const k = typeof cuenta === 'string' ? datos.cuentas[cuenta]?.calendarios?.find((x) => x.id === calendario) : undefined
  if (!k || typeof visible !== 'boolean') throw new Error(tr('Calendario no válido'))
  k.visible = visible
  cambiado()
  return estadoGoogleCalendario()
}

/**
 * Crea un evento en el calendario principal de esa cuenta (Google u Outlook) y lo añade ya a kywai (sin esperar a la
 * próxima vuelta). Los calendarios por enlace iCal solo se leen.
 */
export async function crearEventoGoogle(input: NuevoEventoGoogle, zona: string | null): Promise<EventoGoogle> {
  const p = portal
  if (!p) throw new Error(tr('Primero conecta tus apps (Ajustes → Conectores).'))
  const cuenta = cuentas().find((c) => c.id === input.cuenta)
  if (!cuenta) throw new Error(tr('Esa cuenta de calendario ya no está conectada.'))
  if (cuenta.proveedor === 'ical') throw new Error(tr('Los calendarios por enlace iCal solo se leen: crea el evento en otra cuenta.'))
  const titulo = String(input.titulo ?? '').trim().slice(0, 140)
  if (!titulo || !Number.isFinite(input.at)) throw new Error(tr('Evento no válido'))
  const minutos = Math.min(24 * 60, Math.max(5, Math.round(input.minutos ?? 60)))
  const texto = typeof input.texto === 'string' ? input.texto.trim().slice(0, 2000) : ''
  if (cuenta.proveedor === 'microsoft') {
    const data = await p.execute('OUTLOOK_CALENDAR_CREATE_EVENT', cuenta.id, {
      subject: titulo,
      // En UTC: así no depende de cómo llame Windows a cada zona.
      start_datetime: fechaUtc(input.at),
      end_datetime: fechaUtc(input.at + minutos * 60_000),
      time_zone: 'UTC',
      ...(texto ? { body: texto } : {})
    })
    return anadirCreado(cuenta, idEventoCreado(data), titulo, input.at, minutos, texto)
  }
  const data = await p.execute('GOOGLECALENDAR_CREATE_EVENT', cuenta.id, {
    calendar_id: 'primary',
    summary: titulo,
    start_datetime: fechaLocal(input.at),
    event_duration_hour: Math.floor(minutos / 60),
    event_duration_minutes: minutos % 60,
    ...(zona ? { timezone: zona } : {}),
    ...(texto ? { description: texto } : {}),
    // Sin avisos a invitados ni videollamada: es un evento tuyo.
    send_updates: 'none',
    create_meeting_room: false
  })
  return anadirCreado(cuenta, idEventoCreado(data), titulo, input.at, minutos, texto)
}

function anadirCreado(cuenta: CuentaGoogle, id: string, titulo: string, at: number, minutos: number, texto: string): EventoGoogle {
  const googleId = id || `kywai-${Date.now()}`
  const principal = cuenta.calendarios.find((c) => c.principal)?.id ?? (cuenta.proveedor === 'microsoft' ? '' : 'primary')
  const evento: EventoGoogle = {
    id: `${cuenta.id}:${principal}:${googleId}`,
    cuenta: cuenta.id,
    calendario: principal,
    googleId,
    titulo,
    at,
    fin: at + minutos * 60_000,
    ...(texto ? { texto } : {})
  }
  datos.eventos = [...datos.eventos.filter((e) => e.id !== evento.id), evento]
  cambiado()
  return evento
}

export function initGoogleCalendario(opts: { workspaceRoot: string; portal: PortalCalendario; avisar: (e: EstadoGoogleCalendario) => void; firstCheckMs?: number }): void {
  stopGoogleCalendario()
  archivo = join(opts.workspaceRoot, 'google-calendar.json')
  datos = leer()
  portal = opts.portal
  avisar = opts.avisar
  const vuelta = (): void => void (enReposo() || sincronizarGoogleCalendario().catch(() => undefined))
  timer = setInterval(vuelta, TICK_MS)
  timer.unref?.()
  const first = setTimeout(vuelta, opts.firstCheckMs ?? 20_000)
  first.unref?.()
}

export function stopGoogleCalendario(): void {
  if (timer) clearInterval(timer)
  timer = null
  cuentasVivas = null
  sincronizando = false
}
