// El calendario de la Interfaz Remolino (en prueba, 3 dic 2026: «un calendario que se vincule con todo lo que tenga
// que ver con fechas»). Junta en un solo mes lo que la app ya sabe con fecha: las rutinas (lo que pasó y lo que toca), las
// avisos de «Te necesita» y las notas y recordatorios (tuyos y de los agentes). Cada cosa lleva a su sitio al pulsarla.
// Los colores son los de las gotas del logo. Las tareas del equipo no salen una a una (8 dic 2026: «no una tarea»):
// al acabar el día, kywai las junta en una sola nota «Resumen del día» (main/calendario.ts, resumirDias).
import type { InboxItem, Routine } from '@shared/types'
import type { NotaCalendario } from '@shared/calendario'
import type { EventoGoogle } from '@shared/googleCalendario'
import { needsYou } from '@shared/inbox'
import { routineSlots } from '@shared/routines'
import { t } from '@/lib/i18n'

export type TipoEvento = 'clientes' | 'agenda' | 'nota' | 'recordatorio' | 'google'
/** Adónde lleva al pulsarlo: el calendario de rutinas, la lista de tareas, la bandeja «Te necesita» o el chat; las notas y los eventos de Google abren su ficha. */
export type DondeEvento = 'rutinas' | 'tareas' | 'bandeja' | 'chat' | 'nota'
/** Un evento de varios días se pinta en cada uno como una barra: dónde cae este trozo. */
export type ParteEvento = 'solo' | 'inicio' | 'medio' | 'fin'

export interface Evento {
  id: string
  at: number
  titulo: string
  tipo: TipoEvento
  donde: DondeEvento
  /** Ya pasó o ya está hecho (se enseña más suave). */
  hecho?: boolean
  /** Algo salió mal (falló la rutina, la tarea o la publicación). */
  mal?: boolean
  /** Nota o recordatorio del calendario (se puede borrar). */
  nota?: NotaCalendario
  /** Evento de una cuenta de Google Calendar. */
  google?: EventoGoogle
  /** El color de su calendario de Google. */
  color?: string
  /** Todo el día (o varios): se pinta como barra de color, como en Google Calendar. */
  dia?: boolean
  parte?: ParteEvento
  /** La rutina de la que sale (sus repeticiones comparten este id). */
  rutina?: string
}

export interface FuentesCalendario {
  routines: Routine[]
  inbox: InboxItem[]
  notas?: NotaCalendario[]
  /** Eventos de Google Calendar y el color de cada uno (el de su calendario). */
  google?: { eventos: EventoGoogle[]; color: (e: EventoGoogle) => string }
  from: number
  to: number
  now: number
}

const corto = (s: string, n = 60): string => {
  const l = s.replace(/\s+/g, ' ').trim()
  return l.length > n ? `${l.slice(0, n - 1)}…` : l
}

/** Todo lo que tiene fecha entre `from` y `to` (a `to` no se llega), ordenado por hora. */
export function eventosCalendario(f: FuentesCalendario): Evento[] {
  const out: Evento[] = []
  const dentro = (at: number | undefined): at is number => at != null && at >= f.from && at < f.to
  for (const sl of routineSlots(f.routines, f.from, f.to, f.now)) {
    out.push({
      id: `r-${sl.routineId}-${sl.at}`,
      at: sl.at,
      titulo: sl.name,
      tipo: 'agenda',
      donde: 'rutinas',
      rutina: sl.routineId,
      hecho: sl.kind === 'past',
      mal: sl.status === 'failed' || sl.status === 'interrupted'
    })
  }
  for (const i of f.inbox.filter(needsYou)) {
    if (dentro(i.createdAt)) out.push({ id: `i-${i.id}`, at: i.createdAt, titulo: corto(i.title), tipo: 'clientes', donde: 'bandeja' })
  }
  // Las notas que antes se copiaban a mano de Google Calendar ya llegan sincronizadas: no se repiten.
  const deGoogle = new Set((f.google?.eventos ?? []).map((e) => e.googleId))
  for (const e of f.google?.eventos ?? []) out.push(...trozosGoogle(e, f.google!.color(e), f.from, f.to, f.now))
  for (const n of f.notas ?? []) {
    if (!dentro(n.at) || (n.googleId && deGoogle.has(n.googleId))) continue
    out.push({ id: `n-${n.id}`, at: n.at, titulo: n.titulo, tipo: n.tipo, donde: 'nota', nota: n, hecho: (n.tipo === 'recordatorio' || !!n.resumen) && n.at <= f.now })
  }
  // Como en Google Calendar: primero las barras de todo el día, luego por hora.
  return out.sort(ordenCalendario)
}

/**
 * Como en Google Calendar: primero las barras de todo el día (la que empezó antes y la más larga arriba, para que una
 * barra de varios días siga a la misma altura cada día), luego por hora.
 */
export function ordenCalendario(a: Evento, b: Evento): number {
  const largo = (e: Evento): number => (e.google?.fin ?? e.at) - (e.google?.at ?? e.at)
  return (
    Number(!!b.dia) - Number(!!a.dia) ||
    (a.dia && b.dia ? (a.google?.at ?? a.at) - (b.google?.at ?? b.at) || largo(b) - largo(a) : a.at - b.at) ||
    a.titulo.localeCompare(b.titulo)
  )
}

/**
 * Lo de «Próximo» (Inicio y la columna del Calendario): lo que viene, por cercanía y cada cosa una sola vez. De una
 * rutina solo cuenta su próxima vez (una semanal llenaba la lista con sus tres domingos siguientes), y lo que llega a la
 * vez por dos fuentes con el mismo nombre no se repite.
 */
export function proximosEventos(eventos: Evento[], desde: number, max: number): Evento[] {
  const vistos = new Set<string>()
  const out: Evento[] = []
  for (const e of [...eventos].sort((a, b) => a.at - b.at)) {
    if (out.length >= max) break
    if (e.at < desde || e.hecho) continue
    const claves = [`${e.titulo.replace(/\s+/g, ' ').trim().toLowerCase()}|${e.at}`]
    if (e.rutina) claves.push(`rutina|${e.rutina}`)
    const repetido = claves.some((c) => vistos.has(c))
    for (const c of claves) vistos.add(c)
    if (!repetido) out.push(e)
  }
  return out
}

const inicioDia = (ms: number): number => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
const diaSiguiente = (ms: number): number => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime()
}

/**
 * Un evento de Google en la rejilla. Uno con hora sale en su día (punto + hora + nombre). Uno de todo el día, o con
 * hora pero de 24 h o más, sale como barra en cada día que ocupa (en Google, el fin de un día entero es el día siguiente).
 */
export function trozosGoogle(e: EventoGoogle, color: string, from: number, to: number, now: number): Evento[] {
  const fin = e.fin ?? (e.todoElDia ? diaSiguiente(e.at) : e.at)
  const base = { titulo: e.titulo, tipo: 'google' as const, donde: 'nota' as const, google: e, color, hecho: fin <= now }
  if (!e.todoElDia && fin - e.at < 86_400_000) {
    return e.at >= from && e.at < to ? [{ ...base, id: `g-${e.id}`, at: e.at }] : []
  }
  const out: Evento[] = []
  const primero = inicioDia(e.at)
  for (let d = primero, i = 0; d < fin && i < 62; d = diaSiguiente(d), i++) {
    if (d < from || d >= to) continue
    const ultimo = diaSiguiente(d) >= fin
    const parte: ParteEvento = d === primero ? (ultimo ? 'solo' : 'inicio') : ultimo ? 'fin' : 'medio'
    out.push({ ...base, id: `g-${e.id}-${d}`, at: d === primero ? e.at : d, dia: true, parte })
  }
  return out
}

/** Lo de ejemplo del modo Demo, alrededor de hoy (sin motor no hay agenda de verdad). */
export function eventosEjemplo(now: number): Evento[] {
  const dia = new Date(now)
  const a = (dias: number, h: number, m = 0): number => new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + dias, h, m).getTime()
  return [
    { id: 'd-correo', at: Math.min(now, a(0, 9, 40)), titulo: t('Correo de Cafetería Luna'), tipo: 'clientes', donde: 'chat' },
    { id: 'd-reunion', at: now + 2 * 3_600_000, titulo: t('Reunión con Clínica Dental Sol'), tipo: 'clientes', donde: 'chat' },
    { id: 'd-informe', at: a(3, 8), titulo: t('Informe semanal de ventas'), tipo: 'agenda', donde: 'rutinas' },
    { id: 'd-propuesta', at: a(4, 12), titulo: t('Entregar la propuesta de enero'), tipo: 'agenda', donde: 'tareas' },
    { id: 'd-ayer', at: a(-1, 17), titulo: t('Calendario de la semana aprobado'), tipo: 'agenda', donde: 'tareas', hecho: true }
  ]
}
