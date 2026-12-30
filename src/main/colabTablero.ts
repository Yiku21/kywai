// «Tablero» de kywai Colab: lo que un agente quiere dejar ordenado (secciones con sus tarjetas) como lo haría Miro: un
// marco con título por sección, en columnas, y dentro tarjetas blancas legibles apiladas. Aquí solo está la cuenta de
// dónde va cada cosa (sin red ni pantalla), para probarla; coworkMcp.ts lo manda a colab-server.

import { altoDocumento } from '@shared/pizarraDocumento'

export interface TarjetaEntrada {
  titulo?: string
  texto?: string
  color?: string
  /** La línea gris bajo el título: «30 nov · Codex · decisión». */
  meta?: string
  /** Los datos de la ficha, cada uno en su línea con el nombre en negrita: Qué, Dónde, Estado, Pendiente… */
  campos?: Array<{ nombre: string; valor: string }>
}
export interface SeccionEntrada {
  titulo: string
  /** El color de fondo de las tarjetas de la sección (por defecto, blancas). */
  color?: string
  tarjetas: Array<string | TarjetaEntrada>
}
export interface MarcoPlan {
  nombre: string
  x: number
  y: number
  w: number
  h: number
}
export interface ObjetoPlan {
  kind: 'text'
  x: number
  y: number
  w: number
  h: number
  data: Record<string, unknown>
}
export interface PlanTablero {
  marcos: MarcoPlan[]
  objetos: ObjetoPlan[]
  /** Lo que ocupa todo (para saber dónde queda libre). */
  ancho: number
  alto: number
}

// Medidas copiadas del tablero de Miro del equipo: tarjetas grandes y legibles, 30 de hueco y de margen, 60 arriba dentro del marco.
export const ANCHO_TARJETA = 520
const MARGEN_LADO = 30
const MARGEN_ARRIBA = 60
const HUECO = 30
const ENTRE_COLUMNAS = 100
const ENTRE_FILAS = 120
const ALTO_MIN_MARCO = 200
export const ALTO_MIN_TARJETA = 200
export const MAX_SECCIONES = 12
export const MAX_TARJETAS = 120
export const MAX_TEXTO_TARJETA = 600

const recortar = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s)

/**
 * La ficha de una tarjeta, en el Markdown de los documentos de la pizarra (así se pinta con el título grande y en negrita,
 * la línea gris de «fecha · quién · tipo», el detalle y los datos con su nombre en negrita, como las fichas del tablero de Miro):
 *   ## Título
 *   _fecha · quién · tipo_
 *   detalle
 *   **Qué:** … / **Dónde:** … / **Estado:** … / **Pendiente:** …
 * Una tarjeta que es solo un texto lleva solo ese texto.
 */
export function fichaDeTarjeta(t: string | TarjetaEntrada): string {
  const linea = (v: unknown, max: number): string => recortar(String(v ?? '').replace(/\s+/g, ' ').trim(), max)
  if (typeof t === 'string') return recortar(t.trim(), MAX_TEXTO_TARJETA)
  const titulo = linea(t.titulo, 120)
  const meta = linea(t.meta, 120).replace(/_/g, ' ')
  const cuerpo = recortar((t.texto ?? '').trim(), MAX_TEXTO_TARJETA)
  const campos = (Array.isArray(t.campos) ? t.campos : [])
    .map((c) => ({ nombre: linea(c?.nombre, 30).replace(/[*:]/g, ''), valor: linea(c?.valor, 200).replace(/\*\*/g, '') }))
    .filter((c) => c.nombre && c.valor)
    .slice(0, 6)
  const lineas: string[] = []
  if (titulo) lineas.push('## ' + titulo.replace(/^#+\s*/, ''))
  if (meta) lineas.push('_' + meta + '_')
  if (cuerpo) lineas.push(...cuerpo.split('\n').map((l) => l.trim()).filter(Boolean))
  for (const c of campos) lineas.push(`**${c.nombre}:** ${c.valor}`)
  return lineas.join('\n')
}

/** Cuántas columnas de tarjetas lleva un marco: crece a lo ancho según las tarjetas, para que no quede estrecho y altísimo. */
export function columnasDeSeccion(n: number): number {
  return n <= 4 ? 1 : n <= 10 ? 2 : n <= 24 ? 3 : 4
}

/**
 * Un tablero como el de Miro del equipo: UN MARCO por sección (de izquierda a derecha, y otra fila debajo cada `columnas`),
 * con las FICHAS dentro (documentos blancos del mismo tamaño, en columnas que crecen con el número de fichas). `tamano` es la
 * letra de las fichas (13 a 22).
 */
export function planTablero(secciones: SeccionEntrada[], o: { x: number; y: number; columnas?: number; tamano?: number }): PlanTablero {
  const tamano = Math.min(22, Math.max(13, Math.round(o.tamano ?? 16)))
  const columnas = Math.min(6, Math.max(1, Math.round(o.columnas ?? 3)))
  const marcos: MarcoPlan[] = []
  const objetos: ObjetoPlan[] = []
  let filaY = o.y
  let anchoTotal = 0
  const lista = secciones.slice(0, MAX_SECCIONES)
  for (let ini = 0; ini < lista.length; ini += columnas) {
    const fila = lista.slice(ini, ini + columnas)
    let altoFila = 0
    let x = o.x
    fila.forEach((sec) => {
      const tarjetas = sec.tarjetas.slice(0, MAX_TARJETAS).map(fichaDeTarjeta).filter(Boolean)
      // Todas las tarjetas de una sección miden lo mismo (el alto de la más larga, nunca menos de ALTO_MIN_TARJETA).
      const hUniforme = Math.max(ALTO_MIN_TARJETA, ...tarjetas.map((tx) => altoDocumento(tx, ANCHO_TARJETA, tamano)))
      const cols = columnasDeSeccion(tarjetas.length)
      const filasT = Math.max(1, Math.ceil(tarjetas.length / cols))
      tarjetas.forEach((texto, k) => {
        objetos.push({
          kind: 'text',
          x: x + MARGEN_LADO + (k % cols) * (ANCHO_TARJETA + HUECO),
          y: filaY + MARGEN_ARRIBA + Math.floor(k / cols) * (hUniforme + HUECO),
          w: ANCHO_TARJETA,
          h: hUniforme,
          data: { texto, documento: true, tamano }
        })
      })
      const w = cols * ANCHO_TARJETA + (cols - 1) * HUECO + 2 * MARGEN_LADO
      const h = Math.max(ALTO_MIN_MARCO, MARGEN_ARRIBA + (tarjetas.length ? filasT * (hUniforme + HUECO) - HUECO : 0) + MARGEN_LADO)
      marcos.push({ nombre: recortar(sec.titulo.trim() || 'Sección', 80), x, y: filaY, w, h })
      altoFila = Math.max(altoFila, h)
      x += w + ENTRE_COLUMNAS
    })
    anchoTotal = Math.max(anchoTotal, x - ENTRE_COLUMNAS - o.x)
    filaY += altoFila + ENTRE_FILAS
  }
  return { marcos, objetos, ancho: anchoTotal, alto: filaY - ENTRE_FILAS - o.y }
}

// ---------- que una forma pequeña no se ponga encima de un texto ----------

export interface CajaObjeto {
  kind: string
  x: number
  y: number
  w: number
  h: number
}

const FORMAS_PEQUENAS = ['ellipse', 'rectangle', 'rhombus', 'triangle']

const solapa = (a: CajaObjeto, b: CajaObjeto): boolean => a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2

/**
 * ¿Hay una forma pequeña (un punto, un círculo, un rombo) encima de un texto? Una forma MUCHO más grande que el texto es un
 * fondo o un contenedor y está bien; una del tamaño de un punto o de una etiqueta tapa las letras. Devuelve la primera pareja
 * que se pisa (en las dos direcciones: forma nueva sobre texto, o texto nuevo sobre forma), o null.
 */
export function formaSobreTexto(nuevos: CajaObjeto[], existentes: CajaObjeto[]): { forma: CajaObjeto; texto: CajaObjeto } | null {
  const todos = [...existentes, ...nuevos]
  const esNuevo = (c: CajaObjeto): boolean => nuevos.includes(c)
  for (let i = 0; i < todos.length; i++) {
    for (let j = i + 1; j < todos.length; j++) {
      const a = todos[i]
      const b = todos[j]
      if (!esNuevo(a) && !esNuevo(b)) continue // lo que ya había no es cosa de esta llamada
      const forma = FORMAS_PEQUENAS.includes(a.kind) && b.kind === 'text' ? a : FORMAS_PEQUENAS.includes(b.kind) && a.kind === 'text' ? b : null
      if (!forma) continue
      const texto = forma === a ? b : a
      if (!solapa(forma, texto)) continue
      if (forma.w * forma.h > 2.5 * texto.w * texto.h) continue
      return { forma, texto }
    }
  }
  return null
}

export function avisoFormaSobreTexto(r: { forma: CajaObjeto; texto: CajaObjeto }): string {
  const { forma, texto } = r
  const izq = Math.round(texto.x - forma.w - 12)
  return `No se creó nada: ${forma.kind === 'ellipse' ? 'el círculo' : 'la forma'} en (${Math.round(forma.x)}, ${Math.round(forma.y)}) de ${Math.round(forma.w)}×${Math.round(forma.h)} se pondría ENCIMA del texto en (${Math.round(texto.x)}, ${Math.round(texto.y)}) de ${Math.round(texto.w)}×${Math.round(texto.h)} y taparía las letras. Un punto o círculo va AL LADO, sin tocar el texto: por ejemplo con x=${izq} (a su izquierda, con 12 px de hueco) y centrado en su altura; o mejor, escribe la viñeta en el propio texto («• Título») o usa colab_documento_crear.`
}


// ---------- documentos por sección en rejilla ----------

export interface DocumentoEntrada {
  titulo: string
  contenido: string
}
export interface DocumentoPlan {
  x: number
  y: number
  w: number
  h: number
  texto: string
}
export const MAX_DOCUMENTOS = 12
/** En modo «fichas» (una por cosa de un proyecto) caben más, más estrechas y todas del MISMO alto. */
export const MAX_FICHAS = 40
/** Medidas copiadas del tablero de Miro «Kywai»: fichas de 540 de ancho y al menos 390 de alto, 60 de hueco, letra de 18. */
export const ANCHO_FICHA = 540
export const ALTO_MIN_FICHA = 390
export const HUECO_FICHA = 60
export const ANCHO_DOC_REJILLA = 760

/**
 * Reparte documentos (uno por tema o sección) en una REJILLA: todos con el mismo ancho, en columnas de izquierda a derecha y otra
 * fila debajo cada `columnas`; cada fila mide lo que el más alto, así quedan alineados por arriba. Cada documento lleva su título
 * como «# Título» y el contenido en Markdown sencillo.
 */
export function planDocumentos(docs: DocumentoEntrada[], o: { x: number; y: number; columnas?: number; w?: number; tamano?: number; fichas?: boolean }): { docs: DocumentoPlan[]; ancho: number; alto: number } {
  const fichas = o.fichas === true
  const w = Math.round(Math.min(1100, Math.max(fichas ? 280 : 360, o.w ?? (fichas ? ANCHO_FICHA : ANCHO_DOC_REJILLA))))
  const tamano = Math.round(Math.min(22, Math.max(12, o.tamano ?? (fichas ? 18 : 15))))
  const columnas = Math.min(fichas ? 6 : 4, Math.max(1, Math.round(o.columnas ?? (fichas ? 3 : 2))))
  const hueco = fichas ? HUECO_FICHA : 40
  // En una ficha el título va grande y en negrita (se ve rápido qué hay dentro); en un documento, como encabezado más grande aún.
  const cabecera = (titulo: string): string => (titulo.trim() ? (fichas ? `## ${titulo.trim()}\n` : `# ${titulo.trim()}\n\n`) : '')
  const lista = docs.slice(0, fichas ? MAX_FICHAS : MAX_DOCUMENTOS)
  const plan: DocumentoPlan[] = []
  let filaY = o.y
  // Fichas: TODAS miden lo mismo (el alto de la más alta, con un mínimo para que no parezcan post-its).
  const altoFicha = fichas ? Math.max(ALTO_MIN_FICHA, ...lista.map((d) => altoDocumento(cabecera(d.titulo) + d.contenido.trim(), w, tamano))) : 0
  for (let ini = 0; ini < lista.length; ini += columnas) {
    const fila = lista.slice(ini, ini + columnas)
    const textos = fila.map((d) => cabecera(d.titulo) + d.contenido.trim())
    const altos = textos.map((tx) => altoDocumento(tx, w, tamano))
    const altoFila = fichas ? altoFicha : Math.max(...altos)
    fila.forEach((_, c) => plan.push({ x: o.x + c * (w + hueco), y: filaY, w, h: altoFila, texto: textos[c] }))
    filaY += altoFila + hueco
  }
  const cols = Math.min(columnas, lista.length)
  return { docs: plan, ancho: cols * w + Math.max(0, cols - 1) * hueco, alto: Math.max(0, filaY - hueco - o.y) }
}

// ---------- añadir una tarjeta a un marco que ya existe ----------

export interface CajaXY {
  x: number
  y: number
  w: number
  h: number
}

const pisa = (a: CajaXY, b: CajaXY, margen = 0): boolean => a.x < b.x + b.w + margen && b.x < a.x + a.w + margen && a.y < b.y + b.h + margen && b.y < a.y + a.h + margen

/**
 * Dónde pone una tarjeta nueva dentro de un marco que ya tiene las suyas: del mismo tamaño que las que hay, en el primer
 * hueco libre de la rejilla (las mismas columnas y los mismos 30 de hueco), y el marco crece lo justo para que quepa:
 * a lo ancho (más columnas, como al crearlo) si a la derecha no hay nada, y si no, hacia abajo. Así un cambio pequeño
 * (añadir una tarjeta) no deshace el formato del tablero.
 *  - `marco`: la caja del marco. `dentro`: las cajas de las tarjetas que ya tiene. `fuera`: todo lo demás de la pizarra.
 *  - `alto`: lo que mide la tarjeta nueva (con altoDocumento) para el caso de un marco todavía vacío.
 */
export function huecoParaTarjeta(marco: CajaXY, dentro: CajaXY[], fuera: CajaXY[], alto: number): { tarjeta: CajaXY; marco: CajaXY } {
  const w = dentro.length ? Math.round(Math.max(...dentro.map((c) => c.w))) : ANCHO_TARJETA
  const h = dentro.length ? Math.round(Math.max(...dentro.map((c) => c.h), alto)) : Math.max(ALTO_MIN_TARJETA, Math.round(alto))
  const columnasActuales = Math.max(1, new Set(dentro.map((c) => Math.round(c.x))).size)
  const porAncho = Math.max(1, Math.floor((marco.w - 2 * MARGEN_LADO + HUECO) / (w + HUECO)))
  const ancho = (cols: number): number => Math.max(marco.w, cols * w + (cols - 1) * HUECO + 2 * MARGEN_LADO)
  let cols = Math.max(columnasActuales, porAncho)
  const deseadas = columnasDeSeccion(dentro.length + 1)
  if (deseadas > cols) {
    const ensanchado: CajaXY = { x: marco.x, y: marco.y, w: ancho(deseadas), h: marco.h }
    if (!fuera.some((c) => pisa(ensanchado, c, 20))) cols = deseadas
  }
  const hueco = (r: number, c: number): CajaXY => ({ x: marco.x + MARGEN_LADO + c * (w + HUECO), y: marco.y + MARGEN_ARRIBA + r * (h + HUECO), w, h })
  let tarjeta = hueco(0, 0)
  buscar: for (let r = 0; r < 500; r++) {
    for (let c = 0; c < cols; c++) {
      const cand = hueco(r, c)
      if (!dentro.some((d) => pisa(cand, d))) {
        tarjeta = cand
        break buscar
      }
    }
  }
  const nuevo: CajaXY = { x: marco.x, y: marco.y, w: ancho(cols), h: Math.max(marco.h, tarjeta.y + tarjeta.h + MARGEN_LADO - marco.y) }
  return { tarjeta, marco: nuevo }
}

// ---------- ordenar lo que ya hay: un tema = un marco, sin duplicados ni fichas encima de las viejas ----------

export interface ObjetoPizarra extends CajaXY {
  id: string
  kind: string
  data: Record<string, unknown>
}
export interface MarcoPizarra extends CajaXY {
  id: string
  nombre: string
}

/** «Ideas (2/3)», «  HECHO » → «ideas», «hecho»: el nombre del tema sin partes ni mayúsculas ni acentos. */
export function temaDeMarco(nombre: string): string {
  return normalizar(nombre.replace(/\(\s*\d+\s*\/\s*\d+\s*\)/g, ''))
}

function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[*_#>`]/g, ' ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
}

const TIPOS_DE_TEXTO = new Set(['stickyNote', 'text', 'list'])
const centroDentro = (c: CajaXY, m: CajaXY): boolean => c.x + c.w / 2 >= m.x && c.x + c.w / 2 <= m.x + m.w && c.y + c.h / 2 >= m.y && c.y + c.h / 2 <= m.y + m.h

/** Las «cosas» que lleva un objeto de texto viejo: una por fila de una lista, o el texto entero de una nota o una ficha. */
function cosasDeObjeto(o: ObjetoPizarra): Array<string | TarjetaEntrada> {
  if (o.kind === 'list') {
    const filas = Array.isArray(o.data.filas) ? (o.data.filas as unknown[]) : String(o.data.texto ?? '').split('\n')
    return filas
      .map((f) => String(f ?? '').trim())
      .filter(Boolean)
      .map((f) => {
        const corte = f.indexOf(' — ')
        return corte > 0 ? { titulo: f.slice(0, corte), texto: f.slice(corte + 3) } : f
      })
  }
  const texto = String(o.data.texto ?? '').trim()
  if (!texto) return []
  if (o.data.documento === true) return [texto] // ya es una ficha: se queda tal cual
  const [primera, ...resto] = texto.split('\n')
  return resto.join('\n').trim() ? [{ titulo: primera.trim(), texto: resto.join('\n').trim() }] : [primera.trim()]
}

const tituloDe = (c: string | TarjetaEntrada): string => (typeof c === 'string' ? c.replace(/^#+\s*/, '').split('\n')[0] : c.titulo || (c.texto ?? '').split('\n')[0])

/**
 * Antes de crear un tablero, mira si sus temas YA tienen marco en la pizarra («Hecho», «Ideas (1/2)»…). Si lo tienen, el
 * tablero nuevo SUSTITUYE a esos marcos en vez de ponerse encima o al lado: lo que había dentro (notas, listas, fichas) y
 * no está ya en las fichas nuevas se añade como ficha más (no se pierde nada), y los objetos viejos y sus marcos se borran
 * DESPUÉS de crear el tablero. Un marco que tiene algo que no es texto (una imagen, un archivo) no se toca.
 * Devuelve las secciones completas, lo que hay que borrar y dónde empezaba el primero de esos marcos.
 */
export function fusionarConPrevios(
  secciones: SeccionEntrada[],
  marcos: MarcoPizarra[],
  objetos: ObjetoPizarra[]
): { secciones: SeccionEntrada[]; borrarObjetos: string[]; borrarMarcos: string[]; origen: { x: number; y: number } | null; añadidas: number } {
  const borrarObjetos: string[] = []
  const borrarMarcos: string[] = []
  let origen: { x: number; y: number } | null = null
  let añadidas = 0
  const salida = secciones.map((sec) => {
    const tema = temaDeMarco(sec.titulo)
    if (!tema) return sec
    const previos = marcos.filter((m) => temaDeMarco(m.nombre) === tema)
    const tarjetas = [...sec.tarjetas]
    for (const m of previos) {
      const dentro = objetos.filter((o) => centroDentro(o, m))
      if (dentro.some((o) => !TIPOS_DE_TEXTO.has(o.kind))) continue
      if (!origen || m.y < origen.y || (m.y === origen.y && m.x < origen.x)) origen = { x: m.x, y: m.y }
      const ya = new Set(tarjetas.map((c) => normalizar(tituloDe(c))).filter((t) => t.length >= 4))
      const textos = tarjetas.map((c) => normalizar(typeof c === 'string' ? c : [c.titulo, c.texto, c.meta].join(' ')))
      for (const o of dentro) {
        for (const cosa of cosasDeObjeto(o)) {
          const t = normalizar(tituloDe(cosa))
          const repetida = t.length >= 4 && (ya.has(t) || textos.some((tx) => tx.includes(t)))
          if (!repetida) {
            tarjetas.push(cosa)
            if (t.length >= 4) ya.add(t)
            añadidas++
          }
        }
        borrarObjetos.push(o.id)
      }
      borrarMarcos.push(m.id)
    }
    return { ...sec, tarjetas: tarjetas.slice(0, MAX_TARJETAS) }
  })
  return { secciones: salida, borrarObjetos, borrarMarcos, origen, añadidas }
}

/** ¿Pisa el tablero (su caja) algo de lo que se queda en la pizarra? */
export function tableroPisa(caja: CajaXY, quedan: CajaXY[]): boolean {
  return quedan.some((c) => pisa(caja, c, 20))
}
