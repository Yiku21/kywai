// El «Resumen de mañana»: mira cada minuto si toca y deja un solo aviso en «Te necesita», como el del turno de noche. Lo
// escribe kywai con lo que ya tiene apuntado (tareas, avisos y gasto): no llama a ningún modelo ni gasta cuota.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { pideRespuesta } from '@shared/equipoProyecto'
import { tl, type Msg } from '@shared/i18n'
import { relojEn, tocaResumen, type AjustesDeResumen } from '@shared/resumenManana'
import { shortTokens, type TodayUsage } from '@shared/todayUsage'
import type { InboxItem, InboxKind, Task } from '@shared/types'
import type { InboxInput } from './inbox'
import { enReposo } from './reposo'

export const CLAVE_RESUMEN = 'resumen-manana:'
const DIA_MS = 86_400_000
/** Lo más atrás que mira si kywai estuvo días cerrado. */
const MAX_ATRAS_MS = 7 * DIA_MS
const NOMBRADAS = 4
/** Avisos de algo que se quedó a medias: van en «Bloqueado» y no en «Espera tu decisión». */
const BLOQUEOS: readonly InboxKind[] = ['failed', 'blocked', 'verify-failed', 'paused', 'budget', 'stalled', 'conflict']

export interface DatosDeResumen {
  tareas: { projectName: string; task: Task }[]
  inbox: InboxItem[]
  /** Notas de agentes que esperan que las compartas. */
  notas: number
  gasto: TodayUsage
}

const corta = (s: string): string => {
  const x = s.replace(/\s+/g, ' ').trim()
  return x.length > 90 ? `${x.slice(0, 89).trimEnd()}…` : x
}

export function escribirResumen(d: DatosDeResumen, dia: string): InboxInput {
  const hechas = d.tareas.filter((x) => x.task.status === 'done').sort((a, b) => (b.task.finishedAt ?? 0) - (a.task.finishedAt ?? 0))
  const abiertos = d.inbox.filter(pideRespuesta)
  const bloqueos = abiertos.filter((i) => BLOQUEOS.includes(i.kind))
  const conAviso = new Set(abiertos.map((i) => i.taskId).filter(Boolean))
  // Una tarea que falló y ya no tiene aviso también se quedó sin hacer.
  const falladas = d.tareas.filter((x) => x.task.status === 'failed' && !conAviso.has(x.task.id))
  const decisiones = abiertos.filter((i) => !BLOQUEOS.includes(i.kind))
  const paradas = [...bloqueos.map((i) => i.title), ...falladas.map((x) => `${x.projectName}: ${x.task.title}`)]
  const detail: (string | Msg)[] = []
  const lista = (titulo: Msg, filas: string[], marca: string): void => {
    if (!filas.length) return
    detail.push(titulo, ...filas.slice(0, NOMBRADAS).map((f) => `${marca} ${corta(f)}`))
    if (filas.length > NOMBRADAS) detail.push(tl('Y {n} más.', { n: filas.length - NOMBRADAS }))
  }
  lista(tl('Hecho ({n}):', { n: hechas.length }), hechas.map((x) => `${x.projectName}: ${x.task.title}`), '✓')
  lista(tl('Bloqueado ({n}):', { n: paradas.length }), paradas, '✗')
  lista(tl('Espera tu decisión ({n}):', { n: decisiones.length }), decisiones.map((i) => i.title), '…')
  if (d.notas) detail.push(tl('Notas de agentes por compartir: {n}. Están en Memoria.', { n: d.notas }))
  if (!detail.length) detail.push(tl('Sin novedades: nadie trabajó y nada te espera.'))
  if (d.gasto.calls) {
    const tokens = shortTokens(d.gasto.tokens)
    const usd = d.gasto.usd.toFixed(2)
    detail.push(d.gasto.approx ? tl('Gasto: {tokens} tokens, al menos {usd} $ a precio de API.', { tokens, usd }) : tl('Gasto: {tokens} tokens, {usd} $ a precio de API.', { tokens, usd }))
  } else detail.push(tl('Gasto: nada.'))
  return {
    kind: 'message',
    key: `${CLAVE_RESUMEN}${dia}`,
    title: tl('Resumen de mañana. Hecho: {a} · Bloqueado: {b} · Por decidir: {c}', { a: hechas.length, b: paradas.length, c: decisiones.length }),
    detail,
    actions: [{ id: 'dismiss', label: tl('Entendido') }]
  }
}

export interface ResumenDeps {
  ajustes(): AjustesDeResumen | null
  datos(desde: number, now: number): DatosDeResumen
  avisar(input: InboxInput): void
}

interface Estado {
  /** El último día que salió, en la zona de la persona. */
  dia?: string
  at?: number
}

export class ResumenManana {
  private estado: Estado = {}
  private reloj: NodeJS.Timeout | null = null

  constructor(
    private readonly archivo: string,
    private readonly deps: ResumenDeps
  ) {
    try {
      const e = JSON.parse(readFileSync(archivo, 'utf8')) as Estado | null
      if (e && typeof e === 'object') this.estado = { ...(typeof e.dia === 'string' ? { dia: e.dia } : {}), ...(typeof e.at === 'number' ? { at: e.at } : {}) }
    } catch {
      /* aún no ha salido ninguno */
    }
  }

  start(): void {
    this.reloj = setInterval(() => void (enReposo() || this.mirar()), 60_000)
    this.reloj.unref?.()
  }

  stop(): void {
    if (this.reloj) clearInterval(this.reloj)
    this.reloj = null
  }

  /** Se encendió o cambió la hora: si la de hoy ya pasó, el primero sale mañana. */
  cambio(now = Date.now()): void {
    const a = this.deps.ajustes()
    if (!a) return
    const { dia, hora } = relojEn(now, a.zona)
    if (hora >= a.hora) this.guardar({ ...this.estado, dia })
  }

  mirar(now = Date.now()): boolean {
    const a = this.deps.ajustes()
    if (!a || !tocaResumen(a, this.estado.dia, now)) return false
    const { dia } = relojEn(now, a.zona)
    this.sacar(dia, now)
    this.guardar({ dia, at: now })
    return true
  }

  /** «Verlo ahora»: el mismo aviso, sin gastar el de hoy ni mover desde cuándo cuenta el siguiente. */
  ahora(now = Date.now()): void {
    this.sacar(`prueba-${now}`, now)
  }

  private sacar(dia: string, now: number): void {
    const desde = Math.max(this.estado.at ?? now - DIA_MS, now - MAX_ATRAS_MS)
    this.deps.avisar(escribirResumen(this.deps.datos(desde, now), dia))
  }

  private guardar(e: Estado): void {
    this.estado = e
    try {
      mkdirSync(dirname(this.archivo), { recursive: true })
      const tmp = `${this.archivo}.tmp`
      writeFileSync(tmp, JSON.stringify(e))
      renameSync(tmp, this.archivo)
    } catch (err) {
      console.warn('[resumen de mañana] no se pudo guardar:', (err as Error).message)
    }
  }
}
