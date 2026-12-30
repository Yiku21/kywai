import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '@shared/defaults'
import type { AgentRuntime, Task, TraceEntry } from '@shared/types'
import { emptySlice, pushLiveTrace, useCowork } from '@/store/cowork'
import { CIERRE_SIN_NADIE_MS, LiveScreensTab } from './LiveScreens'
import { useComposer } from '../left/composerStore'

const [a, b] = DEFAULT_CONFIG.agents
let previous: ReturnType<typeof useCowork.getState>
let root: Root
let host: HTMLDivElement

const task = (id: string, agentId: string): Task =>
  ({ id, projectId: 'p1', agentId, status: 'running', startedAt: 1, title: id, lastActivityAt: Date.now() - 1000, lastActivity: 'Trabajando' }) as Task
const runtime = (agentId: string, taskId: string): AgentRuntime => ({
  agentId,
  activity: 'working',
  taskId,
  location: 'station',
  lastActivityAt: Date.now() - 1000
})
const entry = (id: string, o: Partial<TraceEntry>): TraceEntry => ({ id, ts: Date.now() - 1000, kind: 'tool', title: 't', ...o })

function seed(live: Record<string, TraceEntry[]>): void {
  const demo = emptySlice(DEFAULT_CONFIG)
  const tasks = { t1: task('t1', a.id), t2: task('t2', b.id) }
  useCowork.setState({
    mode: 'demo',
    config: DEFAULT_CONFIG,
    reducedEffects: true,
    liveTrace: live,
    demo: { ...demo, tasks, runtimes: { [a.id]: runtime(a.id, 't1'), [b.id]: runtime(b.id, 't2') } }
  })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  previous = useCowork.getState()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useCowork.setState(previous)
})

describe('Pantalla en vivo', () => {
  it('sin nadie trabajando lo dice', async () => {
    useCowork.setState({ mode: 'demo', liveTrace: {}, demo: emptySlice(DEFAULT_CONFIG) })
    await act(async () => root.render(<LiveScreensTab />))
    expect(host.textContent).toContain('Nadie está trabajando ahora mismo')
  })

  it('enseña el código que escribe uno y el comando (con su salida) que ejecuta otro, cada uno con su nombre', async () => {
    seed({
      t1: [entry('1-1', { tool: 'write', body: 'src/pagos.ts\n\nexport const iva = 0.16' })],
      t2: [entry('2-1', { tool: 'command', body: 'npm test', output: 'ok 6 tests', ok: true })]
    })
    await act(async () => root.render(<LiveScreensTab />))
    const text = host.textContent ?? ''
    expect(text).toContain('src/pagos.ts')
    expect(text).toContain('export const iva = 0.16')
    expect(text).toContain('$ npm test')
    expect(text).toContain('ok 6 tests')
    expect(host.querySelectorAll('[data-testid="live-screens"] section[data-busy]').length).toBe(2)
    // El cursor del que escribe lleva su nombre.
    expect(host.textContent).toContain(a.name)
  })

  it('un paso nuevo (mismo id, más texto) se refleja y el último paso manda', async () => {
    seed({ t1: [entry('1-1', { tool: 'write', body: 'a.ts\n\nuno' })] })
    await act(async () => root.render(<LiveScreensTab />))
    expect(host.textContent).toContain('uno')
    await act(async () => {
      useCowork.setState((st) => ({ liveTrace: pushLiveTrace(st.liveTrace, 't1', entry('1-1', { tool: 'write', body: 'a.ts\n\nuno\ndos' })) }))
    })
    expect(host.textContent).toContain('dos')
    await act(async () => {
      useCowork.setState((st) => ({ liveTrace: pushLiveTrace(st.liveTrace, 't1', entry('1-2', { tool: 'command', body: 'ls -la' })) }))
    })
    expect(host.textContent).toContain('$ ls -la')
    expect(host.textContent).not.toContain('dos')
  })

  it('encima del paso de ahora salen los anteriores, y un paso vacío dice lo último que cuenta el agente', async () => {
    seed({ t1: [entry('1-1', { kind: 'note', title: 'Empieza con Auto' }), entry('1-2', { tool: 'command', title: 'Ejecutando: ls', body: 'ls', ok: true }), entry('1-3', { tool: 'other', title: 'Paso sin datos' })] })
    await act(async () => root.render(<LiveScreensTab />))
    const past = [...host.querySelectorAll('ol[aria-label="Pasos anteriores"] li')].map((x) => x.textContent)
    expect(past).toEqual(['Empieza con Auto', 'Ejecutando: ls'])
    expect(host.textContent).toContain('Trabajando')
    expect(host.textContent).not.toContain('Paso sin datos')
  })

  it('si nadie trabaja no sale ninguna tarjeta: ni la del que terminó ni las de los libres', async () => {
    const done = { ...task('t1', a.id), status: 'done', finishedAt: Date.now() - 5000 } as Task
    const demo = emptySlice(DEFAULT_CONFIG)
    useCowork.setState({
      mode: 'demo',
      config: DEFAULT_CONFIG,
      reducedEffects: true,
      liveTrace: { t1: [entry('1-1', { tool: 'command', body: 'npm run build', output: 'build listo', ok: true })] },
      demo: { ...demo, tasks: { t1: done }, runtimes: {} }
    })
    await act(async () => root.render(<LiveScreensTab />))
    const text = host.textContent ?? ''
    expect(text).toContain('Nadie está trabajando ahora mismo')
    expect(text).not.toContain('npm run build')
    expect(text).not.toContain('Sin actividad en este chat')
    expect(host.querySelectorAll('[data-testid="live-screens"] section[aria-label^="Pantalla de"]').length).toBe(0)
  })

  it('sin nadie en marcha se cierra sola al poco (la pestaña del panel o la ventana que la tenga)', async () => {
    vi.useFakeTimers()
    try {
      useCowork.setState({ mode: 'demo', liveOpen: true, liveTrace: {}, demo: emptySlice(DEFAULT_CONFIG) })
      const onEmpty = vi.fn()
      await act(async () => root.render(<LiveScreensTab onEmpty={onEmpty} />))
      expect(onEmpty).not.toHaveBeenCalled()
      await act(async () => vi.advanceTimersByTime(CIERRE_SIN_NADIE_MS))
      expect(onEmpty).toHaveBeenCalledOnce()
      // Sin onEmpty cierra la pestaña «En vivo» del panel del espacio.
      await act(async () => root.render(<LiveScreensTab key="b" />))
      await act(async () => vi.advanceTimersByTime(CIERRE_SIN_NADIE_MS))
      expect(useCowork.getState().liveOpen).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('mientras alguien trabaja no se cierra', async () => {
    vi.useFakeTimers()
    try {
      seed({ t1: [entry('1-1', { tool: 'write', body: 'a.ts\n\nuno' })] })
      const onEmpty = vi.fn()
      await act(async () => root.render(<LiveScreensTab onEmpty={onEmpty} />))
      await act(async () => vi.advanceTimersByTime(CIERRE_SIN_NADIE_MS * 2))
      expect(onEmpty).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('solo salen los que trabajan y se reparten a partes iguales (2 = mitad y mitad)', async () => {
    seed({ t1: [entry('1-1', { tool: 'write', body: 'a.ts\n\nuno' })], t2: [] })
    await act(async () => root.render(<LiveScreensTab />))
    const grid = host.querySelector<HTMLElement>('[data-count]')!
    expect(grid.dataset.count).toBe('2')
    expect(grid.style.gridTemplateColumns).toContain('repeat(2')
    expect(host.querySelectorAll('section[data-busy]').length).toBe(2)
    // Los agentes que no trabajan no tienen tarjeta.
    const others = DEFAULT_CONFIG.agents.filter((x) => x.id !== a.id && x.id !== b.id)
    for (const o of others) expect(host.querySelector(`section[aria-label="Pantalla de ${o.name}"]`)).toBeNull()
  })

  it('quien espera su turno no tiene tarjeta hasta que empieza', async () => {
    seed({ t1: [entry('1-1', { tool: 'write', body: 'a.ts\n\nuno' })], t2: [] })
    useCowork.setState((st) => ({ demo: { ...st.demo, runtimes: { ...st.demo.runtimes, [b.id]: { ...runtime(b.id, 't2'), activity: 'waiting' } } } }))
    await act(async () => root.render(<LiveScreensTab />))
    expect(host.querySelectorAll('section[data-busy]').length).toBe(1)
    expect(host.querySelector(`section[aria-label="Pantalla de ${b.name}"]`)).toBeNull()
    expect(host.querySelector<HTMLElement>('[data-count]')!.style.gridTemplateColumns).toContain('repeat(1')
  })
})

describe('Pantalla en vivo: solo el proyecto y el chat que miras', () => {
  const live = (messages: Array<{ id: string; runId?: string; taskIds?: string[] }>, projectName: string, chatTitle: string): void => {
    const slice = emptySlice(DEFAULT_CONFIG)
    useCowork.setState({
      mode: 'live',
      config: DEFAULT_CONFIG,
      reducedEffects: true,
      liveTrace: {
        t1: [entry('1-1', { tool: 'write', body: 'mio.ts\n\nconst a = 1' })],
        t2: [entry('2-1', { tool: 'write', body: 'ajeno.ts\n\nconst b = 2' })]
      },
      live: {
        ...slice,
        project: { id: 'p1', name: projectName } as never,
        conversation: { id: 'c1', title: chatTitle, createdAt: 1 },
        messages: messages as never,
        tasks: { t1: { ...task('t1', a.id), runId: 'r1' }, t2: { ...task('t2', b.id), runId: 'r2' } },
        runtimes: { [a.id]: runtime(a.id, 't1'), [b.id]: runtime(b.id, 't2') }
      }
    })
  }

  it('solo salen los agentes que trabajan en este chat, y al cambiar de chat pasa solo al equipo de ese', async () => {
    live([{ id: 'm1', runId: 'r1' }], 'Tienda', 'Pagos')
    await act(async () => root.render(<LiveScreensTab />))
    let text = host.textContent ?? ''
    expect(text).toContain('mio.ts')
    expect(text).not.toContain('ajeno.ts')
    expect(text).toContain('Tienda')
    expect(text).toContain('Pagos')
    // Otro chat del proyecto: ahora la petición r2 es la de este chat.
    await act(async () => {
      useCowork.setState((st) => ({ live: { ...st.live, conversation: { id: 'c2', title: 'Web', createdAt: 2 }, messages: [{ id: 'm2', runId: 'r2' }] as never } }))
    })
    text = host.textContent ?? ''
    expect(text).toContain('ajeno.ts')
    expect(text).not.toContain('mio.ts')
    expect(text).toContain('Web')
  })

  it('un agente que trabaja en otro proyecto (su tarea no es de este) no sale', async () => {
    live([{ id: 'm1', runId: 'r1' }], 'Tienda', 'Pagos')
    useCowork.setState((st) => ({ live: { ...st.live, runtimes: { ...st.live.runtimes, [b.id]: runtime(b.id, 'tarea-de-otro-proyecto') } } }))
    await act(async () => root.render(<LiveScreensTab />))
    expect(host.querySelectorAll('[data-testid="live-screens"] section[data-busy]').length).toBe(1)
    expect(host.textContent).toContain('1 en marcha')
  })
})

describe('pushLiveTrace', () => {
  it('guarda lo reciente de cada tarea y suelta las más viejas', () => {
    let all: Record<string, TraceEntry[]> = {}
    for (let i = 0; i < 14; i++) all = pushLiveTrace(all, `t${i}`, entry(`1-${i}`, { ts: i }))
    expect(Object.keys(all)).toHaveLength(12)
    expect(all.t0).toBeUndefined()
    for (let i = 0; i < 40; i++) all = pushLiveTrace(all, 't13', entry(`9-${i}`, { ts: 100 + i }))
    expect(all.t13!.length).toBe(30)
  })

  it('ampliar pone la terminal delante (el resto difuminado) y lo que escribes va a ese agente', async () => {
    seed({ t1: [entry('1-1', { tool: 'command', body: 'npm test', output: 'ok', ok: true })], t2: [] })
    await act(async () => root.render(<LiveScreensTab />))
    const expand = host.querySelector<HTMLButtonElement>(`button[aria-label="Ampliar la terminal de ${a.name}"]`)!
    await act(async () => expand.click())
    const layer = document.body.querySelector('[role="dialog"][aria-label="Terminal ampliada"]')!
    expect(layer).toBeTruthy()
    const input = layer.querySelector<HTMLInputElement>('input')!
    expect(document.activeElement).toBe(input)
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, 'revisa el login')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => layer.querySelector('form')!.requestSubmit())
    expect(useComposer.getState().pendingSend?.text).toBe(`@${a.name.replace(/\s+/g, '')} revisa el login`)
    useComposer.setState({ pendingSend: null })
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(document.body.querySelector('[aria-label="Terminal ampliada"]')).toBeNull()
  })
})
