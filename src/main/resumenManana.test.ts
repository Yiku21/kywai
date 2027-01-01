import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderMsg } from '@shared/i18n'
import { resumenValido, tocaResumen, type AjustesDeResumen } from '@shared/resumenManana'
import type { InboxItem, Task } from '@shared/types'
import type { InboxInput } from './inbox'
import { escribirResumen, ResumenManana, type DatosDeResumen } from './resumenManana'

const NADA: DatosDeResumen = { tareas: [], inbox: [], notas: 0, gasto: { tokens: 0, cached: 0, usd: 0, approx: false, calls: 0 } }
const texto = (i: InboxInput): string => [i.title, ...(Array.isArray(i.detail) ? i.detail : [i.detail])].map((x) => (x ? renderMsg(x) : '')).join('\n')
const zona = 'America/Chicago'
/** 31 dic 2026 a esa hora de Chicago (UTC-6). */
const a = (h: number, m = 0, dia = 31): number => Date.UTC(2026, 11, dia, h + 6, m)

describe('resumen de mañana', () => {
  it('solo valen horas de verdad', () => {
    expect(resumenValido({ hora: '08:30', zona })).toEqual({ hora: '08:30', zona })
    expect(resumenValido({ hora: '24:00' })).toBeNull()
    expect(resumenValido(null)).toBeNull()
  })

  it('toca una vez al día, en la zona de la persona, también si kywai se abre más tarde', () => {
    const aj = { hora: '08:00', zona }
    expect(tocaResumen(aj, undefined, a(7, 59))).toBe(false)
    expect(tocaResumen(aj, '2026-12-30', a(11))).toBe(true)
    expect(tocaResumen(aj, '2026-12-31', a(11))).toBe(false)
  })

  it('cuenta lo hecho, lo bloqueado, lo que espera tu decisión y el gasto', () => {
    const t = (id: string, status: string, title: string): { projectName: string; task: Task } => ({ projectName: 'Tienda', task: { id, status, title, finishedAt: 1 } as Task })
    const i = (id: string, kind: string, title: string, taskId?: string): InboxItem => ({ id, kind, title, taskId, actions: [], createdAt: 1 }) as unknown as InboxItem
    const out = texto(escribirResumen({
      tareas: [t('1', 'done', 'Carrito'), t('2', 'failed', 'Pagos'), t('3', 'failed', 'Correo')],
      inbox: [i('a', 'failed', 'Falló «Pagos»', '2'), i('b', 'plan', 'Aprueba el plan'), i('c', 'reminder', 'Dentista'), { ...i('d', 'question', 'Vieja'), resolvedAt: 2 }],
      notas: 2,
      gasto: { tokens: 1500, cached: 0, usd: 0.4, approx: false, calls: 3 }
    }, '2026-12-31'))
    expect(out).toContain('Hecho: 1 · Bloqueado: 2 · Por decidir: 1')
    expect(out).toContain('✓ Tienda: Carrito')
    expect(out).toContain('✗ Falló «Pagos»')
    expect(out).toContain('✗ Tienda: Correo')
    expect(out).toContain('… Aprueba el plan')
    expect(out).toContain('por compartir: 2')
    expect(out).toContain('0.40 $')
    expect(out).not.toMatch(/Dentista|Vieja/)
  })

  it('apagado no sale nunca; al encenderlo tarde empieza mañana; tras reiniciar no se repite', () => {
    const archivo = join(mkdtempSync(join(tmpdir(), 'kywai-resumen-')), 'resumen.json')
    let aj: AjustesDeResumen | null = null
    const avisos: InboxInput[] = []
    const desde: number[] = []
    const crear = (): ResumenManana => new ResumenManana(archivo, { ajustes: () => aj, datos: (d) => (desde.push(d), NADA), avisar: (x) => void avisos.push(x) })
    const r = crear()
    expect(r.mirar(a(12))).toBe(false)
    aj = { hora: '08:00', zona }
    r.cambio(a(12))
    expect(r.mirar(a(12, 1))).toBe(false)
    expect(r.mirar(a(8, 0, 32))).toBe(true)
    expect(crear().mirar(a(9, 0, 32))).toBe(false)
    expect(avisos).toHaveLength(1)
    // El siguiente cuenta desde el anterior.
    crear().mirar(a(8, 5, 33))
    expect(desde.at(-1)).toBe(a(8, 0, 32))
    r.ahora(a(10, 0, 33))
    expect(avisos).toHaveLength(3)
  })
})
