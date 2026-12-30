// Ver trabajar a los agentes en la pizarra: lo que un agente crea no aparece de golpe; su cursor (con su nombre) va
// objeto por objeto y escribe el texto, como un colaborador más. Esto es la parte que se puede probar sin pantalla.
import type { PizarraItem } from '@shared/pizarraItems'

/** Los agentes firman con «usuario~agente» (colab-server, D22): lo que lleva esa firma lo hizo un agente. */
export function esDeAgente(item: Pick<PizarraItem, 'creadoPor'>): boolean {
  return item.creadoPor.includes('~')
}

/** El nombre que se enseña junto a su cursor: lo que va tras «~», con la primera en mayúscula («hermes» → «Hermes»). */
export function nombreAgente(creadoPor: string): string {
  const a = creadoPor.split('~')[1]?.trim() ?? ''
  return a ? a.charAt(0).toUpperCase() + a.slice(1) : 'kywai'
}

/** Los colores de kywai para los cursores de los agentes (nunca morado). */
export const COLORES_AGENTE = ['#207efe', '#08ba7d', '#fe7c13', '#e11d48', '#0891b2'] as const

/** El color de un agente: siempre el mismo para el mismo agente (sale de su nombre), para reconocerlo de un vistazo. */
export function colorAgente(creadoPor: string): string {
  const nombre = nombreAgente(creadoPor).toLowerCase()
  let h = 0
  for (let i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) >>> 0
  return COLORES_AGENTE[h % COLORES_AGENTE.length]
}

/** Cuánto se espera en cada objeto de un lote de `n`: pocos, con calma; muchos (un diagrama de 60), deprisa. */
export function esperaPorObjeto(n: number): number {
  return Math.max(140, Math.min(700, Math.round(7000 / Math.max(1, n))))
}

/** Un lote de más de estos objetos no se «escribe» letra a letra: solo salen, uno tras otro. */
export const MAX_ESCRIBIR = 12

/**
 * Los trozos de texto que se van enseñando mientras el cursor «escribe»: hasta 40 pasos, de más a más letras, el último
 * es el texto entero. Un texto vacío, o un lote grande, sale entero de una vez.
 */
export function trozosDeTexto(texto: string, loteGrande: boolean): string[] {
  if (!texto || loteGrande) return [texto]
  const pasos = Math.min(40, texto.length)
  const porPaso = Math.ceil(texto.length / pasos)
  const trozos: string[] = []
  for (let n = porPaso; n < texto.length; n += porPaso) trozos.push(texto.slice(0, n))
  trozos.push(texto)
  return trozos
}

/** El objeto tal como se ve ahora: con el texto a medias si el agente lo está escribiendo. */
export function conTextoParcial<T extends PizarraItem>(item: T, parciales: Record<string, string>): T {
  const p = parciales[item.id]
  return p === undefined ? item : { ...item, data: { ...item.data, texto: p } }
}
