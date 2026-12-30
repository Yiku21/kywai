// Pizarras: exportar a texto. Markdown (para llevarse el contenido a un documento) y JSON (copia de todo, con comentarios y votos).
import type { PizarraAjustes, PizarraComentario, PizarraItem, PizarraMarco, PizarraReaccion, PizarraVoto } from '@shared/pizarraItems'

const cel = (v: unknown): string => (typeof v === 'string' ? v : '')

/** El texto de un objeto en una línea (o varias, para tablas y listas); '' si no tiene nada que decir. */
function lineas(it: PizarraItem): string[] {
  const d = it.data
  switch (it.kind) {
    case 'stickyNote':
    case 'text':
    case 'rectangle':
    case 'ellipse':
    case 'rhombus':
    case 'triangle': {
      const t = cel(d.texto).trim()
      return t ? [it.kind === 'text' ? t : `- ${t.replace(/\n/g, '\n  ')}`] : []
    }
    case 'embed': {
      const t = cel(d.texto).trim()
      return t ? [`- ${t}`] : []
    }
    case 'list':
      return Array.isArray(d.filas) ? d.filas.map((f) => `- ${cel(f)}`).filter((l) => l.trim() !== '-') : []
    case 'table': {
      const m: string[][] = Array.isArray(d.celdas) ? d.celdas.map((f: unknown) => (Array.isArray(f) ? f.map(cel) : [])) : []
      if (!m.length) return []
      const cols = m.reduce((a, f) => Math.max(a, f.length), 1)
      const fila = (f: string[]): string => `| ${Array.from({ length: cols }, (_, j) => (f[j] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`
      return [fila(m[0]), `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`, ...m.slice(1).map(fila)]
    }
    case 'image':
    case 'gif':
    case 'file':
    case 'video': {
      const n = cel(d.nombre).trim()
      return n ? [`- [${n}]`] : []
    }
    default:
      return []
  }
}

/** Orden de lectura: de arriba abajo y, en la misma altura, de izquierda a derecha. */
const lectura = (a: PizarraItem, b: PizarraItem): number => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x)

const dentro = (it: PizarraItem, m: PizarraMarco): boolean => {
  const cx = it.x + it.w / 2
  const cy = it.y + it.h / 2
  return cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + m.h
}

/** La pizarra como texto Markdown: un título, una sección por marco con lo que tiene dentro y lo demás aparte. */
export function aMarkdown(opts: {
  nombre: string
  items: PizarraItem[]
  marcos: PizarraMarco[]
  comentarios?: PizarraComentario[]
  nombreDe?: (uid: string) => string
  textos: { fuera: string; comentarios: string; resuelto: string }
}): string {
  const out: string[] = [`# ${opts.nombre}`, '']
  const usados = new Set<string>()
  const bloque = (lista: PizarraItem[]): void => {
    for (const it of [...lista].sort(lectura)) {
      const l = lineas(it)
      if (!l.length) continue
      out.push(...l, '')
    }
  }
  for (const m of [...opts.marcos].sort((a, b) => a.orden - b.orden)) {
    const dentroDeM = opts.items.filter((i) => dentro(i, m))
    dentroDeM.forEach((i) => usados.add(i.id))
    out.push(`## ${m.nombre}`, '')
    bloque(dentroDeM)
  }
  const resto = opts.items.filter((i) => !usados.has(i.id))
  if (resto.some((i) => lineas(i).length)) {
    if (opts.marcos.length) out.push(`## ${opts.textos.fuera}`, '')
    bloque(resto)
  }
  const cs = opts.comentarios ?? []
  if (cs.length) {
    out.push(`## ${opts.textos.comentarios}`, '')
    for (const c of cs) {
      const quien = opts.nombreDe?.(c.autor) ?? c.autor
      out.push(`- **${quien}:** ${c.texto}${c.resuelto ? ` _(${opts.textos.resuelto})_` : ''}`)
      for (const r of c.respuestas) out.push(`  - **${opts.nombreDe?.(r.autor) ?? r.autor}:** ${r.texto}`)
    }
    out.push('')
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/** Copia de todo el contenido (para guardarlo o llevarlo a otro sitio). */
export function aJSON(opts: {
  nombre: string
  items: PizarraItem[]
  marcos: PizarraMarco[]
  comentarios: PizarraComentario[]
  votos: PizarraVoto[]
  reacciones: PizarraReaccion[]
  ajustes: PizarraAjustes
}): string {
  return JSON.stringify(
    {
      formato: 'kywai-colab',
      version: 1,
      nombre: opts.nombre,
      exportado: new Date().toISOString(),
      ajustes: opts.ajustes,
      marcos: opts.marcos,
      objetos: opts.items,
      comentarios: opts.comentarios,
      votos: opts.votos,
      reacciones: opts.reacciones
    },
    null,
    2
  )
}

/** Los objetos que se pueden compartir en el chat: archivos e imágenes (el archivo) y tarjetas con texto (su texto). */
export const COMPARTIBLES = ['file', 'image', 'gif', 'stickyNote', 'text', 'rectangle', 'ellipse', 'rhombus', 'triangle', 'table', 'list', 'embed']
export const esArchivo = (kind: string): boolean => kind === 'file' || kind === 'image' || kind === 'gif'

/** El texto de una tarjeta tal como se manda a un chat (sin los guiones de lista de Markdown en una nota suelta). */
export function textoPlano(it: PizarraItem): string {
  if (it.kind === 'table' || it.kind === 'list') return lineas(it).join('\n')
  return cel(it.data.texto).trim()
}
