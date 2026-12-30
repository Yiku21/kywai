// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { BoardCard } from '@shared/board'
import type { TurnoNoche as Ajustes } from '@shared/turnoNoche'
import type { QuotaInfo } from '@shared/types'
import { TurnoNoche, type ResumenDeNoche, type TarjetaDeNoche } from './turnoNoche'
import { resumenDeNoche } from './turnoNocheAviso'

const h = (n: number, dia = 28): number => Date.UTC(2026, 11, dia, n)
let dir = ''
let ajustes: Ajustes | null
let cartas: TarjetaDeNoche[]
let queda: number
let paradas: string[]
let resumenes: ResumenDeNoche[]
let empezados: number

const carta = (id: string, extra: Partial<BoardCard> = {}): TarjetaDeNoche => ({ projectId: 'p1', card: { id, text: `Tarea ${id}`, status: 'todo', createdAt: 1, night: true, ...extra } })
const nuevo = (): TurnoNoche =>
  new TurnoNoche(join(dir, 'turno-noche.json'), {
    ajustes: () => ajustes,
    tarjetas: () => cartas,
    cuotas: async () => [{ id: 'claude', label: 'Claude', remainingPct: queda } as QuotaInfo],
    parar: (t) => paradas.push(t.card.id),
    empezar: () => empezados++,
    resumen: (r) => resumenes.push(r)
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-noche-'))
  ajustes = { desde: 23, hasta: 7, tope: 20, zona: 'UTC' }
  cartas = [carta('a'), carta('b')]
  queda = 80
  paradas = []
  resumenes = []
  empezados = 0
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('TurnoNoche', () => {
  it('apagado, de día o sin tarjetas no abre', async () => {
    const t = nuevo()
    await t.mirar(h(15))
    expect(t.abierto(h(15))).toBe(false)
    ajustes = null
    await t.mirar(h(23))
    expect(t.abierto(h(23))).toBe(false)
    ajustes = { desde: 23, hasta: 7, tope: 20, zona: 'UTC' }
    cartas = [carta('a', { ask: [] })]
    await t.mirar(h(23))
    expect(empezados).toBe(0)
  })

  it('abre a su hora y deja un solo resumen al acabar', async () => {
    const t = nuevo()
    await t.mirar(h(23))
    expect(t.abierto(h(23))).toBe(true)
    expect(empezados).toBe(1)
    cartas = [carta('a', { status: 'done', startedAt: h(23) + 1 }), carta('b')]
    queda = 74
    await t.mirar(h(3, 29))
    expect(resumenes).toHaveLength(0)
    await t.mirar(h(7, 29))
    await t.mirar(h(8, 29))
    expect(resumenes).toHaveLength(1)
    expect(resumenes[0]).toMatchObject({ quedan: 1, gasto: [{ label: 'Claude', pct: 6 }] })
    expect(resumenes[0]!.hechas.map((x) => x.card.id)).toEqual(['a'])
  })

  it('al llegar al tope para la que está en marcha una sola vez y no coge más', async () => {
    const t = nuevo()
    await t.mirar(h(23))
    cartas = [carta('a', { status: 'doing', startedAt: h(23) + 1, runId: 'r1' }), carta('b')]
    queda = 59
    await t.mirar(h(1, 29))
    await t.mirar(h(2, 29))
    expect(paradas).toEqual(['a'])
    expect(t.abierto(h(2, 29))).toBe(false)
    expect(t.velando(h(2, 29))).toBe(false)
  })

  it('reiniciar a media noche no pone el gasto a cero', async () => {
    await nuevo().mirar(h(23))
    queda = 65
    const t = nuevo()
    expect(t.abierto(h(1, 29))).toBe(true)
    await t.mirar(h(1, 29))
    queda = 60
    await t.mirar(h(2, 29))
    expect(t.abierto(h(2, 29))).toBe(false)
  })

  it('la que sigue en marcha pasada la hora retrasa el resumen', async () => {
    const t = nuevo()
    await t.mirar(h(23))
    cartas = [carta('a', { status: 'doing', startedAt: h(23) + 1, runId: 'r1' })]
    await t.mirar(h(7, 29))
    expect(resumenes).toHaveLength(0)
    cartas = [carta('a', { status: 'failed', startedAt: h(23) + 1, runId: 'r1' })]
    await t.mirar(h(8, 29))
    expect(resumenes[0]!.fallidas).toHaveLength(1)
  })

  it('si kywai estuvo cerrado, el turno de otra noche no cuenta para esta', async () => {
    await nuevo().mirar(h(23))
    queda = 40
    const t = nuevo()
    expect(t.abierto(h(23, 29))).toBe(false)
    await t.mirar(h(23, 29))
    expect(t.abierto(h(23, 29))).toBe(true)
    expect(resumenes).toHaveLength(0)
  })

  it('mantiene despierto el equipo unas horas antes, salvo con el tablero en pausa', () => {
    const t = nuevo()
    expect(t.velando(h(20))).toBe(true)
    expect(t.velando(h(12))).toBe(false)
    cartas = [{ ...carta('a'), paused: true }]
    expect(t.velando(h(20))).toBe(false)
  })

  it('el aviso nombra lo hecho, el gasto y por qué paró', () => {
    const r = resumenDeNoche({ hechas: [carta('a')], fallidas: [carta('b')], esperan: [], quedan: 2, gasto: [{ label: 'Claude', pct: 20 }], tope: 'Claude' })
    expect(r.projectId).toBe('p1')
    const txt = JSON.stringify(r.detail)
    expect(txt).toContain('✓ Tarea a')
    expect(txt).toContain('✗ Tarea b')
    expect(txt).toContain('Claude 20 %')
  })
})
