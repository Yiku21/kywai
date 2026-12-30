// «Pantalla en vivo»: lo que hace un agente ahora mismo, tal cual lo cuenta su registro de la tarea (TraceEntry):
// el archivo que escribe (con lo que va escribiendo), el comando que ejecuta (con lo que devuelve) o lo que piensa.
// Solo ordena lo que ya existe: no inventa un solo carácter. La parte que «teclea» (revealStep) solo decide con qué
// rapidez se enseña lo que ya llegó. Lo comparten las pruebas y, con el mismo código, las apps del móvil.
import type { TraceEntry } from './types'

export type ScreenKind = 'code' | 'terminal' | 'read' | 'web' | 'think' | 'text' | 'idle'

export interface ScreenLine {
  text: string
  /** Línea añadida / quitada de un diff (las ediciones). */
  mark?: 'add' | 'del'
}

export interface LiveScreen {
  kind: ScreenKind
  /** Id de la entrada del registro: cambia cuando el agente empieza algo nuevo. */
  entryId: string
  ts: number
  title: string
  /** Archivo que se escribe o se lee. */
  path?: string
  /** Comando que se ejecuta. */
  command?: string
  /** Lo que se escribe (código, texto o razonamiento), sin la ruta de arriba. */
  lines: ScreenLine[]
  /** Lo que devolvió el comando (las últimas líneas). */
  output: string[]
  /** true = salió bien, false = falló, undefined = todavía sin resultado. */
  ok?: boolean
  /** Sigue en marcha: herramienta sin resultado, o texto que aún llega. */
  running: boolean
}

/** Líneas de código que caben en una pantalla (se enseña el final: lo último que se escribió). */
export const CODE_LINES = 14
export const OUTPUT_LINES = 8

const SKIP: ReadonlySet<TraceEntry['kind']> = new Set(['files', 'note'])

/** El último paso que cuenta (las notas y los archivos nuevos no son «trabajo» que se vea). */
export function lastStep(entries: readonly TraceEntry[]): TraceEntry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) if (!SKIP.has(entries[i]!.kind)) return entries[i]
  return undefined
}

/** Un paso anterior, en una línea: lo que se ve encima de lo que hace ahora. */
export interface PastStep {
  id: string
  /** `file`: archivos que acaban de aparecer; su nombre va en el título. */
  kind: 'step' | 'think' | 'text' | 'note' | 'file' | 'error'
  title: string
  ok?: boolean
}

/** Pasos anteriores que se guardan para enseñar (los que no quepan se cortan por arriba). */
export const PAST_STEPS = 30

function fileNames(body: string | undefined): string {
  try {
    const list = JSON.parse(body ?? '[]') as Array<{ name?: unknown }>
    return Array.isArray(list) ? list.map((f) => (typeof f?.name === 'string' ? f.name : '')).filter(Boolean).join(', ') : ''
  } catch {
    return ''
  }
}

/**
 * Lo que el agente ya hizo en esta tarea, en orden y sin el paso de ahora (ese va en grande). Con las notas de kywai
 * (con qué modelo empezó, a quién consultó…): así, mientras un agente razona sin contar nada, se ve por dónde va.
 */
export function pastSteps(entries: readonly TraceEntry[], max = PAST_STEPS): PastStep[] {
  const now = lastStep(entries)
  const out: PastStep[] = []
  for (const e of entries) {
    if (e === now) continue
    if (e.kind === 'files') {
      const title = fileNames(e.body)
      if (title) out.push({ id: e.id, kind: 'file', title })
    } else if (e.kind === 'text') {
      const title = (e.body ?? '').split('\n').find((l) => l.trim())?.trim()
      if (title) out.push({ id: e.id, kind: 'text', title })
    } else if (e.kind === 'thinking') {
      // Varios razonamientos seguidos cuentan como uno.
      if (out[out.length - 1]?.kind !== 'think') out.push({ id: e.id, kind: 'think', title: e.title })
    } else out.push({ id: e.id, kind: e.kind === 'error' ? 'error' : e.kind === 'note' ? 'note' : 'step', title: e.title, ok: e.kind === 'error' ? false : e.ok })
  }
  return tail(out, max)
}

/** «ruta\n\ncontenido» (lo que guardan las ediciones) → ruta y contenido. */
export function splitFileBody(body: string | undefined): {
  path?: string
  content: string
} {
  if (!body) return { content: '' }
  const nl = body.indexOf('\n')
  if (nl === -1) return { path: body.trim() || undefined, content: '' }
  const first = body.slice(0, nl).trim()
  // Una ruta es una sola línea sin espacios raros; si la primera línea no lo parece, todo es contenido.
  if (!first || first.length > 260) return { content: body }
  return { path: first, content: body.slice(nl + 1).replace(/^\n/, '') }
}

const toLines = (text: string, diff = false): ScreenLine[] =>
  text
    .split('\n')
    .map((l) =>
      !diff
        ? { text: l }
        : l.startsWith('+ ')
          ? { text: l.slice(2), mark: 'add' as const }
          : l.startsWith('- ')
            ? { text: l.slice(2), mark: 'del' as const }
            : { text: l }
    )

const tail = <T>(a: T[], n: number): T[] => (a.length > n ? a.slice(a.length - n) : a)

/**
 * Lo que enseña la pantalla de un agente: su último paso real. `live` = la tarea sigue en marcha (el texto que aún
 * llega cuenta como «en marcha»).
 */
export function screenFor(entries: readonly TraceEntry[], live: boolean): LiveScreen | null {
  const e = lastStep(entries)
  if (!e) return null
  const base = {
    entryId: e.id,
    ts: e.ts,
    title: e.title,
    lines: [] as ScreenLine[],
    output: [] as string[],
    ok: e.ok
  }
  if (e.kind === 'error')
    return {
      ...base,
      kind: 'text',
      lines: toLines(e.title),
      ok: false,
      running: false
    }
  if (e.kind === 'thinking')
    return {
      ...base,
      kind: 'think',
      lines: tail(toLines((e.body ?? '').trimEnd()), CODE_LINES),
      running: live
    }
  if (e.kind === 'text')
    return {
      ...base,
      kind: 'text',
      lines: tail(toLines((e.body ?? '').trimEnd()), CODE_LINES),
      running: live
    }
  switch (e.tool) {
    case 'edit':
    case 'write': {
      const { path, content } = splitFileBody(e.body)
      return {
        ...base,
        kind: 'code',
        path,
        lines: tail(toLines(content.trimEnd(), e.tool === 'edit'), CODE_LINES),
        running: e.ok === undefined && live
      }
    }
    case 'command': {
      const out = (e.output ?? '').trimEnd()
      return {
        ...base,
        kind: 'terminal',
        command: (e.body ?? e.title).trim(),
        output: out ? tail(out.split('\n'), OUTPUT_LINES) : [],
        running: e.ok === undefined && live
      }
    }
    case 'read':
    case 'search':
      return {
        ...base,
        kind: 'read',
        path: splitFileBody(e.body).path,
        running: e.ok === undefined && live
      }
    case 'web':
      return { ...base, kind: 'web', running: e.ok === undefined && live }
    default:
      return { ...base, kind: 'idle', running: e.ok === undefined && live }
  }
}

/** Todo el texto «tecleable» de una pantalla, en el orden en que se lee: así se reparte el avance de la escritura. */
export function screenText(s: LiveScreen): string {
  if (s.kind === 'terminal') return [s.command ?? '', ...s.output].join('\n')
  return s.lines.map((l) => l.text).join('\n')
}

/**
 * Cuántos caracteres enseñar tras `dt` ms si ya se enseñan `shown` de `total`. Va a unos 120 por segundo, pero si hay
 * mucho por alcanzar acelera para ponerse al día en ~1,2 s (no se queda atrás de lo que el agente hace de verdad).
 * Nunca pasa de `total`: no se enseña nada que no exista.
 */
export function revealStep(shown: number, total: number, dt: number): number {
  if (shown >= total) return total
  const lag = total - shown
  const perMs = Math.max(0.12, lag / 1200)
  return Math.min(total, shown + Math.max(1, Math.round(perMs * Math.max(1, dt))))
}

/** ¿Una pantalla recién cambiada merece teclearse? Lo ya escrito antes de abrir el panel se enseña de golpe. */
export const FRESH_MS = 4000
export function isFresh(ts: number, now: number): boolean {
  return now - ts < FRESH_MS
}

/** Cómo se reparten las pantallas de «Equipo en vivo»: cuántas columnas y filas, y cuántas columnas ocupa cada una. */
export interface ScreensLayout {
  /** Columnas de la cuadrícula (las de las filas llenas por el número de pantallas de la última fila). */
  columns: number
  rows: number
  /** Columnas que ocupa cada pantalla, en orden: las de la última fila se estiran para llenarla. */
  spans: number[]
}

/**
 * Reparte a partes iguales las pantallas de los agentes que trabajan (15 dic 2026): 1 ocupa todo, 2 mitad y mitad,
 * 3 son 2 arriba y 1 abajo, 4 son 2 y 2, 5 son 3 y 2, 6 son 3 y 3… Si la última fila queda corta, sus pantallas se
 * estiran para que no sobre hueco.
 */
export function screensLayout(n: number): ScreensLayout {
  if (n <= 0) return { columns: 1, rows: 0, spans: [] }
  const perRow = n <= 2 ? n : n <= 4 ? 2 : Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / perRow)
  const last = n - perRow * (rows - 1)
  if (last === perRow) return { columns: perRow, rows, spans: Array<number>(n).fill(1) }
  // Con perRow × last columnas, las filas llenas ocupan «last» cada una y las de la última fila «perRow».
  const columns = perRow * last
  const spans = Array.from({ length: n }, (_, i) => (i < n - last ? last : perRow))
  return { columns, rows, spans }
}
