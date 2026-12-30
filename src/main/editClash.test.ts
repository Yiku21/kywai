import { describe, expect, it } from 'vitest'
import { editedPathsFromTrace, noteEdit, releaseEdits } from './editClash'

describe('dos agentes en el mismo archivo', () => {
  it('saca la ruta de las herramientas de escribir y editar, no de las de leer', () => {
    expect(editedPathsFromTrace({ type: 'tool', tool: 'edit', title: 'Editando app.ts', body: '/p/src/app.ts\n\n- a\n+ b' })).toEqual(['/p/src/app.ts'])
    expect(editedPathsFromTrace({ type: 'tool', tool: 'write', title: 'Creando x', body: 'src/x.ts\n\nhola' })).toEqual(['src/x.ts'])
    // Codex: una línea por archivo; lo borrado no cuenta.
    expect(editedPathsFromTrace({ type: 'tool', tool: 'edit', title: 'Editando', body: 'cambiado: /p/a.ts\nnuevo: /p/b.ts\nborrado: /p/c.ts' })).toEqual(['/p/a.ts', '/p/b.ts'])
    expect(editedPathsFromTrace({ type: 'tool', tool: 'read', title: 'Leyendo', body: '/p/a.ts' })).toEqual([])
    expect(editedPathsFromTrace({ type: 'text', text: 'x' })).toEqual([])
  })

  it('avisa una vez por pareja y archivo, y olvida la tarea al terminar', () => {
    expect(noteEdit('p1', 't1', 'Claude', 'src/app.ts')).toBeNull()
    expect(noteEdit('p1', 't1', 'Claude', 'src/app.ts')).toBeNull()
    // Otro proyecto no cuenta.
    expect(noteEdit('p2', 't9', 'Gemini', 'src/app.ts')).toBeNull()
    expect(noteEdit('p1', 't2', 'Codex', 'src/app.ts')).toEqual({ file: 'src/app.ts', by: { taskId: 't2', agentName: 'Codex' }, others: [{ taskId: 't1', agentName: 'Claude' }] })
    expect(noteEdit('p1', 't2', 'Codex', 'src/app.ts')).toBeNull()
    expect(noteEdit('p1', 't1', 'Claude', 'src/app.ts')).toBeNull()
    // Otro archivo, aviso aparte.
    noteEdit('p1', 't1', 'Claude', 'README.md')
    expect(noteEdit('p1', 't2', 'Codex', 'README.md')?.others).toEqual([{ taskId: 't1', agentName: 'Claude' }])
    releaseEdits('t1')
    expect(noteEdit('p1', 't2', 'Codex', 'src/app.ts')).toBeNull()
    expect(noteEdit('p1', 't3', 'Hermes', 'src/app.ts')?.others).toEqual([{ taskId: 't2', agentName: 'Codex' }])
    releaseEdits('t2')
    releaseEdits('t3')
    releaseEdits('t9')
  })
})
