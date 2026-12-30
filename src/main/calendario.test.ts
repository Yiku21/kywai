import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CoworkEvent } from '@shared/types'
import { tapEvents } from './events'
import { initInbox, openInbox } from './inbox'
import * as store from './projects'
import { apuntarTarea, avisarRecordatorios, borrarNota, crearNota, guardarZona, initCalendario, notasCalendario, resumirDias, stopCalendario, zonaCalendario } from './calendario'
import type { Task } from '@shared/types'

let dir = ''
let projectId = ''
let events: CoworkEvent[] = []
let untap: () => void = () => undefined

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cowork-calendario-'))
  store.initProjects(dir)
  initInbox(dir)
  projectId = store.createProject('Calendario').id
  events = []
  untap = tapEvents((e) => void events.push(e))
})

afterEach(() => {
  untap()
  stopCalendario()
  rmSync(dir, { recursive: true, force: true })
})

describe('calendario del proyecto', () => {
  it('crea, avisa a su hora y no repite el aviso', () => {
    const now = Date.UTC(2026, 11, 8, 12)
    crearNota(projectId, { tipo: 'nota', at: now + 3_600_000, titulo: 'Llamar a Ana' }, {}, now)
    const r = crearNota(projectId, { tipo: 'recordatorio', at: now + 60_000, titulo: 'Dentista' }, { agente: 'Hermes' }, now)
    expect(notasCalendario(projectId).map((n) => n.titulo)).toEqual(['Dentista', 'Llamar a Ana'])
    expect(events.filter((e) => e.kind === 'calendario.updated')).toHaveLength(2)
    expect(avisarRecordatorios(now)).toBe(0)
    expect(avisarRecordatorios(now + 61_000)).toBe(1)
    expect(avisarRecordatorios(now + 120_000)).toBe(0)
    expect(openInbox().find((i) => i.kind === 'reminder')?.title).toContain('Dentista')
    expect(notasCalendario(projectId).find((n) => n.id === r.id)?.avisado).toBe(now + 61_000)
  })

  it('un recordatorio para una hora pasada no avisa', () => {
    const now = Date.UTC(2026, 11, 8, 12)
    crearNota(projectId, { tipo: 'recordatorio', at: now - 60_000, titulo: 'Ya pasó' }, {}, now)
    expect(avisarRecordatorios(now)).toBe(0)
  })

  it('lo de Google Calendar no se repite y un agente no borra lo del usuario', () => {
    const a = crearNota(projectId, { tipo: 'nota', at: 1000, titulo: 'Reunión' }, { googleId: 'g1' })
    const b = crearNota(projectId, { tipo: 'nota', at: 2000, titulo: 'Reunión movida' }, { googleId: 'g1' })
    expect(b.id).toBe(a.id)
    expect(notasCalendario(projectId)).toHaveLength(1)
    const mia = crearNota(projectId, { tipo: 'nota', at: 3000, titulo: 'Mía' })
    expect(() => borrarNota(projectId, mia.id, { soloAgentes: true })).toThrow()
    borrarNota(projectId, a.id, { soloAgentes: true })
    borrarNota(projectId, mia.id)
    expect(notasCalendario(projectId)).toHaveLength(0)
  })

  it('guarda la zona horaria solo si es válida', () => {
    guardarZona(projectId, 'nada/../x')
    expect(zonaCalendario(projectId)).toBeNull()
    guardarZona(projectId, 'America/Chicago')
    expect(zonaCalendario(projectId)).toBe('America/Chicago')
  })
})

describe('el campo "calendario" del plan', () => {
  it('se queda solo con lo que tiene tipo, cuándo y título', async () => {
    const { parsePlan } = await import('./plan')
    const p = parsePlan(JSON.stringify({ reply: 'Apuntado', tasks: [], calendario: [{ tipo: 'recordatorio', cuando: '2026-12-10T10:00', titulo: 'Dentista' }, { tipo: 'nota', titulo: 'sin fecha' }, { tipo: 'x', cuando: '2026-12-10', titulo: 'y' }] }))
    expect(p.calendario).toEqual([{ tipo: 'recordatorio', cuando: '2026-12-10T10:00', titulo: 'Dentista' }])
  })

  const tarea = (id: string, seq: number, title: string, status: Task['status'], fin: number, extra: Partial<Task> = {}): Task =>
    ({ id, seq, projectId, runId: 'r', title, description: '', agentId: 'claude', dependsOn: [], status, difficulty: 'easy', createdAt: fin - 600_000, startedAt: fin - 600_000, finishedAt: fin, artifactIds: [], ...extra }) as unknown as Task

  it('al acabar el día junta las tareas en una sola nota «Resumen del día», en palabras, con su informe', async () => {
    guardarZona(projectId, 'America/Chicago')
    // 8 dic 2026, 10:00 y 15:00 en Chicago (UTC-6).
    const a = Date.UTC(2026, 11, 8, 16)
    const b = Date.UTC(2026, 11, 8, 21)
    const hecha = tarea('t1', 1, 'Limpiar el disco', 'done', a, { result: 'Borré 3 GB de archivos temporales.', trail: [{ path: 'scripts/limpiar.sh', n: 1, at: a }], changes: { before: 'x', after: 'y', files: 1, add: 4, del: 0 } })
    expect(apuntarTarea(hecha, a)).toBe(true)
    expect(apuntarTarea(hecha, a)).toBe(false)
    expect(apuntarTarea(tarea('t2', 2, '¿Revisar el móvil?', 'failed', b, { error: 'No encontré el móvil conectado.' }), b)).toBe(true)
    expect(apuntarTarea(tarea('t3', 3, 'En marcha', 'running', b), b)).toBe(false)
    // Una vieja que se vuelve a enviar al abrir un chat no cuenta.
    expect(apuntarTarea(tarea('t4', 4, 'Vieja', 'done', a - 86_400_000), b)).toBe(false)
    // Mientras dura el día no se escribe nada.
    expect(await resumirDias(Date.UTC(2026, 11, 9, 5))).toBe(0)
    expect(notasCalendario(projectId)).toHaveLength(0)
    // 9 dic 00:30 en Chicago: el día 8 ya acabó.
    expect(await resumirDias(Date.UTC(2026, 11, 9, 6, 30))).toBe(1)
    const [r] = notasCalendario(projectId)
    expect(r).toMatchObject({ tipo: 'nota', titulo: 'Resumen del día', agente: 'kywai', resumen: '2026-12-08', at: Date.UTC(2026, 11, 9, 5, 59), informe: 'resumenes-del-dia/2026-12-08.md' })
    // Sin quien redacte: frases normales, sin viñetas ni números de tarea.
    expect(r!.texto).toContain('Ese día se terminó 1 encargo, con unos 20 min de trabajo.')
    expect(r!.texto).toContain('Los encargos fueron: limpiar el disco.')
    expect(r!.texto).toContain('No salió bien: revisar el móvil.')
    expect(r!.texto).not.toMatch(/•|#1/)
    expect(r!.informePdf).toBeUndefined()
    const md = readFileSync(join(store.workRoot(projectId), r!.informe!), 'utf8')
    expect(md).toContain('# Resumen del día')
    expect(md).toContain('### #1 Limpiar el disco')
    expect(md).toContain('Borré 3 GB de archivos temporales.')
    expect(md).toContain('`scripts/limpiar.sh`')
    expect(md).toContain('No encontré el móvil conectado.')
    expect(await resumirDias(Date.UTC(2026, 11, 9, 7))).toBe(0)
    expect(store.getProject(projectId).calendarioDiario).toEqual([])
  })

  it('la vista rápida la redacta quien coordina y el informe sale también en PDF', async () => {
    let pedido = ''
    initCalendario({
      firstCheckMs: 3_600_000,
      redactar: async (p) => ((pedido = p), '- Hoy se dejó el disco limpio: se borraron 3 GB de temporales y el equipo va más suelto.'),
      aPdf: async (html, pdf) => existsSync(html) && (await import('node:fs')).writeFileSync(pdf, '%PDF') === undefined,
      nombreAgente: () => 'Claude'
    })
    guardarZona(projectId, 'America/Chicago')
    const a = Date.UTC(2026, 11, 8, 16)
    apuntarTarea(tarea('t1', 1, 'Limpiar el disco', 'done', a, { result: 'Borré 3 GB.' }), a)
    expect(await resumirDias(Date.UTC(2026, 11, 9, 6, 30))).toBe(1)
    const [r] = notasCalendario(projectId)
    expect(r!.texto).toBe('Hoy se dejó el disco limpio: se borraron 3 GB de temporales y el equipo va más suelto.')
    expect(r!.informePdf).toBe('resumenes-del-dia/2026-12-08.pdf')
    expect(existsSync(join(store.workRoot(projectId), r!.informePdf!))).toBe(true)
    expect(pedido).toContain('Limpiar el disco')
    expect(pedido).toContain('Borré 3 GB.')
    expect(readFileSync(join(store.workRoot(projectId), r!.informe!), 'utf8')).toContain('Lo hizo: Claude')
  })
})
