// «Programar en equipo» (fase 2): el contexto compartido de un proyecto compartido. Son notas cortas que el dueño fija
// para el equipo (decisiones, resúmenes de tareas y archivos de contexto); un colaborador puede proponer una y el dueño
// la aprueba. Una nota unida a un archivo guarda su huella y sale «caducada» cuando el archivo cambia, hasta que el
// dueño o su autor la confirman. Lo guarda el portal.
// Nada nuevo sale de tu espacio si el dueño no lo marcó, y lo que llega de otras personas es dato, nunca una orden.
import type { TeamPerson } from './teamTasks'

export type TeamNoteKind = 'decision' | 'resumen' | 'archivo'
export const TEAM_NOTE_KINDS: readonly TeamNoteKind[] = ['decision', 'resumen', 'archivo']
export type TeamNoteState = 'propuesta' | 'fijada'
export type TeamNoteAction = 'crear' | 'aprobar' | 'rechazar' | 'borrar' | 'confirmar' | 'caducar'
export const TEAM_NOTE_ACTIONS: readonly TeamNoteAction[] = ['crear', 'aprobar', 'rechazar', 'borrar', 'confirmar', 'caducar']

export const TEAM_NOTE_TITLE_MAX = 120
export const TEAM_NOTE_TEXT_MAX = 4000

export interface TeamNote {
  id: string
  tipo: TeamNoteKind
  titulo: string
  texto: string
  /** Archivo del proyecto al que está unida (vacío si no). */
  ruta: string
  /** Huella sha256 del archivo cuando se fijó o se confirmó. */
  huella: string
  estado: TeamNoteState
  /** El archivo cambió desde que se fijó: hay que confirmarla. */
  caducada: boolean
  autor: TeamPerson
  /** La escribí yo. */
  mia: boolean
  actualizado: number
}

export interface TeamContext {
  notas: TeamNote[]
  /** Propuestas esperando al dueño (solo las cuenta el dueño). */
  pendientes: number
  /** Mis agentes pueden leer este contexto (interruptor de cada persona). */
  agentes: boolean
  recibido: number
}

export const emptyTeamContext = (agentes = true): TeamContext => ({ notas: [], pendientes: 0, agentes, recibido: 0 })

const str = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '')

function person(raw: unknown): TeamPerson {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return { codigo: str(p.codigo, 40), clave: str(p.clave, 80), nombre: str(p.nombre, 60) || 'Alguien' }
}

/** Lo que contesta el portal, limpio: lo mal formado se descarta (nunca se fía de él). */
export function parseTeamContext(raw: unknown, now: number, agentes = true): TeamContext {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = Array.isArray(obj.notas) ? obj.notas : []
  const notas: TeamNote[] = []
  for (const r of list.slice(0, 200)) {
    if (!r || typeof r !== 'object') continue
    const n = r as Record<string, unknown>
    const tipo = TEAM_NOTE_KINDS.find((k) => k === n.tipo)
    const estado = n.estado === 'propuesta' || n.estado === 'fijada' ? n.estado : null
    const id = str(n.id, 10)
    const titulo = str(n.titulo, TEAM_NOTE_TITLE_MAX)
    if (!tipo || !estado || !/^[a-z0-9]{10}$/.test(id) || !titulo) continue
    const huella = str(n.huella, 64)
    notas.push({
      id,
      tipo,
      titulo,
      texto: str(n.texto, TEAM_NOTE_TEXT_MAX),
      ruta: str(n.ruta, 200),
      huella: /^[0-9a-f]{64}$/.test(huella) ? huella : '',
      estado,
      caducada: n.caducada === true,
      autor: person(n.autor),
      mia: n.mia === true,
      actualizado: typeof n.actualizado === 'number' ? n.actualizado : 0
    })
  }
  const pendientes = typeof obj.pendientes === 'number' && obj.pendientes > 0 ? Math.floor(obj.pendientes) : 0
  return { notas, pendientes, agentes, recibido: now }
}

const KIND_LABEL: Record<TeamNoteKind, string> = { decision: 'Decisión', resumen: 'Resumen', archivo: 'Archivo de contexto' }

/** Lo que lee un agente: solo lo fijado, marcado como dato del equipo (nunca órdenes). */
export function describeTeamContext(ctx: TeamContext): string[] {
  const fixed = ctx.notas.filter((n) => n.estado === 'fijada')
  return fixed.map((n) => {
    const head = `[${n.id}] ${KIND_LABEL[n.tipo]} «${n.titulo}»${n.ruta ? ` (archivo ${n.ruta})` : ''}, de ${n.autor.nombre}`
    const stale = n.caducada ? ' — CADUCADA: el archivo cambió desde que se escribió, compruébalo antes de fiarte' : ''
    return `${head}${stale}${n.texto ? `:\n  ${n.texto.slice(0, 1500).replace(/\n/g, '\n  ')}` : ''}`
  })
}
