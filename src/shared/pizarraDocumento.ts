// «Documento» de kywai Colab: un texto largo (informe, plan, resumen, notas) dejado TODO JUNTO en una sola página de la pizarra,
// con títulos, listas y negritas, como el bloque de documento de Miro. Es un objeto `text` con `data.documento = true` y el
// texto en un Markdown sencillo (así colab-server lo guarda sin cambios y, en una versión vieja, se lee como texto normal).
// Aquí solo está la lectura del Markdown y la cuenta del alto (sin pantalla ni red), para pintarlo y para probarlo.

import { campoDeLinea, esCampoPosit, positVacio } from './pizarraFicha'

export type BloqueDoc =
  | { t: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'cita' | 'meta'; texto: string }
  | { t: 'oli'; texto: string; n: number }
  | { t: 'hr'; texto: '' }

/** Lo que cabe en un documento (el resto se recorta). */
export const MAX_DOCUMENTO = 20000
export const ANCHO_DOCUMENTO = 840
// Márgenes de la página: generosos a los lados (que no parezca un post-it) y algo menos arriba y abajo.
const PAD_X = 52
const PAD_Y = 40

/** Lee el Markdown sencillo: «# », «## », «### », «- », «1. », «> », «---» y párrafos (una línea = un bloque). */
export function parseDocumento(md: string): BloqueDoc[] {
  const bloques: BloqueDoc[] = []
  for (const cruda of md.replace(/\r\n?/g, '\n').split('\n')) {
    const linea = cruda.trimEnd()
    const txt = linea.trim()
    if (!txt) continue
    let m: RegExpMatchArray | null
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(txt)) bloques.push({ t: 'hr', texto: '' })
    else if ((m = txt.match(/^(#{1,6})\s+(.*)$/))) bloques.push({ t: m[1].length === 1 ? 'h1' : m[1].length === 2 ? 'h2' : 'h3', texto: m[2].trim() })
    else if ((m = txt.match(/^[-*•]\s+(.*)$/))) bloques.push({ t: 'li', texto: m[1].trim() })
    else if ((m = txt.match(/^(\d{1,3})[.)]\s+(.*)$/))) bloques.push({ t: 'oli', texto: m[2].trim(), n: Number(m[1]) })
    else if ((m = txt.match(/^>\s?(.*)$/))) bloques.push({ t: 'cita', texto: m[1].trim() })
    else if ((m = txt.match(/^_([^_].*[^_]|[^_])_$/))) bloques.push({ t: 'meta', texto: m[1].trim() }) // «_29 nov 2026 · Codex · decisión_»: línea gris bajo el título
    else bloques.push({ t: 'p', texto: txt })
  }
  return bloques
}

/** Parte un texto en trozos normales y en negrita (**así**). */
export function segmentosInline(s: string): Array<{ t: string; negrita: boolean }> {
  const partes = s.split('**')
  // Un «**» sin cerrar no pone en negrita el resto: se deja tal cual.
  const cerrado = partes.length % 2 === 1
  return partes
    .map((t, i) => ({ t: cerrado || i < partes.length - 1 ? t : '**' + t, negrita: cerrado && i % 2 === 1 }))
    .filter((p) => p.t !== '')
}

/** Cuánto mide cada tipo de bloque respecto a la letra base (los mismos números que usa la hoja de estilos). */
const ESCALA: Record<BloqueDoc['t'], number> = { h1: 1.7, h2: 1.35, h3: 1.12, p: 1, li: 1, oli: 1, cita: 1, meta: 0.92, hr: 0.2 }

/** El alto que necesita un documento con ese ancho y esa letra (para crearlo del tamaño justo: no se corta ni sobra). */
export function altoDocumento(md: string, w = ANCHO_DOCUMENTO, tamano = 15): number {
  const bloques = parseDocumento(md)
  if (!bloques.length) return 120
  let alto = PAD_Y * 2
  let abajoPrev = 0 // los márgenes de bloques seguidos se funden: manda el mayor
  bloques.forEach((b, i) => {
    const fs = tamano * ESCALA[b.t]
    const ancho = w - PAD_X * 2 - (b.t === 'li' || b.t === 'oli' ? 24 : b.t === 'cita' ? 16 : 0)
    const porLinea = Math.max(8, Math.floor(ancho / (fs * (b.t === 'h1' || b.t === 'h2' ? 0.58 : 0.54))))
    const lineas = b.t === 'hr' ? 1 : Math.max(1, Math.ceil(b.texto.replace(/\*\*/g, '').length / porLinea))
    const arriba = b.t === 'h1' ? fs * 0.6 : b.t === 'h2' || b.t === 'h3' ? fs : b.t === 'hr' ? tamano * 0.8 : b.t === 'li' || b.t === 'oli' ? tamano * 0.45 : b.t === 'meta' ? fs * 0.35 : tamano * 0.75
    const abajo = b.t === 'h1' ? fs * 0.3 : b.t === 'h2' || b.t === 'h3' ? fs * 0.45 : b.t === 'meta' ? fs * 1.1 : b.t === 'hr' ? tamano * 0.4 : 0
    const interlineado = b.t === 'h1' || b.t === 'h2' || b.t === 'h3' ? 1.25 : 1.55
    if (i > 0) alto += Math.max(arriba, abajoPrev)
    alto += lineas * fs * interlineado * (b.t === 'hr' ? 0.4 : 1)
    // «**Pendiente:** …» se pinta como pósit (con 4 px de relleno arriba y abajo): que no se corte la última línea.
    if (b.t === 'p') {
      const c = campoDeLinea(b.texto)
      if (c && esCampoPosit(c.nombre) && !positVacio(c.valor)) alto += 8
    }
    abajoPrev = abajo
  })
  return Math.min(6000, Math.max(120, Math.round(alto + 8)))
}
