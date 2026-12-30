import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { Artifact, ChatMessage, Task } from '@shared/types'
import type { Board, BoardCard } from '@shared/board'
import { ConversationScope, conversationOnly, currentData, emptySlice, useBoard, useCowork, useData, type DataSlice } from '../cowork'

function task(id: string, runId: string): Task {
  return { id, runId, projectId: 'p', title: id, description: '', agentId: 'agent', dependsOn: [], status: 'done', difficulty: 'easy', createdAt: 0, artifactIds: [] }
}

function artifact(id: string, taskId?: string): Artifact {
  return { id, taskId, projectId: 'p', name: id, relPath: id, kind: 'text', size: 1, createdAt: 0 }
}

function message(id: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id, projectId: 'p', author: { type: 'user' }, text: '', createdAt: 0, ...extra }
}

function fixture(): DataSlice {
  const tasks = [task('a', 'run-a'), task('run-only', 'run-a'), task('by-id', 'older-run'), task('b', 'run-b'), task('no-run', '')]
  const artifacts = [artifact('result-a', 'a'), artifact('result-run', 'run-only'), artifact('result-id', 'by-id'), artifact('direct', 'b'), artifact('foreign', 'b'), artifact('unlinked'), artifact('attachment'), artifact('inherited', 'toString')]
  return {
    ...emptySlice(DEFAULT_CONFIG),
    project: { id: 'p', name: 'Proyecto', dir: '/proyecto', createdAt: 0, updatedAt: 0 },
    conversation: { id: 'conversation-a', title: 'A', createdAt: 0 },
    tasks: Object.fromEntries(tasks.map((t) => [t.id, t])),
    artifacts: Object.fromEntries(artifacts.map((a) => [a.id, a])),
    messages: [
      message('a', { runId: 'run-a', taskIds: ['by-id'], artifactIds: ['direct'] }),
      message('without-run', { attachments: [{ id: 'attachment', name: 'adjunto', relPath: 'adjunto', mime: 'text/plain', size: 1 }] })
    ]
  }
}

function boardFixture(): Board {
  const card = (id: string, runId?: string): BoardCard => ({ id, text: id, status: runId ? 'done' : 'todo', runId, createdAt: 0 })
  return { projectId: 'p', paused: true, cards: [card('card-a', 'run-a'), card('card-b', 'run-b'), card('todo'), card('empty-run', '')] }
}

describe('conversationOnly', () => {
  it('incluye tareas por id o runId y resultados por tarea o artifactIds del mensaje', () => {
    const filtered = conversationOnly(fixture())
    expect(Object.keys(filtered.tasks)).toEqual(['a', 'run-only', 'by-id'])
    expect(Object.keys(filtered.artifacts)).toEqual(['result-a', 'result-run', 'result-id', 'direct'])
  })

  it('conserva los resultados de tareas que solo entran por runId', () => {
    const data = fixture()
    data.messages = [message('run', { runId: 'run-a' })]
    const filtered = conversationOnly(data)
    expect(Object.keys(filtered.tasks)).toEqual(['a', 'run-only'])
    expect(Object.keys(filtered.artifacts)).toEqual(['result-a', 'result-run'])
  })

  it('los mensajes sin runId no incluyen tareas sin runId ni adjuntos como resultados', () => {
    const data = fixture()
    data.messages = [data.messages[1]]
    expect(conversationOnly(data).tasks).toEqual({})
    expect(conversationOnly(data).artifacts).toEqual({})
  })

  it('una conversación vacía no recibe tareas ni resultados de otras conversaciones', () => {
    const data = { ...fixture(), messages: [] }
    expect(conversationOnly(data).tasks).toEqual({})
    expect(conversationOnly(data).artifacts).toEqual({})
  })

  it('mantiene referencias estables sin modificar los datos de oficina y chat', () => {
    const data = fixture()
    const original = structuredClone(data)
    const filtered = conversationOnly(data)
    expect(conversationOnly(data)).toBe(filtered)
    expect(filtered.messages).toBe(data.messages)
    expect(filtered.agents).toBe(data.agents)
    expect(filtered.runtimes).toBe(data.runtimes)
    expect(filtered.attachments).toBe(data.attachments)
    expect(filtered.tasks['run-only']).toBe(data.tasks['run-only'])
    expect(filtered.artifacts['result-run']).toBe(data.artifacts['result-run'])
    expect(data).toEqual(original)
  })
})

describe('selectores con ConversationScope', () => {
  let previous: ReturnType<typeof useCowork.getState>
  let root: Root
  let host: HTMLDivElement
  let data: DataSlice
  let board: Board
  let visible: DataSlice
  let visibleBoard: Board | undefined
  let outside: DataSlice

  function View() {
    visible = useData((d) => d)
    visibleBoard = useBoard('p')
    return null
  }

  function Office() {
    outside = useData((d) => d)
    return null
  }

  function show(only: boolean) {
    act(() => root.render(<><Office /><ConversationScope.Provider value={only}><View /></ConversationScope.Provider></>))
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    previous = useCowork.getState()
    data = fixture()
    board = boardFixture()
    useCowork.setState({ mode: 'live', live: data, boards: { p: board } })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    useCowork.setState(previous, true)
    vi.unstubAllGlobals()
  })

  it('esta conversación filtra Tareas, Resultados y Tablero y conserva tarjetas aún sin runId', () => {
    show(true)
    expect(Object.keys(visible.tasks)).toEqual(['a', 'run-only', 'by-id'])
    expect(Object.keys(visible.artifacts)).toEqual(['result-a', 'result-run', 'result-id', 'direct'])
    expect(visibleBoard?.cards.map((c) => c.id)).toEqual(['card-a', 'todo', 'empty-run'])
    expect(visibleBoard?.paused).toBe(true)
    expect(outside).toBe(data)
    expect(currentData()).toBe(data)
    expect(useCowork.getState().boards.p).toBe(board)
  })

  it('una tarjeta del turno de noche se ve aunque se haga en su propio hilo', () => {
    useCowork.setState({ boards: { p: { ...board, cards: [{ id: 'noche', text: 'x', status: 'doing', createdAt: 1, night: true, runId: 'de-otro-hilo', conversationId: 'h1' }] } } })
    show(true)
    expect(visibleBoard?.cards.map((c) => c.id)).toEqual(['noche'])
  })

  it('proyecto devuelve todo y permite volver a esta conversación sin datos antiguos', () => {
    show(true)
    const filtered = visible
    const filteredBoard = visibleBoard
    show(false)
    expect(visible).toBe(data)
    expect(visibleBoard).toBe(board)
    show(true)
    expect(visible).toBe(filtered)
    expect(visibleBoard).toBe(filteredBoard)
  })

  it('fuera del contexto mantiene todos los datos para oficina y chat', () => {
    act(() => root.render(<View />))
    expect(visible).toBe(data)
    expect(visibleBoard).toBe(board)
  })

  it.each(['live', 'demo'] as const)('al cambiar de conversación o vaciarla recalcula el filtro en %s', (mode) => {
    act(() => useCowork.setState({ mode, [mode]: data }))
    show(true)
    const next = { ...data, conversation: { id: 'conversation-b', title: 'B', createdAt: 1 }, messages: [message('b', { runId: 'run-b' })] }
    act(() => useCowork.setState({ [mode]: next }))
    expect(Object.keys(visible.tasks)).toEqual(['b'])
    expect(Object.keys(visible.artifacts)).toEqual(['direct', 'foreign'])
    expect(visibleBoard?.cards.map((c) => c.id)).toEqual(['card-b', 'todo', 'empty-run'])
    act(() => useCowork.setState({ [mode]: { ...next, messages: [] } }))
    expect(visible.tasks).toEqual({})
    expect(visible.artifacts).toEqual({})
    expect(visibleBoard?.cards.map((c) => c.id)).toEqual(['todo', 'empty-run'])
  })

  it('refleja tareas, resultados y tarjetas nuevos sin cambiar de conversación', () => {
    show(true)
    act(() => useCowork.setState({ live: { ...data, tasks: { ...data.tasks, new: task('new', 'run-a') }, artifacts: { ...data.artifacts, new: artifact('new', 'new') } } }))
    expect(visible.tasks.new.id).toBe('new')
    expect(visible.artifacts.new.taskId).toBe('new')
    act(() => useCowork.setState({ boards: { p: { ...board, cards: [...board.cards, { id: 'new', text: 'new', runId: 'run-a', status: 'doing', createdAt: 1 }] } } }))
    expect(visibleBoard?.cards.map((c) => c.id)).toEqual(['card-a', 'todo', 'empty-run', 'new'])
  })

  it('sin tablero devuelve undefined en ambos ámbitos', () => {
    act(() => useCowork.setState({ boards: {} }))
    show(true)
    expect(visibleBoard).toBeUndefined()
    show(false)
    expect(visibleBoard).toBeUndefined()
  })
})
