import { describe, expect, it } from 'vitest'
import * as X from 'xlsx'
import { bookToUniver, copyName, EDIT_MAX_ROWS, readBookForEdit, saveFormatFor, tooBigToEdit, univerToBook, UCellType, writeBook } from './sheetEdit'

function book(): ArrayBuffer {
  const ws = X.utils.aoa_to_sheet([
    ['Mes', 'Ingresos', 'Total'],
    ['Enero', 1000.5, true],
    ['Febrero', 250, null]
  ])
  ws.C3 = { t: 'n', v: 1250.5, f: 'SUM(B2:B3)' }
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }]
  ws['!cols'] = [{ wpx: 140 }]
  const wb = X.utils.book_new()
  X.utils.book_append_sheet(wb, ws, 'Ventas')
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['nota']]), 'Notas')
  return X.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('editar hojas de cálculo', () => {
  it('pasa el libro a Univer con valores, fórmulas, combinadas y anchos', () => {
    const u = bookToUniver(X, readBookForEdit(X, book()), 'ventas.xlsx', 'esES')
    expect(u.sheetOrder.map((id) => u.sheets[id].name)).toEqual(['Ventas', 'Notas'])
    const s = u.sheets[u.sheetOrder[0]]
    expect(s.cellData[0][0]).toEqual({ v: 'Mes', t: UCellType.STRING })
    expect(s.cellData[1][1]).toEqual({ v: 1000.5, t: UCellType.NUMBER })
    expect(s.cellData[1][2]).toEqual({ v: true, t: UCellType.BOOLEAN })
    expect(s.cellData[2][2]).toEqual({ v: 1250.5, t: UCellType.NUMBER, f: '=SUM(B2:B3)' })
    expect(s.mergeData).toEqual([{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 1 }])
    expect(s.columnData[0]).toEqual({ w: 140 })
    expect(s.rowCount).toBeGreaterThanOrEqual(100)
  })

  it('lo editado vuelve a ser un Excel que se abre igual', () => {
    const u = bookToUniver(X, readBookForEdit(X, book()), 'ventas.xlsx', 'esES')
    const s = u.sheets[u.sheetOrder[0]]
    s.cellData[3] = { 0: { v: 'Marzo', t: UCellType.STRING }, 1: { v: 99, t: UCellType.NUMBER } }
    const bytes = writeBook(X, univerToBook(X, u), 'xlsx')
    const back = X.read(bytes, { type: 'array', cellFormula: true })
    const ws = back.Sheets.Ventas
    expect(back.SheetNames).toEqual(['Ventas', 'Notas'])
    expect(ws.A4.v).toBe('Marzo')
    expect(ws.B4.v).toBe(99)
    expect(ws.C3.f).toBe('SUM(B2:B3)')
    expect(ws['!merges']).toEqual([{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }])
  })

  it('un CSV se guarda como CSV con acentos', () => {
    const u = bookToUniver(X, readBookForEdit(X, 'nombre,edad\nÁlvaro,30\n'), 'gente.csv', 'esES')
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(writeBook(X, univerToBook(X, u), 'csv'))
    expect(text).toBe('﻿nombre,edad\nÁlvaro,30')
  })

  it('no repite nombres de hoja al guardar', () => {
    const u = bookToUniver(X, readBookForEdit(X, book()), 'x.xlsx', 'esES')
    u.sheets[u.sheetOrder[1]].name = 'ventas'
    expect(univerToBook(X, u).SheetNames).toEqual(['Ventas', 'ventas (2)'])
  })

  it('no edita libros más grandes de lo que admite el editor', () => {
    const ws = X.utils.aoa_to_sheet([['a']])
    ws['!ref'] = `A1:A${EDIT_MAX_ROWS + 1}`
    const wb = X.utils.book_new()
    X.utils.book_append_sheet(wb, ws, 'Grande')
    expect(tooBigToEdit(X, wb)).toBe(true)
    expect(tooBigToEdit(X, readBookForEdit(X, book()))).toBe(false)
  })

  it('pone nombre a la copia y elige el formato', () => {
    expect(copyName('ventas.xlsx', 'xlsx')).toBe('ventas (editado).xlsx')
    expect(copyName('ventas (editado).xlsx', 'xlsx')).toBe('ventas (editado).xlsx')
    expect(copyName('cuentas.numbers', saveFormatFor('cuentas.numbers'))).toBe('cuentas (editado).xlsx')
    expect(saveFormatFor('datos.CSV')).toBe('csv')
    expect(saveFormatFor('viejo.xls')).toBe('xls')
  })
})
