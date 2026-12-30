import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { AgentRuntime, Task } from '@shared/types'
import { emptySlice, useCowork } from '@/store/cowork'
import { setLivePresenceFolded, setLivePresenceOn } from '@/lib/livePresencePref'
import { LiveFileCursors } from '../preview/LiveFileCursors'
import { LivePresence } from './LivePresence'

const [a, b] = DEFAULT_CONFIG.agents
let previous: ReturnType<typeof useCowork.getState>
let root: Root
let host: HTMLDivElement

const task = (id: string, agentId: string, o: Partial<Task>): Task => ({ id, projectId: 'p1', agentId, status: 'running', startedAt: 1, title: id, ...o }) as Task
const runtime = (agentId: string, taskId: string, o: Partial<AgentRuntime> = {}): AgentRuntime => ({ agentId, activity: 'working', taskId, location: 'station', lastActivityAt: Date.now() - 2000, ...o })

function seed(tasks: Task[], runtimes: AgentRuntime[]): void {
  const demo = emptySlice(DEFAULT_CONFIG)
  useCowork.setState({
    mode: 'demo',
    config: DEFAULT_CONFIG,
    reducedEffects: true,
    demo: { ...demo, tasks: Object.fromEntries(tasks.map((t) => [t.id, t])), runtimes: Object.fromEntries(runtimes.map((r) => [r.agentId, r])) }
  })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  previous = useCowork.getState()
  setLivePresenceOn(true)
  setLivePresenceFolded(false)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useCowork.setState(previous)
  setLivePresenceOn(true)
})

describe('Equipo en vivo', () => {
  it('no se ve si nadie trabaja', async () => {
    seed([], [])
    await act(async () => root.render(<LivePresence />))
    expect(host.querySelector('[data-testid="live-presence"]')).toBeNull()
  })

  it('enseña a cada agente con su nombre y su archivo; el cursor solo sale en la web o el equipo', async () => {
    const now = Date.now()
    seed(
      [
        task('t1', a.id, { lastActivity: 'Editando pagos.ts', lastFile: 'src/pagos.ts', lastActivityAt: now - 2000, trail: [{ path: 'src/pagos.ts', n: 2, at: now - 2000 }] }),
        task('t2', b.id, { lastActivity: 'Ejecutando: npm test', lastFile: 'src/a.ts', lastActivityAt: now - 3000, trail: [{ path: 'src/a.ts', n: 1, at: now - 9000 }] })
      ],
      [runtime(a.id, 't1'), runtime(b.id, 't2')]
    )
    await act(async () => root.render(<LivePresence />))
    const card = host.querySelector('[data-testid="live-presence"]')!
    expect(card).not.toBeNull()
    expect(card.textContent).toContain(a.name)
    expect(card.textContent).toContain(b.name)
    expect(card.textContent).toContain('Editando')
    expect(card.querySelector('button[title^="Editando src/pagos.ts"]')).not.toBeNull()
    expect(card.textContent).not.toContain('Terminal')
    expect(card.textContent).toContain('pagos.ts')
    // Editar un archivo o lanzar comandos no pone cursor (en el archivo basta su punto de color).
    expect(card.querySelector('svg path[fill="var(--c)"]')).toBeNull()
  })

  it('pone el cursor con el nombre cuando el agente usa el equipo o una web', async () => {
    const now = Date.now()
    seed(
      [
        task('t1', a.id, { lastActivity: 'Usando mcp__kywai__ordenador_usar', lastActivityAt: now - 1000 }),
        task('t2', b.id, { lastActivity: 'Usando mcp__kywai__navegador_ir', lastActivityAt: now - 1000 })
      ],
      [runtime(a.id, 't1'), runtime(b.id, 't2')]
    )
    await act(async () => root.render(<LivePresence />))
    const card = host.querySelector('[data-testid="live-presence"]')!
    expect(card.textContent).toContain('En el equipo')
    expect(card.textContent).toContain('Web')
    expect(card.querySelectorAll('svg path[fill="var(--c)"]').length).toBe(2)
  })

  it('marca el choque cuando dos agentes tocan el mismo archivo', async () => {
    const now = Date.now()
    seed(
      [
        task('t1', a.id, { lastActivity: 'Editando x.ts', lastFile: 'src/x.ts', lastActivityAt: now - 1000, trail: [{ path: 'src/x.ts', n: 1, at: now - 1000 }] }),
        task('t2', b.id, { lastActivity: 'Editando y.ts', lastFile: 'src/y.ts', lastActivityAt: now - 1000, trail: [{ path: 'src/y.ts', n: 1, at: now - 500 }, { path: 'src/x.ts', n: 1, at: now - 8000 }] })
      ],
      [runtime(a.id, 't1'), runtime(b.id, 't2')]
    )
    await act(async () => root.render(<LivePresence />))
    expect(host.textContent).toContain('1')
    expect(host.querySelector('[title="Dos agentes tocan el mismo archivo"]')).not.toBeNull()
  })

  it('se puede apagar y plegar', async () => {
    const now = Date.now()
    seed([task('t1', a.id, { lastActivity: 'Editando x.ts', lastFile: 'src/x.ts', lastActivityAt: now, trail: [{ path: 'src/x.ts', n: 1, at: now }] })], [runtime(a.id, 't1')])
    await act(async () => root.render(<LivePresence />))
    expect(host.querySelector('[class*="stage"]')).not.toBeNull()
    await act(async () => setLivePresenceFolded(true))
    expect(host.querySelector('[class*="stage"]')).toBeNull()
    expect(host.textContent).toContain(a.name)
    await act(async () => setLivePresenceOn(false))
    expect(host.querySelector('[data-testid="live-presence"]')).toBeNull()
  })

  it('sobre el visor de un archivo dice quién está dentro', async () => {
    const now = Date.now()
    seed([task('t1', a.id, { lastActivity: 'Editando x.ts', lastFile: 'src/x.ts', lastActivityAt: now, trail: [{ path: 'src/x.ts', n: 1, at: now }] })], [runtime(a.id, 't1')])
    await act(async () => root.render(<LiveFileCursors relPath="src/x.ts" />))
    expect(host.querySelector('[data-testid="live-file-cursors"]')?.textContent).toContain(a.name)
    expect(host.textContent).toContain('editando')
    await act(async () => root.render(<LiveFileCursors relPath="otro.ts" />))
    expect(host.querySelector('[data-testid="live-file-cursors"]')).toBeNull()
  })
})
