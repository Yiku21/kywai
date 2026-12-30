// Las etiquetas de los objetos de kywai Colab (como las «tags» de Miro): palabras cortas con un color fijo por palabra.
const COLORES = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe', '#fed7aa', '#a5f3fc', '#e2e8f0']

/** Las etiquetas de un objeto (data.etiquetas), sin repetir ni vacías. */
export function etiquetasDe(d: Record<string, unknown>): string[] {
  if (!Array.isArray(d.etiquetas)) return []
  const vistas = new Set<string>()
  const out: string[] = []
  for (const e of d.etiquetas) {
    if (typeof e !== 'string') continue
    const v = e.trim().slice(0, 40)
    if (!v || vistas.has(v.toLowerCase())) continue
    vistas.add(v.toLowerCase())
    out.push(v)
  }
  return out.slice(0, 12)
}

/** El color de una etiqueta: siempre el mismo para la misma palabra. */
export function colorEtiqueta(e: string): string {
  let h = 0
  for (const c of e.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORES[h % COLORES.length]
}

/** Añade o quita una etiqueta y devuelve la lista nueva. */
export function alternarEtiqueta(lista: string[], e: string): string[] {
  const v = e.trim().slice(0, 40)
  if (!v) return lista
  const i = lista.findIndex((x) => x.toLowerCase() === v.toLowerCase())
  return i >= 0 ? lista.filter((_, j) => j !== i) : [...lista, v].slice(0, 12)
}
