// Editar hojas de cálculo en la vista previa: el libro que lee SheetJS se pasa al formato de Univer (el editor de hojas
// de código abierto, Apache-2.0) y, al guardar, lo editado vuelve a SheetJS para escribir el archivo.
// Univer solo abre y guarda Excel con su parte de pago: por eso la conversión es nuestra. Se conservan valores,
// fórmulas, celdas combinadas y anchos de columna; los colores, bordes y formatos del original no (por eso se guarda
// siempre una copia y el original no se toca).
import type { CellObject, WorkBook, WorkSheet } from 'xlsx'

type Xlsx = typeof import('xlsx')

/** Lo que entra en el editor como mucho (más se haría lentísimo). */
export const EDIT_MAX_ROWS = 5000
export const EDIT_MAX_COLS = 200

/** Tipo de valor de una celda en Univer (CellValueType): 1 texto, 2 número, 3 sí/no. */
export const UCellType = { STRING: 1, NUMBER: 2, BOOLEAN: 3 } as const
export type UCellType = (typeof UCellType)[keyof typeof UCellType]

export interface UCell {
  v?: string | number | boolean | null
  /** Fórmula con su «=» delante, como la escribe Univer. */
  f?: string
  t?: UCellType
}

export interface USheet {
  id: string
  name: string
  rowCount: number
  columnCount: number
  cellData: Record<number, Record<number, UCell>>
  mergeData: Array<{ startRow: number; endRow: number; startColumn: number; endColumn: number }>
  columnData: Record<number, { w: number }>
  hidden?: 0 | 1
}

/** El libro en el formato de Univer (IWorkbookData, solo lo que usamos). */
export interface UBook {
  id: string
  name: string
  appVersion: string
  locale: string
  styles: Record<string, never>
  sheetOrder: string[]
  sheets: Record<string, USheet>
}

/** Formatos que se pueden guardar: el del archivo si SheetJS sabe escribirlo, si no, xlsx. */
export type SaveFormat = 'xlsx' | 'xls' | 'ods' | 'csv'

export function saveFormatFor(name: string): SaveFormat {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') return 'csv'
  if (ext === 'ods') return 'ods'
  if (ext === 'xls') return 'xls'
  return 'xlsx'
}

/** «ventas.xlsx» → «ventas (editado).xlsx» (con la extensión del formato en que se guarda). */
export function copyName(name: string, format: SaveFormat): string {
  const dot = name.lastIndexOf('.')
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/ \(editado(?: \d+)?\)$/, '')
  return `${base} (editado).${format}`
}

function cellToU(c: CellObject): UCell | null {
  const f = c.f ? `=${c.f}` : undefined
  if (c.t === 'z' || c.t === 'e') return f ? { f } : null
  if (c.t === 'n') return { v: c.v as number, t: UCellType.NUMBER, ...(f ? { f } : {}) }
  if (c.t === 'b') return { v: c.v as boolean, t: UCellType.BOOLEAN, ...(f ? { f } : {}) }
  if (c.t === 'd') {
    // Una fecha se queda como número de serie de Excel, y se enseña con su formato de fecha.
    return { v: c.v instanceof Date ? dateSerial(c.v) : Number(c.v), t: UCellType.NUMBER, ...(f ? { f } : {}) }
  }
  const v = c.v == null ? '' : String(c.v)
  return v === '' && !f ? null : { v, t: UCellType.STRING, ...(f ? { f } : {}) }
}

/** Número de serie de Excel de una fecha (días desde el 30-12-1899, en hora local como hace SheetJS). */
export function dateSerial(d: Date): number {
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds())
  return (utc - Date.UTC(1899, 11, 30)) / 86_400_000
}

function sheetToU(X: Xlsx, ws: WorkSheet, name: string, i: number, hidden: boolean): USheet {
  const ref = ws['!ref']
  const range = ref ? X.utils.decode_range(ref) : { s: { r: 0, c: 0 }, e: { r: -1, c: -1 } }
  const lastRow = Math.min(range.e.r, EDIT_MAX_ROWS - 1)
  const lastCol = Math.min(range.e.c, EDIT_MAX_COLS - 1)
  const cellData: USheet['cellData'] = {}
  const dense = (ws as { '!data'?: CellObject[][] })['!data']
  for (let r = 0; r <= lastRow; r++) {
    for (let c = 0; c <= lastCol; c++) {
      const cell = dense ? dense[r]?.[c] : (ws[X.utils.encode_cell({ r, c })] as CellObject | undefined)
      if (!cell) continue
      const u = cellToU(cell)
      if (!u) continue
      ;(cellData[r] ??= {})[c] = u
    }
  }
  const mergeData = (ws['!merges'] ?? [])
    .filter((m) => m.s.r <= lastRow && m.s.c <= lastCol)
    .map((m) => ({ startRow: m.s.r, endRow: Math.min(m.e.r, lastRow), startColumn: m.s.c, endColumn: Math.min(m.e.c, lastCol) }))
  const columnData: USheet['columnData'] = {}
  ;(ws['!cols'] ?? []).forEach((col, c) => {
    const w = col?.wpx ?? (col?.wch ? Math.round(col.wch * 7 + 5) : 0)
    if (w && c <= lastCol) columnData[c] = { w }
  })
  return {
    id: `hoja-${i + 1}`,
    name,
    // Siempre con hueco para seguir escribiendo.
    rowCount: Math.max(lastRow + 1 + 50, 100),
    columnCount: Math.max(lastCol + 1 + 5, 26),
    cellData,
    mergeData,
    columnData,
    ...(hidden ? { hidden: 1 as const } : {})
  }
}

/** Del libro de SheetJS al de Univer. */
export function bookToUniver(X: Xlsx, wb: WorkBook, name: string, locale: string): UBook {
  const hidden = new Set((wb.Workbook?.Sheets ?? []).filter((s) => s.Hidden).map((s) => s.name))
  const sheets: Record<string, USheet> = {}
  const order: string[] = []
  wb.SheetNames.forEach((n, i) => {
    const s = sheetToU(X, wb.Sheets[n], n, i, hidden.has(n))
    sheets[s.id] = s
    order.push(s.id)
  })
  if (!order.length) {
    const s = sheetToU(X, {} as WorkSheet, 'Hoja 1', 0, false)
    sheets[s.id] = s
    order.push(s.id)
  }
  return { id: 'libro', name, appVersion: '1', locale, styles: {}, sheetOrder: order, sheets }
}

/** Una hoja de Univer vuelta a SheetJS (lo que guarda el editor). */
function uToSheet(X: Xlsx, s: USheet): WorkSheet {
  const ws: WorkSheet = {}
  let maxR = -1
  let maxC = -1
  for (const [rk, row] of Object.entries(s.cellData ?? {})) {
    const r = Number(rk)
    for (const [ck, cell] of Object.entries(row ?? {})) {
      const c = Number(ck)
      if (!cell) continue
      const f = typeof cell.f === 'string' && cell.f.startsWith('=') ? cell.f.slice(1) : undefined
      const v = cell.v
      if ((v == null || v === '') && !f) continue
      let out: CellObject
      if (typeof v === 'number' || cell.t === UCellType.NUMBER) out = { t: 'n', v: Number(v ?? 0) }
      else if (typeof v === 'boolean' || cell.t === UCellType.BOOLEAN) out = { t: 'b', v: v === true || v === 'TRUE' }
      else out = { t: 's', v: v == null ? '' : String(v) }
      if (f) out.f = f
      ws[X.utils.encode_cell({ r, c })] = out
      if (r > maxR) maxR = r
      if (c > maxC) maxC = c
    }
  }
  if (maxR >= 0) ws['!ref'] = X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
  const merges = (s.mergeData ?? []).map((m) => ({ s: { r: m.startRow, c: m.startColumn }, e: { r: m.endRow, c: m.endColumn } }))
  if (merges.length) ws['!merges'] = merges
  const cols = Object.entries(s.columnData ?? {})
  if (cols.length) {
    const list: Array<{ wpx?: number }> = []
    for (const [ck, col] of cols) if (col?.w) list[Number(ck)] = { wpx: col.w }
    ws['!cols'] = Array.from(list, (x) => x ?? {})
  }
  return ws
}

/** Del libro de Univer a uno de SheetJS, con las hojas en su orden. */
export function univerToBook(X: Xlsx, data: UBook): WorkBook {
  const wb = X.utils.book_new()
  const used = new Set<string>()
  const order = data.sheetOrder?.length ? data.sheetOrder : Object.keys(data.sheets ?? {})
  for (const id of order) {
    const s = data.sheets?.[id]
    if (!s) continue
    // Excel no admite nombres repetidos ni de más de 31 letras.
    let name = (s.name || `Hoja ${used.size + 1}`).slice(0, 31)
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${(s.name || 'Hoja').slice(0, 27)} (${n})`
    used.add(name.toLowerCase())
    X.utils.book_append_sheet(wb, uToSheet(X, s), name)
  }
  if (!wb.SheetNames.length) X.utils.book_append_sheet(wb, {}, 'Hoja 1')
  return wb
}

/** Los bytes del archivo guardado (CSV: solo la primera hoja, en UTF-8 con BOM para que Excel lea bien los acentos). */
export function writeBook(X: Xlsx, wb: WorkBook, format: SaveFormat): Uint8Array {
  if (format === 'csv') {
    const text = X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]])
    return new TextEncoder().encode(`﻿${text}`)
  }
  const out = X.write(wb, { type: 'array', bookType: format, compression: true }) as ArrayBuffer
  return new Uint8Array(out)
}

/** Bytes → base64 (para mandarlos al motor, también desde la web). */
export function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** Lee el libro entero para editarlo (la vista previa corta en 2.000 filas; aquí no se puede cortar nada). */
export function readBookForEdit(X: Xlsx, data: ArrayBuffer | string): WorkBook {
  if (typeof data === 'string') return X.read(data, { type: 'string', raw: true, dense: true })
  return X.read(new Uint8Array(data), { type: 'array', dense: true, cellDates: true, cellStyles: true, cellFormula: true })
}

/** Si alguna hoja pasa del tamaño que admite el editor (entonces no se edita, para no perder nada al guardar). */
export function tooBigToEdit(X: Xlsx, wb: WorkBook): boolean {
  return wb.SheetNames.some((n) => {
    const ref = wb.Sheets[n]?.['!ref']
    if (!ref) return false
    const r = X.utils.decode_range(ref)
    return r.e.r >= EDIT_MAX_ROWS || r.e.c >= EDIT_MAX_COLS
  })
}
