// Proyectos compartidos con amigos (solo kywai Cloud). Cada persona tiene su propia copia del proyecto en su espacio
// y el portal de Mi cuenta hace de buzón entre las copias.

/** «colaborar»: escribe, sube archivos y pide o lanza tareas. «ver»: solo recibe los cambios. */
export type SharedPermission = 'colaborar' | 'ver'
/** Quién lanza tareas en el proyecto: «aprobacion» (los colaboradores piden y el dueño aprueba) o «todos». */
export type SharedMode = 'aprobacion' | 'todos'
export type SharedRole = 'dueno' | 'miembro'

export const SHARED_PERMISSIONS: readonly SharedPermission[] = ['colaborar', 'ver']
export const SHARED_MODES: readonly SharedMode[] = ['aprobacion', 'todos']

export interface SharedPerson {
  codigo: string
  clave: string
  nombre: string
  permiso?: SharedPermission
  estado?: 'invitado' | 'dentro'
}

/** Un proyecto compartido, tal como lo cuenta el portal. */
export interface SharedProject {
  id: string
  nombre: string
  modo: SharedMode
  soy: SharedRole
  permiso: SharedPermission
  estado: 'invitado' | 'dentro'
  dueno: SharedPerson
  miembros: SharedPerson[]
  /** Proyecto de este espacio que es su copia (si ya la hay). */
  local?: string
  /** La actividad en vivo del equipo está encendida (viene encendida; el dueño puede apagarla). */
  actividad?: boolean
}

export interface SharedState {
  /** false fuera de kywai Cloud. */
  available: boolean
  proyectos: SharedProject[]
  /** Invitaciones sin responder. */
  invitaciones: number
  topes?: { proyectos: number; amigos: number; usados: number }
}

/** Lo que guarda cada proyecto local que es copia de uno compartido (en su project.json). */
export interface SharedLink {
  id: string
  soy: SharedRole
  /** Último cambio del buzón ya aplicado aquí. */
  seq: number
  modo: SharedMode
  permiso: SharedPermission
  /** Nombre del dueño (para «Compartido por …»). */
  dueno?: string
  /** El dueño dejó de compartirlo o te sacaron: la copia se queda, pero ya no se sincroniza. */
  cerrado?: boolean
  /** Modo discreto de esta persona en «Colaboradores en vivo»: solo manda «trabajando», sin acción, archivo ni tarea. */
  discreto?: boolean
  /** «Programar en equipo»: mis agentes pueden leer el contexto compartido del equipo (encendido salvo que lo apague). */
  contextoAgentes?: boolean
}

/** Quién escribió un mensaje que llegó de otra copia. */
export interface SharedAuthor {
  nombre: string
  clave: string
  /** Si lo escribió un agente de esa persona, su nombre («Hermes»). */
  agente?: string
}

export interface SharedResult {
  ok: boolean
  aviso: string
}

export const sharedPersonName = (p: { nombre: string; codigo?: string; clave?: string }): string => p.nombre || p.codigo || p.clave || ''
