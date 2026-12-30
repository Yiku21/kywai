import { describe, expect, it } from 'vitest'
import type { AgentConfig, AgentRuntime, Task } from './types'
import {
  PRESENCE_COLORS,
  assignColors,
  buildStage,
  classifyActivity,
  deriveIdle,
  derivePresence,
  fileWatchers,
  inkFor,
  isPurple,
  nearColors,
  normPath,
  presenceVerb,
  scopeRuntimes,
  scopeTasks,
  stableRows,
  type AgentPresence
} from './livePresence'

const NOW = 1_000_000
const agent = (id: string, name: string, color: string): AgentConfig => ({ id, name, color }) as AgentConfig
const rt = (agentId: string, o: Partial<AgentRuntime> = {}): AgentRuntime => ({ agentId, activity: 'working', location: 'station', ...o })
const task = (id: string, agentId: string, o: Partial<Task> = {}): Task => ({ id, agentId, status: 'running', startedAt: 1, ...o }) as Task

describe('colores de los cursores', () => {
  it('detecta el morado y deja los colores de kywai', () => {
    expect(isPurple('#8b5cf6')).toBe(true)
    expect(isPurple('#a855f7')).toBe(true)
    expect(isPurple('#7c5cff')).toBe(true)
    expect(isPurple('#2a7bff')).toBe(false)
    expect(isPurple('#207efe')).toBe(false)
    expect(isPurple('#08ba7d')).toBe(false)
    expect(isPurple('#fe7c13')).toBe(false)
    expect(isPurple('#888888')).toBe(false)
  })

  it('también cambia los colores que se confunden con otro (dos azules casi iguales)', () => {
    const c = assignColors([
      { id: 'a', color: '#2a7bff' },
      { id: 'b', color: '#207efe' }
    ])
    expect(c.a).toBe('#2a7bff')
    expect(c.b).not.toBe('#207efe')
    expect(nearColors(c.a, c.b)).toBe(false)
  })

  it('cambia el morado y los repetidos por un color libre de la paleta, sin morado', () => {
    const c = assignColors([
      { id: 'a', color: '#8b5cf6' },
      { id: 'b', color: '#207efe' },
      { id: 'c', color: '#207efe' },
      { id: 'd' }
    ])
    expect(c.b).toBe('#207efe')
    expect(new Set(Object.values(c)).size).toBe(4)
    for (const v of Object.values(c)) expect(isPurple(v)).toBe(false)
    expect(c.a).toBe(PRESENCE_COLORS[1])
  })
})

describe('inkFor', () => {
  it('letra blanca sobre colores fuertes y oscura sobre los claros', () => {
    expect(inkFor('#207efe')).toBe('#ffffff')
    expect(inkFor('#08ba7d')).toBe('#ffffff')
    expect(inkFor('#ffe6ba')).toBe('#10131a')
    expect(inkFor('#d3dcf6')).toBe('#10131a')
    expect(inkFor('nada')).toBe('#ffffff')
  })
})

describe('classifyActivity', () => {
  it('distingue editar, leer, comandos y web', () => {
    expect(classifyActivity('Editando src/pagos.ts', 'src/pagos.ts')).toBe('edit')
    expect(classifyActivity('Creando hoja.png', 'imagenes/hoja.png')).toBe('edit')
    expect(classifyActivity('Leyendo brief.pdf', 'brief.pdf')).toBe('read')
    expect(classifyActivity('Ejecutando: npm test', 'src/a.ts')).toBe('command')
    expect(classifyActivity('Buscando en la web', null)).toBe('web')
    expect(classifyActivity('Usando mcp__kywai__navegador_ir', null)).toBe('web')
    expect(classifyActivity('Usando mcp__kywai__ordenador_usar', null)).toBe('computer')
    expect(classifyActivity('Usando ordenador_abrir', null)).toBe('computer')
    expect(classifyActivity('Coordinando «plan»', null)).toBe('other')
    expect(classifyActivity('', 'a.ts')).toBe('other')
    expect(classifyActivity(undefined, null)).toBe('other')
  })
})

describe('derivePresence', () => {
  const agents = { a: agent('a', 'Claude', '#207efe'), b: agent('b', 'Gemini', '#08ba7d'), c: agent('c', 'Codex', '#fe7c13') }

  it('solo cuenta a los que trabajan, piensan o esperan, y cada uno con su archivo', () => {
    const p = derivePresence({
      agents,
      runtimes: { a: rt('a', { taskId: 't1' }), b: rt('b', { activity: 'idle' }), c: rt('c', { activity: 'waiting', waitingFor: 'a', lastActivity: 'Esperando a Claude', lastActivityAt: NOW - 1000 }) },
      tasks: { t1: task('t1', 'a', { lastActivity: 'Editando src/x.ts', lastFile: 'src/x.ts', lastActivityAt: NOW - 3000 }) },
      now: NOW
    })
    expect(p.map((x) => x.agentId)).toEqual(['a', 'c'])
    expect(p[0]).toMatchObject({ state: 'working', kind: 'edit', file: 'src/x.ts', color: '#207efe', name: 'Claude' })
    expect(p[1]).toMatchObject({ state: 'waiting', kind: 'wait', file: null, waitingFor: 'Claude' })
  })

  it('callado cuando lleva más de 30 s sin contar nada, pero el cursor no se mueve', () => {
    const [p] = derivePresence({
      agents,
      runtimes: { a: rt('a', { taskId: 't1', lastActivityAt: NOW - 50_000 }) },
      tasks: { t1: task('t1', 'a', { lastActivity: 'Editando src/x.ts', lastFile: 'src/x.ts', lastActivityAt: NOW - 50_000 }) },
      now: NOW
    })
    expect(p.state).toBe('quiet')
    expect(p.file).toBe('src/x.ts')
  })

  it('ordena por quién empezó antes y es estable', () => {
    const p = derivePresence({
      agents,
      runtimes: { b: rt('b', { taskId: 't2' }), a: rt('a', { taskId: 't1' }) },
      tasks: { t1: task('t1', 'a', { startedAt: 10 }), t2: task('t2', 'b', { startedAt: 5 }) },
      now: NOW
    })
    expect(p.map((x) => x.agentId)).toEqual(['b', 'a'])
  })

  it('ignora una tarea que ya no está en marcha y a los agentes que no existen', () => {
    const p = derivePresence({
      agents,
      runtimes: { a: rt('a', { taskId: 't1', lastActivity: 'Pensando' }), z: rt('z') },
      tasks: { t1: task('t1', 'a', { status: 'done', lastFile: 'a.ts', lastActivity: 'Editando a.ts' }) },
      now: NOW
    })
    expect(p).toHaveLength(1)
    expect(p[0].file).toBeNull()
  })

  it('usa la etiqueta traducida cuando se la dan', () => {
    const [p] = derivePresence({
      agents,
      runtimes: { a: rt('a', { taskId: 't1' }) },
      tasks: { t1: task('t1', 'a', { lastActivity: 'Editando a.ts', lastFile: 'src/a.ts' }) },
      now: NOW,
      label: () => 'Editing src/a.ts'
    })
    expect(p.action).toBe('Editing src/a.ts')
  })
})

describe('escenario', () => {
  const pres = (o: Partial<AgentPresence> & { agentId: string }): AgentPresence => ({ name: o.agentId, color: '#207efe', state: 'working', kind: 'edit', action: null, file: null, since: NOW - 1000, ...o })

  it('pone cada cursor donde el agente toca algo de verdad', () => {
    const rows = buildStage(
      [
        pres({ agentId: 'a', file: 'src/a.ts', taskId: 't1' }),
        pres({ agentId: 'b', kind: 'command', taskId: 't2' }),
        pres({ agentId: 'c', kind: 'think', state: 'thinking' }),
        pres({ agentId: 'd', kind: 'web' }),
        pres({ agentId: 'e', kind: 'computer' })
      ],
      {
        t1: task('t1', 'a', { trail: [{ path: 'src/a.ts', n: 2, at: NOW - 1000 }] }),
        t2: task('t2', 'b', { trail: [{ path: 'src/b.ts', n: 1, at: NOW - 20_000 }] })
      },
      NOW
    )
    const by = Object.fromEntries(rows.map((r) => [r.key, r]))
    expect(by['f:src/a.ts'].cursors).toEqual(['a'])
    // Comandos, pensar o esperar no ponen cursor: solo la web y el equipo (y los programas).
    expect(by['@terminal']).toBeUndefined()
    expect(by['@think']).toBeUndefined()
    expect(by['@web'].cursors).toEqual(['d'])
    expect(by['@computer'].cursors).toEqual(['e'])
    expect(by['f:src/b.ts'].cursors).toEqual([])
    expect(by['f:src/b.ts'].touched).toEqual(['b'])
    expect(rows[rows.length - 1].key).toBe('f:src/b.ts')
  })

  it('avisa de choque si dos agentes están en el mismo archivo o lo tocaron hace poco', () => {
    const rows = buildStage(
      [pres({ agentId: 'a', file: 'src/a.ts', taskId: 't1' }), pres({ agentId: 'b', file: 'src/z.ts', taskId: 't2' })],
      {
        t1: task('t1', 'a', { trail: [{ path: 'src/a.ts', n: 1, at: NOW - 1000 }] }),
        t2: task('t2', 'b', { trail: [{ path: 'src\\a.ts', n: 1, at: NOW - 5000 }, { path: 'src/z.ts', n: 1, at: NOW - 100 }] })
      },
      NOW
    )
    const a = rows.find((r) => r.key === 'f:src/a.ts')!
    expect(a.clash).toBe(true)
    expect(a.cursors).toEqual(['a'])
    expect(a.touched).toEqual(['b'])
    expect(rows.find((r) => r.key === 'f:src/z.ts')!.clash).toBe(false)
  })

  it('no enseña archivos tocados hace más de un minuto ni pasa del máximo de filas', () => {
    const trail = Array.from({ length: 8 }, (_, i) => ({ path: `f${i}.ts`, n: 1, at: NOW - 1000 * i }))
    trail.push({ path: 'viejo.ts', n: 1, at: NOW - 120_000 })
    const rows = buildStage([pres({ agentId: 'a', file: 'f0.ts', taskId: 't1' })], { t1: task('t1', 'a', { trail }) }, NOW)
    expect(rows).toHaveLength(6)
    expect(rows.some((r) => r.key === 'f:viejo.ts')).toBe(false)
    expect(rows[0].key).toBe('f:f0.ts')
  })

  it('stableRows conserva el orden anterior y añade las nuevas al final', () => {
    const r = (key: string) => ({ key, kind: 'file' as const, cursors: [], touched: [], clash: false, at: 0 })
    expect(stableRows(['b', 'a'], [r('a'), r('c'), r('b')]).map((x) => x.key)).toEqual(['b', 'a', 'c'])
    expect(stableRows(['x'], [r('a')]).map((x) => x.key)).toEqual(['a'])
  })

  it('fileWatchers dice quién está en el archivo abierto y quién pasó hace poco', () => {
    const presence = [pres({ agentId: 'a', file: './src/a.ts', taskId: 't1', color: '#207efe' }), pres({ agentId: 'b', file: 'src/z.ts', taskId: 't2', color: '#08ba7d' })]
    const tasks = { t1: task('t1', 'a'), t2: task('t2', 'b', { trail: [{ path: 'src/a.ts', n: 1, at: NOW - 3000 }] }) }
    const w = fileWatchers(presence, tasks, 'src/a.ts', NOW)
    expect(w.map((x) => [x.agentId, x.mode])).toEqual([
      ['a', 'now'],
      ['b', 'recent']
    ])
    expect(fileWatchers(presence, tasks, 'otro.ts', NOW)).toEqual([])
  })
})

describe('presenceVerb / normPath', () => {
  it('da un verbo por estado', () => {
    expect(presenceVerb({ kind: 'edit', state: 'working' })).toBe('Editando')
    expect(presenceVerb({ kind: 'edit', state: 'quiet' })).toBe('Pensando')
    expect(presenceVerb({ kind: 'wait', state: 'waiting' })).toBe('Esperando')
    expect(presenceVerb({ kind: 'command', state: 'working' })).toBe('Ejecutando')
    expect(presenceVerb({ kind: 'computer', state: 'working' })).toBe('En el equipo')
  })
  it('normaliza rutas', () => {
    expect(normPath('.\\src\\a.ts')).toBe('src/a.ts')
  })
})

describe('lo del proyecto y el chat que miras', () => {
  const tk = (id: string, agentId: string, runId: string, o: Partial<Task> = {}): Task => task(id, agentId, { runId, ...o })

  it('scopeTasks deja las tareas de los mensajes del chat y las de las peticiones en marcha', () => {
    const tasks = { t1: tk('t1', 'a', 'r1'), t2: tk('t2', 'b', 'r2'), t3: tk('t3', 'c', 'r3'), t4: tk('t4', 'd', 'r4') }
    const out = scopeTasks(tasks, [{ runId: 'r1' }, { taskIds: ['t2'] }], ['r3'])
    expect(Object.keys(out).sort()).toEqual(['t1', 't2', 't3'])
  })

  it('scopeRuntimes quita al que trabaja en otro chat y deja al coordinador sin tarea solo si hay petición en marcha', () => {
    const scoped = { t1: tk('t1', 'a', 'r1') }
    const rts = { a: rt('a', { taskId: 't1' }), b: rt('b', { taskId: 'otro' }), hermes: rt('hermes', { activity: 'thinking' }) }
    expect(Object.keys(scopeRuntimes(rts, scoped, true)).sort()).toEqual(['a', 'hermes'])
    expect(Object.keys(scopeRuntimes(rts, scoped, false))).toEqual(['a'])
    // Sin nada que quitar se conserva el mismo objeto.
    const mine = { a: rt('a', { taskId: 't1' }) }
    expect(scopeRuntimes(mine, scoped, false)).toBe(mine)
  })

  it('deriveIdle saca a los activados que no trabajan, primero los que ya hicieron algo (el más reciente, primero)', () => {
    const agents = {
      a: { ...agent('a', 'Ana', '#207efe'), enabled: true },
      b: { ...agent('b', 'Beto', '#08ba7d'), enabled: true },
      c: { ...agent('c', 'Cris', '#fe7c13'), enabled: true },
      d: { ...agent('d', 'Dani', '#14b8c8'), enabled: false },
      e: { ...agent('e', 'Eva', '#f5b301'), enabled: true }
    }
    const tasks = { t1: tk('t1', 'a', 'r', { status: 'done', finishedAt: 100 }), t2: tk('t2', 'b', 'r', { status: 'failed', finishedAt: 500 }) }
    const working = [{ agentId: 'e' }] as AgentPresence[]
    const out = deriveIdle(agents, ['a', 'b', 'c', 'd', 'e'], working, tasks)
    expect(out.map((i) => i.agentId)).toEqual(['b', 'a', 'c'])
    expect(out[0]).toMatchObject({ taskId: 't2', status: 'failed', at: 500 })
    expect(out[2]!.taskId).toBeUndefined()
  })
})
