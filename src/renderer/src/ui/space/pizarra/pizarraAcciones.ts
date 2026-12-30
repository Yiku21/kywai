// Pizarras: las acciones de «copiar, pegar, estilo y orden» que comparten el menú de clic derecho, la barra del
// objeto y los atajos (Ctrl+C, Ctrl+V…). Sin interfaz: se puede probar sola.
import type { PizarraItem } from '@shared/pizarraItems'

/** Lo copiado vive aquí (no en el sistema): se puede pegar en la misma pizarra o en otra. */
let copiados: PizarraItem[] = []
let estiloCopiado: string | null = null

export function copiarItems(items: PizarraItem[]): void {
  copiados = items.map((i) => ({ ...i, data: JSON.parse(JSON.stringify(i.data ?? {})) as Record<string, unknown> }))
}
export const hayCopiados = (): boolean => copiados.length > 0
export const leerCopiados = (): PizarraItem[] => copiados

/** El «estilo» de un objeto es su color (notas, formas y trazos): se copia y se pega en otro. */
export function copiarEstilo(it: PizarraItem): boolean {
  const c = typeof it.data.color === 'string' ? it.data.color : ''
  if (!c) return false
  estiloCopiado = c
  return true
}
export const leerEstilo = (): string | null => estiloCopiado

/** Los tipos que se editan en el lienzo con doble clic o Intro: notas, texto, formas con texto, tablas y listas. */
export const tieneTexto = (kind: string): boolean => ['stickyNote', 'text', 'rectangle', 'ellipse', 'rhombus', 'triangle', 'table', 'list'].includes(kind)
/** Los tipos que admiten color. */
export const tieneColor = (kind: string): boolean => !['image', 'gif', 'video', 'file', 'table', 'list', 'swipe', 'embed'].includes(kind)

/** Un objeto copiado, listo para pegar en `donde` (esquina superior izquierda) y encima de todo. */
export function clonarPara(it: PizarraItem, donde: { x: number; y: number }, z: number, uid: string): Omit<PizarraItem, 'id' | 'actualizado'> {
  return {
    kind: it.kind, x: donde.x, y: donde.y, w: it.w, h: it.h, rotation: it.rotation, z, locked: false,
    data: JSON.parse(JSON.stringify(it.data ?? {})) as Record<string, unknown>, creadoPor: uid, creado: Date.now()
  }
}

export type ModoOrden = 'frente' | 'subir' | 'bajar' | 'fondo'

/** Cambios de apilamiento (z) para mover un objeto en el orden: solo devuelve los que cambian. */
export function reordenar(items: PizarraItem[], id: string, modo: ModoOrden): Array<{ id: string; z: number }> {
  const orden = [...items].sort((a, b) => a.z - b.z)
  const i = orden.findIndex((x) => x.id === id)
  if (i < 0) return []
  const [it] = orden.splice(i, 1)
  const destino = modo === 'frente' ? orden.length : modo === 'fondo' ? 0 : modo === 'subir' ? Math.min(orden.length, i + 1) : Math.max(0, i - 1)
  orden.splice(destino, 0, it)
  const cambios: Array<{ id: string; z: number }> = []
  orden.forEach((x, k) => {
    if (x.z !== k + 1) cambios.push({ id: x.id, z: k + 1 })
  })
  return cambios
}

/** Como `reordenar`, pero para varios a la vez: se mueven como bloque y conservan su orden entre ellos. */
export function reordenarVarios(items: PizarraItem[], ids: string[], modo: ModoOrden): Array<{ id: string; z: number }> {
  let lista = items.map((i) => ({ ...i }))
  const sel = lista.filter((i) => ids.includes(i.id)).sort((a, b) => a.z - b.z).map((i) => i.id)
  const turno = modo === 'frente' || modo === 'bajar' ? sel : [...sel].reverse()
  for (const id of turno) {
    for (const c of reordenar(lista, id, modo)) lista = lista.map((i) => (i.id === c.id ? { ...i, z: c.z } : i))
  }
  return lista.filter((i) => i.z !== items.find((o) => o.id === i.id)?.z).map((i) => ({ id: i.id, z: i.z }))
}

/** Tamaños de letra que se ofrecen (px del lienzo) y el de cada tipo si no se ha elegido otro. */
export const TAMANOS_TEXTO: readonly number[] = [10, 12, 14, 16, 20, 24, 32, 48, 64, 96]
export const tamanoPorDefecto = (kind: string): number => (kind === 'text' ? 20 : 14)
/** El siguiente tamaño (o el anterior) de la lista; se queda en el extremo. */
export function tamanoVecino(actual: number, delta: 1 | -1): number {
  const i = TAMANOS_TEXTO.findIndex((n) => n >= actual)
  const base = i < 0 ? TAMANOS_TEXTO.length - 1 : i
  const exacto = TAMANOS_TEXTO[base] === actual
  const destino = delta > 0 ? (exacto ? base + 1 : base) : base - 1
  return TAMANOS_TEXTO[Math.max(0, Math.min(TAMANOS_TEXTO.length - 1, destino))]
}
/** Los tipos con texto al que se le puede dar formato (tamaño, negrita, alineación). */
export const tieneFormato = (kind: string): boolean => ['stickyNote', 'text', 'rectangle', 'ellipse', 'rhombus', 'triangle'].includes(kind)
