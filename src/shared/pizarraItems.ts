// Pizarras colaborativas: el contenido del lienzo (objetos, marcos, comentarios, votos,
// reacciones y ajustes) y las plantillas. Es la forma «plana» de los datos: lo que la interfaz
// dibuja, lo que leen y escriben los agentes por la API de colab-server, y el reflejo de lo que
// vive en vivo en el documento Yjs (src/renderer/src/lib/pizarraDoc.ts).
//
// El documento en vivo es la única fuente de verdad del contenido (D19/D21); la capa social
// (quién está dentro y con qué permiso) es otra cosa: pizarras.ts.

/** Tipos de objeto del lienzo (los mismos que el modelo del servidor, ver colab-server/model.rs). */
export type PizarraTipo =
  | 'stickyNote'
  | 'text'
  | 'rectangle'
  | 'ellipse'
  | 'rhombus'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'connector'
  | 'image'
  | 'video'
  | 'gif'
  | 'embed'
  | 'file'
  | 'table'
  | 'list'
  | 'swipe'
  | 'freehand'

export const PIZARRA_TIPOS: readonly PizarraTipo[] = [
  'stickyNote',
  'text',
  'rectangle',
  'ellipse',
  'rhombus',
  'triangle',
  'line',
  'arrow',
  'connector',
  'image',
  'video',
  'gif',
  'embed',
  'file',
  'table',
  'list',
  'swipe',
  'freehand'
]

/** Un objeto del lienzo. Posición y tamaño en píxeles de lienzo (espacio infinito). */
export interface PizarraItem {
  id: string
  kind: PizarraTipo
  x: number
  y: number
  w: number
  h: number
  rotation: number
  /** Orden de apilamiento (mayor = encima). */
  z: number
  locked: boolean
  /**
   * Contenido específico por tipo: stickyNote/text { texto, color }; formas { color, texto? };
   * line/arrow { p1, p2, color }; freehand { puntos, color }; image { src (huella), nombre? };
   * list { filas: string[] }; table { celdas: string[][] }.
   */
  data: Record<string, unknown>
  /** uid de quién lo creó (persona o agente). */
  creadoPor: string
  /** Milisegundos. */
  creado: number
  actualizado: number
}

/** Marco / escena: agrupa objetos y da estructura al lienzo. */
export interface PizarraMarco {
  id: string
  nombre: string
  x: number
  y: number
  w: number
  h: number
  orden: number
  /** El color de fondo del marco (como en Miro); sin él, el gris de siempre (colorMarco). */
  color?: string
}

export interface PizarraRespuesta {
  autor: string
  texto: string
  /** Milisegundos. */
  creado: number
}

/** Un comentario fijado a un punto del lienzo o a un objeto, con hilo. */
export interface PizarraComentario {
  id: string
  /** Objeto al que se refiere ('' si es a un punto del lienzo). */
  objeto: string
  x: number
  y: number
  autor: string
  texto: string
  /** Milisegundos. */
  creado: number
  resuelto: boolean
  respuestas: PizarraRespuesta[]
}

/** Un voto sobre un objeto (tipo votación de Miro: puntos o emoji). */
export interface PizarraVoto {
  objeto: string
  uid: string
  /** 'point' o un emoji. */
  tipo: string
}

/** Una reacción (emoji) sobre un objeto. */
export interface PizarraReaccion {
  objeto: string
  uid: string
  emoji: string
}

/** Ajustes de la pizarra que se sincronizan en vivo (el zoom es de la vista de cada uno). */
export interface PizarraAjustes {
  /** Color de fondo ('' = el por defecto). */
  fondo: string
  /** Mostrar retícula. */
  reticulas: boolean
  /** Cómo se dibuja la retícula. */
  reticulaEstilo: 'puntos' | 'lineas'
  /** El lado de cada cuadro de la retícula, en unidades del lienzo. */
  reticulaTam: number
  /** Que los objetos se peguen a la retícula al moverlos y cambiarlos de tamaño. */
  imantar: boolean
}

/** Los fondos que se ofrecen en los ajustes ('' = el por defecto). */
export const PIZARRA_FONDOS: ReadonlyArray<{ color: string; nombre: string }> = [
  { color: '', nombre: 'Por defecto' },
  { color: '#ffffff', nombre: 'Blanco' },
  { color: '#f1f5f9', nombre: 'Gris claro' },
  { color: '#fff3bf', nombre: 'Crema' },
  { color: '#dbeafe', nombre: 'Azul claro' },
  { color: '#dcfce7', nombre: 'Verde claro' },
  { color: '#fde4cf', nombre: 'Naranja claro' },
  { color: '#111827', nombre: 'Gris oscuro' },
  { color: '#0f172a', nombre: 'Azul noche' },
  { color: '#000000', nombre: 'Negro' }
]

/** Tamaños de retícula que se ofrecen. */
export const PIZARRA_RETICULA_TAMS: readonly number[] = [20, 40, 80]

/** Alguien conectado ahora (presencia): su cursor, nombre y si es un agente (robot verde). */
export interface PizarraPresencia {
  uid: string
  nombre: string
  color: string
  /** ¿Es un agente de kywai? (cursor con el robot verde). */
  agente: boolean
  /** Posición del cursor en coordenadas de lienzo (null si aún no se ha movido). */
  x: number | null
  y: number | null
  /** Último mensaje (para podar a los que se van). */
  ts: number
}

// ---------- colores y constantes del lienzo ----------

/** Colores de las notas (tonos suaves; sin morado, regla de kywai). */
export const PIZARRA_COLORES_NOTA = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffe8cc', '#ffdeeb'] as const
/** Colores de formas y trazos (los de kywai primero). */
export const PIZARRA_COLORES_FORMA = ['#207efe', '#08ba7d', '#fe7c13', '#111827', '#6b7280'] as const

/** Tamaño por defecto de una nota al crearla. */
export const PIZARRA_NOTA_ANCHO = 220
export const PIZARRA_NOTA_ALTO = 220

// ---------- plantillas ----------

/** Plantillas para crear una pizarra (la app las dibuja al crearse, ver pizarraDoc.ts). */
export interface PizarraPlantilla {
  /** '' = en blanco. */
  id: string
  /** Nombre en español (clave de la traducción; la interfaz lo pasa por t()). */
  nombre: string
}

export const PIZARRA_PLANTILLAS: readonly PizarraPlantilla[] = [
  { id: '', nombre: 'En blanco' },
  { id: 'lluvia', nombre: 'Lluvia de ideas' },
  { id: 'kanban', nombre: 'Tablero kanban' },
  { id: 'retro', nombre: 'Revisión del equipo' },
  { id: 'diagrama', nombre: 'Diagrama' }
]

/** Id nuevo de un objeto (corto, legible en la URL y en la API). */
export function pizarraIdNueva(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID().slice(0, 12)
  } catch {
    /* sin crypto */
  }
  return Math.random().toString(36).slice(2, 14)
}

/** Los ajustes de una pizarra recién creada. */
export const PIZARRA_AJUSTES_BASE: PizarraAjustes = { fondo: '', reticulas: true, reticulaEstilo: 'puntos', reticulaTam: 40, imantar: false }
