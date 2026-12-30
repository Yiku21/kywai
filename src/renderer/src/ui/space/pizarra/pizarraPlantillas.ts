// Pizarras: las plantillas que se pueden poner en una pizarra ya empezada (como la galería y el «Añadir» de Miro).
// Cada una es un «plano»: objetos y marcos con posiciones relativas; la interfaz los coloca en el centro de lo que se ve.
import type { PizarraItem, PizarraMarco } from '@shared/pizarraItems'
import { PIZARRA_NOTA_ALTO, PIZARRA_NOTA_ANCHO } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cajaDeTodos } from './pizarraSeleccion'

export type NuevoItem = Omit<PizarraItem, 'id' | 'actualizado' | 'z'>
export type NuevoMarco = Omit<PizarraMarco, 'id' | 'orden'>
export interface Plano {
  items: NuevoItem[]
  marcos: NuevoMarco[]
}

export type CategoriaPlantilla = 'reuniones' | 'ideas' | 'estrategia' | 'diagramas' | 'presentaciones' | 'agil'

export interface PlantillaDef {
  id: string
  categoria: CategoriaPlantilla
  /** El texto de cada cosa se pide al construir (para que salga en el idioma de quien la pone). */
  nombre: () => string
  descripcion: () => string
  /** Un emoji para la tarjeta de la galería. */
  icono: string
  construir: (uid: string) => Plano
}

const COL = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffe8cc', '#ffdeeb']
const AZUL = '#207efe'
const VERDE = '#08ba7d'
const NARANJA = '#fe7c13'
const TINTA = '#111827'

const base = (uid: string) => ({ rotation: 0, locked: false, creadoPor: uid, creado: Date.now() })

function nota(uid: string, x: number, y: number, texto: string, color: string): NuevoItem {
  return { ...base(uid), kind: 'stickyNote', x, y, w: PIZARRA_NOTA_ANCHO, h: PIZARRA_NOTA_ALTO, data: { texto, color } }
}
function texto(uid: string, x: number, y: number, w: number, contenido: string, tamano = 20, negrita = true, alinear: 'left' | 'center' = 'left'): NuevoItem {
  return { ...base(uid), kind: 'text', x, y, w, h: Math.round(tamano * 2.2), data: { texto: contenido, color: TINTA, tamano, negrita, alinear } }
}
function forma(uid: string, kind: 'rectangle' | 'ellipse' | 'rhombus' | 'triangle', x: number, y: number, w: number, h: number, color: string, contenido = ''): NuevoItem {
  return { ...base(uid), kind, x, y, w, h, data: { color, ...(contenido ? { texto: contenido } : {}) } }
}
function flecha(uid: string, x1: number, y1: number, x2: number, y2: number): NuevoItem {
  return { ...base(uid), kind: 'arrow', x: x1, y: y1, w: x2 - x1, h: y2 - y1, data: { p1: [0, 0], p2: [x2 - x1, y2 - y1], color: TINTA } }
}
function linea(uid: string, x1: number, y1: number, x2: number, y2: number): NuevoItem {
  return { ...base(uid), kind: 'line', x: x1, y: y1, w: x2 - x1, h: y2 - y1, data: { p1: [0, 0], p2: [x2 - x1, y2 - y1], color: TINTA } }
}
function tabla(uid: string, x: number, y: number, w: number, h: number, celdas: string[][]): NuevoItem {
  return { ...base(uid), kind: 'table', x, y, w, h, data: { celdas } }
}
const marco = (nombre: string, x: number, y: number, w: number, h: number): NuevoMarco => ({ nombre, x, y, w, h })

/** Columnas de marcos con una nota en cada una (kanban, retro, reunión diaria…). */
function columnas(uid: string, nombres: string[], notasPorColumna = 1, ancho = 270): Plano {
  const marcos: NuevoMarco[] = []
  const items: NuevoItem[] = []
  const alto = 40 + notasPorColumna * (PIZARRA_NOTA_ALTO + 24) + 24
  nombres.forEach((n, i) => {
    const x = i * (ancho + 40)
    marcos.push(marco(n, x, 0, ancho, alto))
    for (let j = 0; j < notasPorColumna; j++) items.push(nota(uid, x + (ancho - PIZARRA_NOTA_ANCHO) / 2, 24 + j * (PIZARRA_NOTA_ALTO + 24), '', COL[(i + j) % COL.length]))
  })
  return { items, marcos }
}

/** Una cuadrícula de marcos (matriz, DAFO…). */
function cuadricula(nombres: string[], cols: number, w: number, h: number): Plano {
  return { items: [], marcos: nombres.map((n, i) => marco(n, (i % cols) * (w + 40), Math.floor(i / cols) * (h + 40), w, h)) }
}

export const PLANTILLAS: PlantillaDef[] = [
  {
    id: 'lluvia', categoria: 'ideas', icono: '💡',
    nombre: () => t('Lluvia de ideas'),
    descripcion: () => t('Un título y seis notas en blanco para soltar ideas sin orden.'),
    construir: (uid) => ({
      marcos: [],
      items: [
        texto(uid, 0, -70, 560, t('Lluvia de ideas'), 28),
        ...[0, 1, 2, 3, 4, 5].map((i) => nota(uid, (i % 3) * (PIZARRA_NOTA_ANCHO + 40), Math.floor(i / 3) * (PIZARRA_NOTA_ALTO + 40), '', COL[i % COL.length]))
      ]
    })
  },
  {
    id: 'kanban', categoria: 'agil', icono: '🗂️',
    nombre: () => t('Tablero kanban'),
    descripcion: () => t('Tres columnas (por hacer, en curso y hecho) para mover tareas.'),
    construir: (uid) => columnas(uid, [t('Por hacer'), t('En curso'), t('Hecho')], 2)
  },
  {
    id: 'retro', categoria: 'agil', icono: '🔁',
    nombre: () => t('Retrospectiva'),
    descripcion: () => t('Qué salió bien, qué no y qué mejorar, para cerrar un periodo de trabajo.'),
    construir: (uid) => columnas(uid, [t('Qué salió bien'), t('Qué no salió'), t('A mejorar')], 2)
  },
  {
    id: 'diaria', categoria: 'reuniones', icono: '☀️',
    nombre: () => t('Reunión diaria'),
    descripcion: () => t('Ayer, hoy y bloqueos: la puesta en común rápida del equipo.'),
    construir: (uid) => columnas(uid, [t('Ayer'), t('Hoy'), t('Bloqueos')], 2)
  },
  {
    id: 'procon', categoria: 'reuniones', icono: '⚖️',
    nombre: () => t('Pros y contras'),
    descripcion: () => t('Dos columnas para pesar una decisión.'),
    construir: (uid) => columnas(uid, [t('A favor'), t('En contra')], 3)
  },
  {
    id: 'dafo', categoria: 'estrategia', icono: '🧭',
    nombre: () => t('DAFO'),
    descripcion: () => t('Fortalezas, debilidades, oportunidades y amenazas en cuatro cuadrantes.'),
    construir: (uid) => {
      const p = cuadricula([t('Fortalezas'), t('Debilidades'), t('Oportunidades'), t('Amenazas')], 2, 380, 300)
      p.marcos.forEach((m, i) => p.items.push(nota(uid, m.x + 24, m.y + 24, '', COL[i % COL.length])))
      return p
    }
  },
  {
    id: 'matriz', categoria: 'estrategia', icono: '🔲',
    nombre: () => t('Matriz de prioridades'),
    descripcion: () => t('Urgente e importante en cuatro cuadrantes: hacer ya, planificar, delegar o eliminar.'),
    construir: (uid) => {
      const p = cuadricula([t('Hacer ya'), t('Planificar'), t('Delegar'), t('Eliminar')], 2, 380, 300)
      p.items.push(texto(uid, 0, -50, 380, t('Urgente'), 18, true, 'center'), texto(uid, 420, -50, 380, t('No urgente'), 18, true, 'center'))
      return p
    }
  },
  {
    id: 'viaje', categoria: 'estrategia', icono: '🧭',
    nombre: () => t('Mapa del recorrido del cliente'),
    descripcion: () => t('Las etapas del cliente en columnas y, en filas, qué hace, qué piensa, cómo se siente y qué mejorar.'),
    construir: (uid) => {
      const etapas = [t('Descubrir'), t('Considerar'), t('Comprar'), t('Usar'), t('Recomendar')]
      const filas = [t('Acciones'), t('Pensamientos'), t('Emociones'), t('Oportunidades')]
      const w = PIZARRA_NOTA_ANCHO + 48
      const h = PIZARRA_NOTA_ALTO + 48
      const items: NuevoItem[] = []
      const marcos = etapas.map((e, i) => marco(e, 180 + i * (w + 24), 0, w, filas.length * h + 24))
      filas.forEach((f, j) => {
        items.push(texto(uid, 0, 24 + j * h + PIZARRA_NOTA_ALTO / 2 - 12, 160, f, 16, true, 'left'))
        etapas.forEach((_, i) => items.push(nota(uid, 180 + i * (w + 24) + 24, 24 + j * h, '', COL[j % COL.length])))
      })
      return { items, marcos }
    }
  },
  {
    id: 'empatia', categoria: 'ideas', icono: '🫶',
    nombre: () => t('Mapa de empatía'),
    descripcion: () => t('Qué dice, piensa, hace y siente la persona para la que diseñas.'),
    construir: (uid) => {
      const p = cuadricula([t('Dice'), t('Piensa'), t('Hace'), t('Siente')], 2, 380, 300)
      p.marcos.forEach((m, i) => p.items.push(nota(uid, m.x + 24, m.y + 24, '', COL[i % COL.length])))
      p.items.push(texto(uid, 0, -60, 800, t('Mapa de empatía'), 26, true, 'center'))
      return p
    }
  },
  {
    id: 'linea', categoria: 'estrategia', icono: '📅',
    nombre: () => t('Línea de tiempo'),
    descripcion: () => t('Cinco hitos en una línea, con su fecha debajo.'),
    construir: (uid) => {
      const items: NuevoItem[] = [linea(uid, 0, 90, 900, 90)]
      for (let i = 0; i < 5; i++) {
        const x = i * 200 + 20
        items.push(forma(uid, 'ellipse', x + 70, 78, 24, 24, i % 2 ? VERDE : AZUL))
        items.push(texto(uid, x, i % 2 ? 110 : 20, 164, t('Hito {n}', { n: i + 1 }), 16, true, 'center'))
        items.push(texto(uid, x, i % 2 ? 142 : 50, 164, t('Fecha'), 13, false, 'center'))
      }
      return { items, marcos: [] }
    }
  },
  {
    id: 'diagrama', categoria: 'diagramas', icono: '🔀',
    nombre: () => t('Diagrama de flujo'),
    descripcion: () => t('Inicio, proceso, decisión y fin, ya unidos con flechas.'),
    construir: (uid) => ({
      marcos: [],
      items: [
        forma(uid, 'ellipse', 0, 20, 160, 80, VERDE, t('Inicio')),
        flecha(uid, 170, 60, 250, 60),
        forma(uid, 'rectangle', 260, 15, 200, 90, AZUL, t('Proceso')),
        flecha(uid, 470, 60, 550, 60),
        forma(uid, 'rhombus', 560, -5, 200, 130, NARANJA, t('¿Decisión?')),
        flecha(uid, 770, 60, 850, 60),
        texto(uid, 770, 24, 80, t('Sí'), 14, true, 'center'),
        forma(uid, 'ellipse', 860, 20, 160, 80, '#d64545', t('Fin')),
        flecha(uid, 660, 135, 660, 215),
        texto(uid, 670, 155, 60, t('No'), 14, true),
        forma(uid, 'rectangle', 560, 225, 200, 90, AZUL, t('Proceso'))
      ]
    })
  },
  {
    id: 'mapa', categoria: 'diagramas', icono: '🧠',
    nombre: () => t('Mapa mental'),
    descripcion: () => t('Una idea central con cuatro ramas para abrir temas.'),
    construir: (uid) => ({
      marcos: [],
      items: [
        linea(uid, 220, 100, 60, 0),
        linea(uid, 220, 100, 60, 200),
        linea(uid, 220, 100, 420, 0),
        linea(uid, 220, 100, 420, 200),
        forma(uid, 'ellipse', 120, 60, 200, 80, AZUL, t('Idea central')),
        forma(uid, 'ellipse', -80, -40, 160, 70, VERDE, t('Rama {n}', { n: 1 })),
        forma(uid, 'ellipse', -80, 170, 160, 70, NARANJA, t('Rama {n}', { n: 2 })),
        forma(uid, 'ellipse', 380, -40, 160, 70, VERDE, t('Rama {n}', { n: 3 })),
        forma(uid, 'ellipse', 380, 170, 160, 70, NARANJA, t('Rama {n}', { n: 4 }))
      ]
    })
  },
  {
    id: 'tabla', categoria: 'estrategia', icono: '▦',
    nombre: () => t('Tabla'),
    descripcion: () => t('Una tabla de cuatro columnas y cuatro filas que se edita con doble clic.'),
    construir: (uid) => ({
      marcos: [],
      items: [
        tabla(uid, 0, 0, 640, 200, [
          [1, 2, 3, 4].map((n) => t('Columna {n}', { n })),
          ['', '', '', ''],
          ['', '', '', ''],
          ['', '', '', '']
        ])
      ]
    })
  },
  {
    id: 'documento', categoria: 'presentaciones', icono: '📝',
    nombre: () => t('Documento'),
    descripcion: () => t('Un título y un bloque de texto grande para escribir.'),
    construir: (uid) => ({
      marcos: [],
      items: [
        texto(uid, 0, 0, 640, t('Título del documento'), 32),
        { ...base(uid), kind: 'text', x: 0, y: 70, w: 640, h: 260, data: { texto: t('Escribe aquí tu texto…'), color: '#374151', tamano: 16, negrita: false, alinear: 'left' } }
      ]
    })
  },
  {
    id: 'diapositivas', categoria: 'presentaciones', icono: '🖼️',
    nombre: () => t('Diapositivas'),
    descripcion: () => t('Tres marcos con forma de diapositiva: usa «Presentar» para recorrerlos.'),
    construir: (uid) => ({
      marcos: [1, 2, 3].map((n) => marco(t('Diapositiva {n}', { n }), (n - 1) * 700, 0, 640, 360)),
      items: [1, 2, 3].map((n) => texto(uid, (n - 1) * 700 + 40, 40, 560, t('Título de la diapositiva'), 32))
    })
  }
]

export const CATEGORIAS: Array<{ id: CategoriaPlantilla; nombre: () => string }> = [
  { id: 'reuniones', nombre: () => t('Reuniones y talleres') },
  { id: 'ideas', nombre: () => t('Lluvia de ideas y creatividad') },
  { id: 'estrategia', nombre: () => t('Estrategia y planificación') },
  { id: 'diagramas', nombre: () => t('Diagramas y mapas') },
  { id: 'presentaciones', nombre: () => t('Presentaciones y documentos') },
  { id: 'agil', nombre: () => t('Flujos ágiles') }
]

/** Las que salen directas en el menú «Añadir» (como en Miro): lo más usado, sin pasar por la galería. */
export const PLANTILLAS_RAPIDAS: string[] = ['diagrama', 'tabla', 'linea', 'kanban', 'matriz', 'documento', 'diapositivas']

export const plantillaPorId = (id: string): PlantillaDef | undefined => PLANTILLAS.find((p) => p.id === id)

/** Busca por nombre, descripción o categoría (sin distinguir mayúsculas ni acentos). */
export function buscarPlantillas(consulta: string, categoria: CategoriaPlantilla | null = null): PlantillaDef[] {
  const norm = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const q = norm(consulta.trim())
  return PLANTILLAS.filter((p) => {
    if (categoria && p.categoria !== categoria) return false
    if (!q) return true
    const cat = CATEGORIAS.find((c) => c.id === p.categoria)?.nombre() ?? ''
    return norm(`${p.nombre()} ${p.descripcion()} ${cat}`).includes(q)
  })
}

/** Mueve un plano para que su centro quede en `centro`. */
export function centrarPlano(plano: Plano, centro: { x: number; y: number }): Plano {
  const caja = cajaDeTodos([...plano.items, ...plano.marcos.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h }))])
  if (!caja) return plano
  const dx = Math.round(centro.x - (caja.x + caja.w / 2))
  const dy = Math.round(centro.y - (caja.y + caja.h / 2))
  return {
    items: plano.items.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy })),
    marcos: plano.marcos.map((m) => ({ ...m, x: m.x + dx, y: m.y + dy }))
  }
}

// ---------- mis plantillas (guardadas en este equipo) ----------

export interface MiPlantilla {
  id: string
  nombre: string
  creado: number
  items: NuevoItem[]
  marcos: NuevoMarco[]
}

const CLAVE_MIAS = 'kywai.pizarra.misPlantillas'
/** Las imágenes y los archivos viven en el servidor de cada pizarra: no se pueden llevar a otra. */
const SIN_PLANTILLA = ['image', 'gif', 'video', 'file']
const MAX_MIAS = 20
const MAX_BYTES = 800_000

export function leerMisPlantillas(): MiPlantilla[] {
  try {
    const x = JSON.parse(window.localStorage.getItem(CLAVE_MIAS) ?? '[]') as unknown
    if (!Array.isArray(x)) return []
    return x.filter((m): m is MiPlantilla => !!m && typeof m.id === 'string' && typeof m.nombre === 'string' && Array.isArray(m.items) && Array.isArray(m.marcos))
  } catch {
    return []
  }
}

function escribirMis(lista: MiPlantilla[]): boolean {
  try {
    window.localStorage.setItem(CLAVE_MIAS, JSON.stringify(lista))
    return true
  } catch {
    return false
  }
}

/** Guarda lo que hay en la pizarra como plantilla propia (sin imágenes ni archivos). Devuelve null si no hay nada que guardar o no cabe. */
export function guardarMiPlantilla(nombre: string, items: PizarraItem[], marcos: PizarraMarco[]): MiPlantilla | null {
  const its: NuevoItem[] = [...items]
    .filter((i) => !SIN_PLANTILLA.includes(i.kind))
    .sort((a, b) => a.z - b.z)
    .map((i) => ({ kind: i.kind, x: i.x, y: i.y, w: i.w, h: i.h, rotation: i.rotation, locked: i.locked, data: JSON.parse(JSON.stringify(i.data ?? {})) as Record<string, unknown>, creadoPor: '', creado: 0 }))
  const ms: NuevoMarco[] = [...marcos].sort((a, b) => a.orden - b.orden).map((m) => ({ nombre: m.nombre, x: m.x, y: m.y, w: m.w, h: m.h }))
  if (!its.length && !ms.length) return null
  const nueva: MiPlantilla = {
    id: 'mia:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    nombre: nombre.trim().slice(0, 60) || t('Mi plantilla'),
    creado: Date.now(),
    items: its,
    marcos: ms
  }
  const lista = [nueva, ...leerMisPlantillas()].slice(0, MAX_MIAS)
  if (JSON.stringify(lista).length > MAX_BYTES) return null
  return escribirMis(lista) ? nueva : null
}

export function borrarMiPlantilla(id: string): void {
  escribirMis(leerMisPlantillas().filter((m) => m.id !== id))
}

/** El plano de una plantilla propia, con el autor de quien la pone. */
export function planoDeMia(m: MiPlantilla, uid: string): Plano {
  return { items: m.items.map((i) => ({ ...i, creadoPor: uid, creado: Date.now() })), marcos: m.marcos.map((x) => ({ ...x })) }
}
