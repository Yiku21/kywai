import { describe, expect, it } from 'vitest'
import { addBoardNote, boardLines, boardNotes, clearBoard, MAX_BOARD_NOTES, MAX_NOTE_CHARS, MAX_NOTES_PER_TASK } from './teamBoard'

const base = { projectId: 'p1', runId: 'r1', taskTitle: 'Web', agentName: 'Claude' }

describe('pizarra del equipo', () => {
  it('cada tarea lee lo de los compañeros (también de otros chats del proyecto), no lo suyo ni otros proyectos', () => {
    const a = addBoardNote({ ...base, taskId: 'ta', text: '  cambio   src/api.ts  ' })!
    expect(a.text).toBe('cambio src/api.ts')
    addBoardNote({ ...base, runId: 'r2', taskId: 'tb', taskTitle: 'Móvil', agentName: 'Codex', text: 'la ruta es /v2/pagos' })
    addBoardNote({ ...base, projectId: 'otro', taskId: 'tc', text: 'no debería verse' })
    expect(boardNotes('p1', { exceptTaskId: 'ta' }).map((x) => x.text)).toEqual(['la ruta es /v2/pagos'])
    expect(boardNotes('p1', { exceptTaskId: 'tb' }).map((x) => x.text)).toEqual(['cambio src/api.ts'])
    expect(boardLines(boardNotes('p1', { exceptTaskId: 'ta' }), 'r1')[0]).toMatch(/Codex \(«Móvil», otro chat\): la ruta es \/v2\/pagos/)
    // Solo las nuevas desde la última lectura.
    const after = boardNotes('p1').at(-1)!.n
    expect(boardNotes('p1', { after })).toEqual([])
    clearBoard('r1')
    clearBoard('r2')
    expect(boardNotes('p1')).toEqual([])
    clearBoard('r1')
  })

  it('sin repetidos, vacíos ni chats: tope por tarea, por proyecto y de largo', () => {
    expect(addBoardNote({ ...base, taskId: 't1', text: ' ' })).toBeNull()
    expect(addBoardNote({ ...base, taskId: 't1', text: 'x'.repeat(MAX_NOTE_CHARS + 50) })!.text).toHaveLength(MAX_NOTE_CHARS)
    expect(addBoardNote({ ...base, taskId: 't2', text: 'hola equipo' })).not.toBeNull()
    expect(addBoardNote({ ...base, taskId: 't2', text: 'hola equipo' })).toBeNull()
    for (let i = 1; i < MAX_NOTES_PER_TASK; i++) addBoardNote({ ...base, taskId: 't2', text: `nota ${i}` })
    expect(addBoardNote({ ...base, taskId: 't2', text: 'una más' })).toBeNull()
    // Lo que apunta kywai al terminar entra aunque la tarea ya apuntara bastante.
    expect(addBoardNote({ ...base, taskId: 't2', text: 'Terminó «Web»', auto: true })).not.toBeNull()
    for (let i = 0; i < MAX_BOARD_NOTES + 5; i++) addBoardNote({ ...base, taskId: `x${i}`, text: `aviso ${i}` })
    const all = boardNotes('p1')
    expect(all).toHaveLength(MAX_BOARD_NOTES)
    expect(all.at(-1)!.text).toBe(`aviso ${MAX_BOARD_NOTES + 4}`)
    clearBoard('r1')
  })

  it('aunque se caigan sus notas viejas, una tarea no recupera su cupo ni repite lo que dijo', () => {
    for (let i = 0; i < MAX_NOTES_PER_TASK; i++) addBoardNote({ ...base, taskId: 'charlatana', text: `nota ${i}` })
    // Otros chats del proyecto llenan la pizarra y se caen las notas de la charlatana.
    for (let i = 0; i < MAX_BOARD_NOTES; i++) addBoardNote({ ...base, runId: 'r2', taskId: `otra${i}`, text: `aviso ${i}` })
    expect(boardNotes('p1').some((x) => x.taskId === 'charlatana')).toBe(false)
    expect(addBoardNote({ ...base, taskId: 'charlatana', text: 'otra más' })).toBeNull()
    expect(addBoardNote({ ...base, taskId: 'otra0', runId: 'r2', text: 'aviso 0' })).toBeNull()
    // Al terminar su petición se olvida la cuenta.
    clearBoard('r1')
    expect(addBoardNote({ ...base, taskId: 'charlatana', text: 'otra más' })).not.toBeNull()
    clearBoard('r1')
    clearBoard('r2')
  })
})
