import { describe, expect, it } from 'vitest'
import type { InboxItem, Routine } from '@shared/types'
import type { NotaCalendario } from '@shared/calendario'
import { eventosCalendario, eventosEjemplo, proximosEventos, trozosGoogle } from './remolinoCalendario'

const DIA = new Date(2026, 11, 3, 12).getTime()
const base = { routines: [] as Routine[], inbox: [] as InboxItem[], from: DIA - 10 * 86_400_000, to: DIA + 10 * 86_400_000, now: DIA }

describe('calendario de Remolino', () => {
  it('junta avisos y notas por hora; el resumen del día sale como nota ya pasada', () => {
    const inbox = [{ id: 'i1', kind: 'question', title: 'Cliente pregunta', createdAt: DIA - 600_000 }] as unknown as InboxItem[]
    const notas: NotaCalendario[] = [{ id: 'n1', tipo: 'nota', at: DIA - 86_400_000, titulo: 'Resumen del día', texto: '2 tareas', agente: 'kywai', resumen: '2026-12-02', createdAt: DIA }]
    const ev = eventosCalendario({ ...base, inbox, notas })
    expect(ev.map((e) => [e.donde, e.tipo])).toEqual([
      ['nota', 'nota'],
      ['bandeja', 'clientes']
    ])
    expect(ev[0].hecho).toBe(true)
  })

  it('deja fuera lo que no cae en el mes', () => {
    const notas: NotaCalendario[] = [{ id: 'n1', tipo: 'nota', at: DIA + 40 * 86_400_000, titulo: 'Lejos', createdAt: DIA }]
    expect(eventosCalendario({ ...base, notas })).toEqual([])
  })

  it('el modo Demo trae ejemplos alrededor de hoy', () => {
    const ej = eventosEjemplo(DIA)
    expect(ej.length).toBeGreaterThan(3)
    expect(ej.every((e) => Math.abs(e.at - DIA) < 6 * 86_400_000)).toBe(true)
  })
})

describe('eventos de Google Calendar en la rejilla', () => {
  const dia = (d: number, h = 0): number => new Date(2026, 10, d, h).getTime()
  const deCuenta = { cuenta: 'ca', calendario: 'primary' }

  it('un evento con hora sale en su día; uno de varios días, como barra en cada día', () => {
    const vuelo = { ...deCuenta, id: 'ca:primary:v', googleId: 'v', titulo: 'Vuelo', at: dia(19, 22), fin: dia(20, 1) }
    const hotel = { ...deCuenta, id: 'ca:primary:h', googleId: 'h', titulo: 'Hotel', at: dia(14), fin: dia(20), todoElDia: true }
    expect(trozosGoogle(vuelo, '#111111', dia(1), dia(30), 0).map((e) => [e.dia ?? false, e.parte])).toEqual([[false, undefined]])
    expect(trozosGoogle(hotel, '#111111', dia(1), dia(30), 0).map((e) => e.parte)).toEqual(['inicio', 'medio', 'medio', 'medio', 'medio', 'fin'])
    const navidad = { ...deCuenta, id: 'ca:primary:n', googleId: 'n', titulo: 'Navidad', at: dia(25), fin: dia(26), todoElDia: true }
    expect(trozosGoogle(navidad, '#111111', dia(1), dia(30), 0).map((e) => [e.dia, e.parte, e.color])).toEqual([[true, 'solo', '#111111']])
  })

  it('las notas copiadas a mano de Google no se repiten, y los días enteros van primero', () => {
    const g = { ...deCuenta, id: 'ca:primary:g1', googleId: 'g1', titulo: 'Cena', at: dia(10, 20) }
    const fiesta = { ...deCuenta, id: 'ca:primary:f', googleId: 'f', titulo: 'Festivo', at: dia(10), fin: dia(11), todoElDia: true }
    const out = eventosCalendario({
      routines: [],
      inbox: [],
      notas: [{ id: 'n1', tipo: 'nota', at: dia(10, 20), titulo: 'Cena (copiada)', googleId: 'g1', createdAt: 0 }],
      google: { eventos: [g, fiesta], color: () => '#222222' },
      from: dia(1),
      to: dia(30),
      now: 0
    })
    expect(out.map((e) => e.titulo)).toEqual(['Festivo', 'Cena'])
  })
})

describe('«Próximo»: cada cosa una sola vez', () => {
  const repaso = { id: 'rep', name: 'Repaso de habilidades', request: '/repasar-habilidades', enabled: true, trigger: { type: 'weekly', days: [0], time: '03:30' }, createdAt: DIA } as unknown as Routine
  const mes = { ...base, from: DIA, to: DIA + 30 * 86_400_000 }
  const domingo = new Date(2026, 11, 6, 3, 30).getTime()

  it('una rutina semanal sale solo con su próxima vez, y deja sitio a lo demás', () => {
    const notas: NotaCalendario[] = [{ id: 'n1', tipo: 'recordatorio', at: DIA + 15 * 86_400_000, titulo: 'Llamar al banco', createdAt: DIA }]
    const todos = eventosCalendario({ ...mes, routines: [repaso], notas })
    expect(todos.filter((e) => e.titulo === repaso.name).length).toBeGreaterThan(2) // el calendario sí enseña cada domingo
    expect(proximosEventos(todos, DIA, 3).map((e) => [e.titulo, e.at])).toEqual([
      ['Repaso de habilidades', domingo],
      ['Llamar al banco', DIA + 15 * 86_400_000]
    ])
  })

  it('la misma cosa a la misma hora desde varias fuentes sale una vez', () => {
    const notas: NotaCalendario[] = [{ id: 'n1', tipo: 'recordatorio', at: domingo, titulo: 'repaso de  habilidades', createdAt: DIA }]
    const todos = eventosCalendario({ ...mes, routines: [repaso, { ...repaso, id: 'copia' }], notas })
    expect(proximosEventos(todos, DIA, 5).map((e) => e.at)).toEqual([domingo])
  })

  it('dos citas con el mismo nombre en días distintos se quedan las dos, por cercanía', () => {
    const notas: NotaCalendario[] = [5, 2].map((d) => ({ id: `n${d}`, tipo: 'recordatorio', at: DIA + d * 86_400_000, titulo: 'Dentista', createdAt: DIA }))
    expect(proximosEventos(eventosCalendario({ ...mes, notas }), DIA, 5).map((e) => e.id)).toEqual(['n-n2', 'n-n5'])
  })
})
