// Pizarras colaborativas: el documento Yjs (el contenido en vivo del lienzo).
//
// El ydoc es la única fuente de verdad de lo que hay en la pizarra: objetos (posiciones,
// texto, dibujos), marcos, comentarios, votos, reacciones y ajustes. colab-server lo reenvía
// y lo persiste; la API REST (los agentes) lo lee y lo escribe por aquí mismo (live.rs del
// servidor). El esquema de claves es idéntico en los dos lados.
//
// La presencia (cursores de quién está ahora) NO va en el documento: va por el canal de texto
// del WebSocket, en pizarraSync.ts.
import * as Y from 'yjs'
import { t } from '@/lib/i18n'
import type {
  PizarraAjustes,
  PizarraComentario,
  PizarraItem,
  PizarraMarco,
  PizarraReaccion,
  PizarraRespuesta,
  PizarraTipo,
  PizarraVoto
} from '@shared/pizarraItems'
import { PIZARRA_NOTA_ALTO, PIZARRA_NOTA_ANCHO, pizarraIdNueva } from '@shared/pizarraItems'

export type PizarraDoc = Y.Doc

/** Crea el documento con la estructura de la pizarra. */
export function crearDoc(): PizarraDoc {
  const doc = new Y.Doc()
  doc.getMap('items')
  doc.getMap('marcos')
  doc.getMap('comentarios')
  doc.getArray('votos')
  doc.getArray('reacciones')
  doc.getMap('ajustes')
  return doc
}

// ---------- JSON <-> Yjs (el campo `data`, libre; espejo de live.rs del servidor) ----------

/** Convierte un valor del ydoc (puede ser un Y.Map/Y.Array) a JSON plano. */
export function leerValor(v: unknown): unknown {
  if (v instanceof Y.Map) {
    const o: Record<string, unknown> = {}
    v.forEach((val, clave) => {
      o[clave] = leerValor(val)
    })
    return o
  }
  if (v instanceof Y.Array) return Array.from(v).map(leerValor)
  return v
}

/** Escribe un elemento (array, objeto o escalar) como contenido de un Y.Map/Y.Array. */
function escribirElemento(v: unknown): Y.Map<unknown> | Y.Array<unknown> | string | number | boolean | null {
  if (Array.isArray(v)) {
    const a = new Y.Array<unknown>()
    for (const item of v) a.push([escribirElemento(item)])
    return a
  }
  if (v !== null && typeof v === 'object') {
    const m = new Y.Map<unknown>()
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) escribirEnMapa(m, k, val)
    return m
  }
  return (v as string | number | boolean | null) ?? null
}

/** Escribe `v` en `destino[clave]` (objetos y arrays como tipos compartidos del ydoc). */
function escribirEnMapa(destino: Y.Map<unknown>, clave: string, v: unknown): void {
  destino.set(clave, escribirElemento(v))
}

// ---------- objetos ----------

function mapaItems(doc: PizarraDoc): Y.Map<unknown> {
  return doc.getMap('items') as Y.Map<unknown>
}

/** El mapa de un objeto (o null si no existe). */
function mapaItem(doc: PizarraDoc, id: string): Y.Map<unknown> | null {
  const v = mapaItems(doc).get(id)
  return v instanceof Y.Map ? v : null
}

const numDe = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const textoDe = (v: unknown): string => (typeof v === 'string' ? v : '')

function itemDeMapa(m: Y.Map<unknown>, id: string): PizarraItem {
  return {
    id: textoDe(m.get('id')) || id,
    kind: (textoDe(m.get('kind')) || 'text') as PizarraTipo,
    x: numDe(m.get('x')),
    y: numDe(m.get('y')),
    w: numDe(m.get('w')),
    h: numDe(m.get('h')),
    rotation: numDe(m.get('rotation')),
    z: numDe(m.get('z')),
    locked: m.get('locked') === true,
    data: ((leerValor(m.get('data')) as Record<string, unknown> | null) ?? {}),
    creadoPor: textoDe(m.get('creadoPor')),
    creado: numDe(m.get('creado')),
    actualizado: numDe(m.get('actualizado'))
  }
}

/** ¿Existe el objeto? */
export function existeItem(doc: PizarraDoc, id: string): boolean {
  return mapaItem(doc, id) !== null
}

/** Lee un objeto (null si no existe). */
export function leerItem(doc: PizarraDoc, id: string): PizarraItem | null {
  const m = mapaItem(doc, id)
  return m ? itemDeMapa(m, id) : null
}

/** Lee todos los objetos, ordenados por apilamiento (z). */
export function leerItems(doc: PizarraDoc): PizarraItem[] {
  const lista: PizarraItem[] = []
  mapaItems(doc).forEach((v, id) => {
    if (v instanceof Y.Map) lista.push(itemDeMapa(v, String(id)))
  })
  lista.sort((a, b) => a.z - b.z)
  return lista
}

function escribirItemEnMapa(m: Y.Map<unknown>, item: PizarraItem): void {
  m.set('id', item.id)
  m.set('kind', item.kind)
  m.set('x', item.x)
  m.set('y', item.y)
  m.set('w', item.w)
  m.set('h', item.h)
  m.set('rotation', item.rotation)
  m.set('z', item.z)
  m.set('locked', item.locked)
  m.set('creadoPor', item.creadoPor)
  m.set('creado', item.creado)
  m.set('actualizado', item.actualizado)
  if (Object.keys(item.data ?? {}).length > 0) escribirEnMapa(m, 'data', item.data)
}

/**
 * Añade un objeto (o lo sobreescribe si el id existe). Devuelve el id (se genera si no se da).
 * Todo dentro de UNA transacción: se envía como un update solo.
 */
export function agregarItem(doc: PizarraDoc, item: Omit<PizarraItem, 'actualizado' | 'id'> & { id?: string; actualizado?: number }): string {
  const id = item.id && item.id.trim() ? item.id : pizarraIdNueva()
  const completo: PizarraItem = {
    ...item,
    id,
    actualizado: item.actualizado ?? Date.now()
  }
  doc.transact(() => {
    const m = new Y.Map<unknown>()
    escribirItemEnMapa(m, completo)
    mapaItems(doc).set(id, m)
  })
  return id
}

export type ParcheItem = Partial<Pick<PizarraItem, 'kind' | 'x' | 'y' | 'w' | 'h' | 'rotation' | 'z' | 'locked'>> & {
  data?: Record<string, unknown>
}

/**
 * Cambia parte de un objeto (lo no tocado se queda). `data` se reescribe entera: el campo es
 * pequeño y así no se mezclan versiones a medias.
 */
export function parcheItem(doc: PizarraDoc, id: string, patch: ParcheItem): void {
  doc.transact(() => {
    const m = mapaItem(doc, id)
    if (!m) return
    if (typeof patch.kind === 'string') m.set('kind', patch.kind)
    for (const k of ['x', 'y', 'w', 'h', 'rotation', 'z'] as const) {
      if (typeof patch[k] === 'number') m.set(k, patch[k])
    }
    if (typeof patch.locked === 'boolean') m.set('locked', patch.locked)
    if (patch.data) {
      m.delete('data')
      if (Object.keys(patch.data).length > 0) escribirEnMapa(m, 'data', patch.data)
    }
    m.set('actualizado', Date.now())
  })
}

/** Borra un objeto. */
export function eliminarItem(doc: PizarraDoc, id: string): void {
  doc.transact(() => {
    if (mapaItem(doc, id)) mapaItems(doc).delete(id)
  })
}

// ---------- marcos ----------

function mapaMarcos(doc: PizarraDoc): Y.Map<unknown> {
  return doc.getMap('marcos') as Y.Map<unknown>
}

export function agregarMarco(doc: PizarraDoc, marco: Omit<PizarraMarco, 'id'> & { id?: string }): string {
  const id = marco.id && marco.id.trim() ? marco.id : pizarraIdNueva()
  doc.transact(() => {
    const m = new Y.Map<unknown>()
    m.set('id', id)
    m.set('nombre', marco.nombre)
    m.set('x', marco.x)
    m.set('y', marco.y)
    m.set('w', marco.w)
    m.set('h', marco.h)
    m.set('orden', marco.orden)
    if (marco.color && COLOR_MARCO.test(marco.color)) m.set('color', marco.color)
    mapaMarcos(doc).set(id, m)
  })
  return id
}

/** Cambia parte de un marco (nombre, posición, tamaño u orden). */
export function parcheMarco(doc: PizarraDoc, id: string, patch: Partial<Omit<PizarraMarco, 'id'>>): void {
  doc.transact(() => {
    const v = mapaMarcos(doc).get(id)
    if (!(v instanceof Y.Map)) return
    if (typeof patch.nombre === 'string') v.set('nombre', patch.nombre.slice(0, 80))
    for (const k of ['x', 'y', 'w', 'h', 'orden'] as const) {
      if (typeof patch[k] === 'number') v.set(k, patch[k])
    }
    // El color: un #rrggbb lo pone y '' lo quita (vuelve al gris de siempre).
    if (patch.color === '') v.delete('color')
    else if (typeof patch.color === 'string' && COLOR_MARCO.test(patch.color)) v.set('color', patch.color)
  })
}

const COLOR_MARCO = /^#[0-9a-f]{6}$/i

export function eliminarMarco(doc: PizarraDoc, id: string): void {
  doc.transact(() => {
    mapaMarcos(doc).delete(id)
  })
}

export function leerMarcos(doc: PizarraDoc): PizarraMarco[] {
  const lista: PizarraMarco[] = []
  mapaMarcos(doc).forEach((v, id) => {
    if (v instanceof Y.Map) {
      lista.push({
        id: String(id),
        nombre: textoDe(v.get('nombre')),
        x: numDe(v.get('x')),
        y: numDe(v.get('y')),
        w: numDe(v.get('w')),
        h: numDe(v.get('h')),
        orden: numDe(v.get('orden')),
        ...(typeof v.get('color') === 'string' && COLOR_MARCO.test(v.get('color') as string) ? { color: v.get('color') as string } : {})
      })
    }
  })
  lista.sort((a, b) => a.orden - b.orden)
  return lista
}

// ---------- comentarios ----------

function mapaComentarios(doc: PizarraDoc): Y.Map<unknown> {
  return doc.getMap('comentarios') as Y.Map<unknown>
}

function comentarioDeMapa(m: Y.Map<unknown>, id: string): PizarraComentario {
  const respuestas: PizarraRespuesta[] = []
  const r = m.get('respuestas')
  if (r instanceof Y.Array) {
    for (const item of r) {
      if (item instanceof Y.Map) {
        respuestas.push({
          autor: textoDe(item.get('autor')),
          texto: textoDe(item.get('texto')),
          creado: numDe(item.get('creado'))
        })
      }
    }
  }
  return {
    id: textoDe(m.get('id')) || id,
    objeto: textoDe(m.get('objeto')),
    x: numDe(m.get('x')),
    y: numDe(m.get('y')),
    autor: textoDe(m.get('autor')),
    texto: textoDe(m.get('texto')),
    creado: numDe(m.get('creado')),
    resuelto: m.get('resuelto') === true,
    respuestas
  }
}

export function leerComentarios(doc: PizarraDoc): PizarraComentario[] {
  const lista: PizarraComentario[] = []
  mapaComentarios(doc).forEach((v, id) => {
    if (v instanceof Y.Map) lista.push(comentarioDeMapa(v, String(id)))
  })
  lista.sort((a, b) => a.creado - b.creado)
  return lista
}

/** Añade un comentario. Devuelve el id (se genera si no se da). */
export function agregarComentario(doc: PizarraDoc, c: Omit<PizarraComentario, 'id' | 'respuestas'> & { id?: string }): string {
  const id = c.id && c.id.trim() ? c.id : pizarraIdNueva()
  doc.transact(() => {
    const m = new Y.Map<unknown>()
    m.set('id', id)
    m.set('objeto', c.objeto ?? '')
    m.set('x', c.x)
    m.set('y', c.y)
    m.set('autor', c.autor)
    m.set('texto', c.texto)
    m.set('creado', c.creado)
    m.set('resuelto', c.resuelto)
    mapaComentarios(doc).set(id, m)
  })
  return id
}

/** Añade una respuesta a un hilo (false si el comentario no existe). */
export function responderComentario(doc: PizarraDoc, id: string, r: PizarraRespuesta): boolean {
  let hecho = false
  doc.transact(() => {
    const v = mapaComentarios(doc).get(id)
    if (!(v instanceof Y.Map)) return
    let a = v.get('respuestas')
    if (!(a instanceof Y.Array)) {
      a = new Y.Array<unknown>()
      v.set('respuestas', a)
    }
    const m = new Y.Map<unknown>()
    m.set('autor', r.autor)
    m.set('texto', r.texto)
    m.set('creado', r.creado)
    a.push([m])
    hecho = true
  })
  return hecho
}

/** Marca un hilo como resuelto (o lo reabre). */
export function resolverComentario(doc: PizarraDoc, id: string, resuelto: boolean): boolean {
  let hecho = false
  doc.transact(() => {
    const v = mapaComentarios(doc).get(id)
    if (!(v instanceof Y.Map)) return
    v.set('resuelto', resuelto)
    hecho = true
  })
  return hecho
}

export function borrarComentario(doc: PizarraDoc, id: string): void {
  doc.transact(() => {
    mapaComentarios(doc).delete(id)
  })
}

// ---------- votos ----------

function votosArray(doc: PizarraDoc): Y.Array<unknown> {
  return doc.getArray('votos') as Y.Array<unknown>
}

export function agregarVoto(doc: PizarraDoc, v: PizarraVoto): void {
  doc.transact(() => {
    const m = new Y.Map<unknown>()
    m.set('objeto', v.objeto)
    m.set('uid', v.uid)
    m.set('tipo', v.tipo)
    votosArray(doc).push([m])
  })
}

/** Quita UN voto del `uid` sobre `objeto` (el primero que encaje; con `tipo`, solo de ese tipo). */
export function quitarVoto(doc: PizarraDoc, objeto: string, uid: string, tipo?: string): void {
  doc.transact(() => {
    const a = votosArray(doc)
    for (let i = 0; i < a.length; i++) {
      const v = a.get(i)
      if (v instanceof Y.Map && v.get('objeto') === objeto && v.get('uid') === uid && (tipo === undefined || v.get('tipo') === tipo)) {
        a.delete(i, 1)
        return
      }
    }
  })
}

export function leerVotos(doc: PizarraDoc): PizarraVoto[] {
  return votosArray(doc)
    .map((v) =>
      v instanceof Y.Map
        ? { objeto: textoDe(v.get('objeto')), uid: textoDe(v.get('uid')), tipo: textoDe(v.get('tipo')) }
        : null
    )
    .filter((v): v is PizarraVoto => v !== null)
}

// ---------- reacciones ----------

function reaccionesArray(doc: PizarraDoc): Y.Array<unknown> {
  return doc.getArray('reacciones') as Y.Array<unknown>
}

export function agregarReaccion(doc: PizarraDoc, r: PizarraReaccion): void {
  doc.transact(() => {
    const m = new Y.Map<unknown>()
    m.set('objeto', r.objeto)
    m.set('uid', r.uid)
    m.set('emoji', r.emoji)
    reaccionesArray(doc).push([m])
  })
}

/** Quita UNA reacción del `uid` sobre `objeto` con ese emoji. */
export function quitarReaccion(doc: PizarraDoc, objeto: string, uid: string, emoji: string): void {
  doc.transact(() => {
    const a = reaccionesArray(doc)
    let i = 0
    a.forEach((v) => {
      if (i >= a.length) return
      if (v instanceof Y.Map && v.get('objeto') === objeto && v.get('uid') === uid && v.get('emoji') === emoji) {
        a.delete(i)
        return
      }
      i++
    })
  })
}

export function leerReacciones(doc: PizarraDoc): PizarraReaccion[] {
  return reaccionesArray(doc)
    .map((v) =>
      v instanceof Y.Map
        ? { objeto: textoDe(v.get('objeto')), uid: textoDe(v.get('uid')), emoji: textoDe(v.get('emoji')) }
        : null
    )
    .filter((v): v is PizarraReaccion => v !== null)
}

// ---------- ajustes ----------

function ajustesMapa(doc: PizarraDoc): Y.Map<unknown> {
  return doc.getMap('ajustes') as Y.Map<unknown>
}

export function ponerAjustes(doc: PizarraDoc, a: Partial<PizarraAjustes>): void {
  doc.transact(() => {
    const m = ajustesMapa(doc)
    if (typeof a.fondo === 'string') m.set('fondo', a.fondo)
    if (typeof a.reticulas === 'boolean') m.set('reticulas', a.reticulas)
    if (a.reticulaEstilo === 'puntos' || a.reticulaEstilo === 'lineas') m.set('reticulaEstilo', a.reticulaEstilo)
    if (typeof a.reticulaTam === 'number' && a.reticulaTam >= 10 && a.reticulaTam <= 200) m.set('reticulaTam', Math.round(a.reticulaTam))
    if (typeof a.imantar === 'boolean') m.set('imantar', a.imantar)
  })
}

export function leerAjustes(doc: PizarraDoc): PizarraAjustes {
  const m = ajustesMapa(doc)
  const tam = m.get('reticulaTam')
  return {
    fondo: textoDe(m.get('fondo')),
    // Por defecto la retícula está encendida (como en Miro): solo se apaga si alguien la apagó.
    reticulas: m.get('reticulas') !== false,
    reticulaEstilo: m.get('reticulaEstilo') === 'lineas' ? 'lineas' : 'puntos',
    reticulaTam: typeof tam === 'number' && tam >= 10 && tam <= 200 ? tam : 40,
    imantar: m.get('imantar') === true
  }
}

// ---------- cronómetro (el «Timer» de Miro: lo ven todos a la vez) ----------

export interface PizarraCronometro {
  /** Cuándo acaba (ms desde 1970) si está en marcha; null si está parado o en pausa. */
  fin: number | null
  /** Lo que queda en pausa (ms); null si no está en pausa. */
  pausa: number | null
  /** Lo que se puso al empezar (ms), para la barra de progreso. */
  total: number
}

export function leerCronometro(doc: PizarraDoc): PizarraCronometro | null {
  const m = doc.getMap('cronometro') as Y.Map<unknown>
  const total = m.get('total')
  if (typeof total !== 'number' || total <= 0) return null
  const fin = m.get('fin')
  const pausa = m.get('pausa')
  return { fin: typeof fin === 'number' ? fin : null, pausa: typeof pausa === 'number' ? pausa : null, total }
}

/** Pone, pausa, sigue o quita el cronómetro (null lo quita). */
export function ponerCronometro(doc: PizarraDoc, c: PizarraCronometro | null): void {
  doc.transact(() => {
    const m = doc.getMap('cronometro') as Y.Map<unknown>
    if (!c) {
      for (const k of [...m.keys()]) m.delete(k)
      return
    }
    m.set('total', Math.max(1000, Math.min(c.total, 6 * 3600 * 1000)))
    if (c.fin === null) m.delete('fin')
    else m.set('fin', c.fin)
    if (c.pausa === null) m.delete('pausa')
    else m.set('pausa', c.pausa)
  })
}

// ---------- reunión: «Traer a todos» y sesión de votación (como en Miro) ----------

/** Quien dirige la reunión y lo que está mirando (el centro y el zoom): los demás lo siguen. */
export interface PizarraReunion {
  lider: string
  nombre: string
  cx: number
  cy: number
  zoom: number
}

export function leerReunion(doc: PizarraDoc): PizarraReunion | null {
  const m = doc.getMap('reunion') as Y.Map<unknown>
  const lider = m.get('lider')
  if (typeof lider !== 'string' || !lider) return null
  const n = (k: string, d: number): number => {
    const v = m.get(k)
    return typeof v === 'number' && Number.isFinite(v) ? v : d
  }
  return { lider, nombre: textoDe(m.get('nombre')), cx: n('cx', 0), cy: n('cy', 0), zoom: Math.max(0.08, Math.min(4, n('zoom', 1))) }
}

/** Empieza, mueve o acaba (null) el «Traer a todos». */
export function ponerReunion(doc: PizarraDoc, r: PizarraReunion | null): void {
  doc.transact(() => {
    const m = doc.getMap('reunion') as Y.Map<unknown>
    if (!r) {
      for (const k of [...m.keys()]) m.delete(k)
      return
    }
    m.set('lider', r.lider)
    m.set('nombre', r.nombre.slice(0, 80))
    m.set('cx', r.cx)
    m.set('cy', r.cy)
    m.set('zoom', r.zoom)
  })
}

/** Una sesión de votación: cada persona tiene `porPersona` votos hasta `fin` (o hasta que se acabe a mano). */
export interface PizarraVotacion {
  id: string
  creador: string
  porPersona: number
  fin: number | null
  terminada: boolean
}

/** Los votos de una sesión se guardan como votos normales con este tipo. */
export const tipoVotoSesion = (id: string): string => `sesion:${id}`

export function leerVotacion(doc: PizarraDoc): PizarraVotacion | null {
  const m = doc.getMap('votacion') as Y.Map<unknown>
  const id = m.get('id')
  if (typeof id !== 'string' || !id) return null
  const por = m.get('porPersona')
  const fin = m.get('fin')
  return {
    id,
    creador: textoDe(m.get('creador')),
    porPersona: typeof por === 'number' ? Math.max(1, Math.min(99, Math.round(por))) : 3,
    fin: typeof fin === 'number' ? fin : null,
    terminada: m.get('terminada') === true
  }
}

/** Empieza, termina o quita (null, y con ella sus votos) la sesión de votación. */
export function ponerVotacion(doc: PizarraDoc, v: PizarraVotacion | null): void {
  doc.transact(() => {
    const m = doc.getMap('votacion') as Y.Map<unknown>
    const antes = leerVotacion(doc)
    if (!v) {
      for (const k of [...m.keys()]) m.delete(k)
      if (antes) {
        const a = votosArray(doc)
        const tipo = tipoVotoSesion(antes.id)
        for (let i = a.length - 1; i >= 0; i--) {
          const x = a.get(i)
          if (x instanceof Y.Map && x.get('tipo') === tipo) a.delete(i, 1)
        }
      }
      return
    }
    m.set('id', v.id)
    m.set('creador', v.creador)
    m.set('porPersona', v.porPersona)
    if (v.fin === null) m.delete('fin')
    else m.set('fin', v.fin)
    m.set('terminada', v.terminada)
  })
}

// ---------- deshacer y rehacer ----------

/** El historial de lo que haces TÚ en esta pizarra (lo de los demás no se deshace): agrupa lo que pasa en medio segundo. */
export function crearHistorial(doc: PizarraDoc): Y.UndoManager {
  return new Y.UndoManager([mapaItems(doc), mapaMarcos(doc)], { captureTimeout: 500 })
}

// ---------- suscripción (para la interfaz) ----------

/**
 * Suscribe un callback a los cambios del documento (locales y remotos). El callback se llama
 * con el propio doc; quien suscribe relee lo que necesita. Devuelve cómo darse de baja.
 */
export function suscribirCambios(doc: PizarraDoc, cb: (doc: PizarraDoc) => void): () => void {
  const handler = (): void => cb(doc)
  doc.on('update', handler)
  return () => doc.off('update', handler)
}

// ---------- plantillas ----------

type Nota = { x: number; y: number; texto: string; color?: string }

function notasEn(doc: PizarraDoc, yo: string, z: number, notas: Nota[], colores: readonly string[]): void {
  notas.forEach((n, i) => {
    agregarItem(doc, {
      kind: 'stickyNote',
      x: n.x,
      y: n.y,
      w: PIZARRA_NOTA_ANCHO,
      h: PIZARRA_NOTA_ALTO,
      rotation: 0,
      z: z + i,
      locked: false,
      data: { texto: n.texto, color: n.color ?? colores[i % colores.length] },
      creadoPor: yo,
      creado: Date.now()
    })
  })
}

function cabecera(doc: PizarraDoc, yo: string, x: number, y: number, z: number, texto: string): void {
  agregarItem(doc, {
    kind: 'text',
    x,
    y,
    w: 560,
    h: 60,
    rotation: 0,
    z,
    locked: false,
    data: { texto, color: '#111827' },
    creadoPor: yo,
    creado: Date.now()
  })
}

const COLORES = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffe8cc', '#ffdeeb']
const PASO = PIZARRA_NOTA_ANCHO + 40

/**
 * Dibuja una plantilla en un documento VACÍO (la crea el dueño al crear la pizarra). Las
 * plantillas son de contenido (no de la nube): la app las genera, así el creador las ve al
 * momento y el resto con la sync normal.
 */
export function dibujarPlantilla(doc: PizarraDoc, plantilla: string, yo: string): void {
  const ahora = Date.now()
  if (plantilla === 'lluvia') {
    cabecera(doc, yo, 0, 0, 1, t('Lluvia de ideas'))
    notasEn(
      doc,
      yo,
      2,
      [0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 3) * PASO, y: 120 + Math.floor(i / 3) * (PIZARRA_NOTA_ALTO + 40), texto: '' })),
      COLORES
    )
  } else if (plantilla === 'kanban') {
    const columnas = [t('Por hacer'), t('En curso'), t('Hecho')]
    columnas.forEach((c, i) => cabecera(doc, yo, i * PASO, 0, 1 + i, c))
    columnas.forEach((_, i) =>
      notasEn(doc, yo, 10 + i * 3, [0, 1].map((j) => ({ x: i * PASO, y: 100 + j * (PIZARRA_NOTA_ALTO + 40), texto: '' })), COLORES)
    )
  } else if (plantilla === 'retro') {
    const columnas = [t('Qué salió bien'), t('Qué no salió'), t('A mejorar')]
    columnas.forEach((c, i) => cabecera(doc, yo, i * PASO, 0, 1 + i, c))
    columnas.forEach((_, i) =>
      notasEn(doc, yo, 10 + i * 3, [0, 1].map((j) => ({ x: i * PASO, y: 100 + j * (PIZARRA_NOTA_ALTO + 40), texto: '' })), COLORES)
    )
  } else if (plantilla === 'diagrama') {
    agregarItem(doc, {
      kind: 'rectangle',
      x: 0,
      y: 0,
      w: 240,
      h: 140,
      rotation: 0,
      z: 1,
      locked: false,
      data: { color: '#207efe', texto: t('Paso 1') },
      creadoPor: yo,
      creado: ahora
    })
    agregarItem(doc, {
      kind: 'arrow',
      x: 260,
      y: 60,
      w: 120,
      h: 20,
      rotation: 0,
      z: 2,
      locked: false,
      data: { p1: [260, 70], p2: [380, 70], color: '#111827' },
      creadoPor: yo,
      creado: ahora
    })
    agregarItem(doc, {
      kind: 'rectangle',
      x: 400,
      y: 0,
      w: 240,
      h: 140,
      rotation: 0,
      z: 3,
      locked: false,
      data: { color: '#08ba7d', texto: t('Paso 2') },
      creadoPor: yo,
      creado: ahora
    })
  }
  // '' (en blanco) y lo desconocido: no se dibuja nada.
}
