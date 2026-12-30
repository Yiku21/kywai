import { describe, expect, it } from 'vitest'
import type { QualityStats } from '@shared/agentQuality'
import type { Task } from '@shared/types'
import { fastForBlocker, loadLines, loadOf, longShift, restedChoice, type ChatLoad, type LoadPeer } from './chatLoad'

const min = 60_000
const load: ChatLoad = new Map([['claude', { tasks: 2, ms: 34 * min }], ['antigravity', { tasks: 1, ms: 5 * min }]])
const peer = (id: string, x: Partial<LoadPeer> = {}): LoadPeer => ({ id, pct: 80, fit: 2, stats: undefined, ...x })
const stats = (x: Partial<QualityStats>): QualityStats => x as QualityStats

describe('más de media hora, a otro agente (22 dic 2026)', () => {
  it('lo nuevo va a otro libre que encaja, aunque aún no tenga tareas verificadas', () => {
    expect(restedChoice(peer('claude'), [peer('antigravity'), peer('codex')], load)).toBe('codex')
  })
  it('con menos de media hora sigue, salvo que esté ocupado con otra cosa', () => {
    expect(restedChoice(peer('antigravity'), [peer('codex')], load)).toBeNull()
    expect(restedChoice(peer('antigravity', { busy: true }), [peer('codex')], load)).toBe('codex')
    expect(restedChoice(peer('antigravity', { busy: true }), [peer('codex', { busy: true }), peer('claude')], load)).toBeNull()
  })
  it('gana a quien más le corresponde la tarea, no el que menos ha trabajado', () => {
    expect(restedChoice(peer('claude'), [peer('codex', { fit: 1 }), peer('antigravity', { fit: 3 })], load)).toBe('antigravity')
  })
  it('no se mueve a quien no le va, no tiene cuota o se sabe que es peor o más lento', () => {
    const from = peer('claude', { fit: 3, stats: stats({ firstPassPct: 90, medianMs: 1000 }) })
    expect(restedChoice(from, [peer('codex', { fit: 1 })], load)).toBeNull()
    expect(restedChoice(from, [peer('codex', { pct: 10 })], load)).toBeNull()
    expect(restedChoice(from, [peer('codex', { stats: stats({ firstPassPct: 50 }) })], load)).toBeNull()
    expect(restedChoice(from, [peer('codex', { stats: stats({ firstPassPct: 90, medianMs: 2000 }) })], load)).toBeNull()
  })
})

describe('lo que frena a las demás no va al más lento', () => {
  it('pasa a otro bastante más rápido según lo medido, al más rápido de los que encajan', () => {
    const slow = peer('gemini', { stats: stats({ medianMs: 20 * min }) })
    expect(fastForBlocker(slow, [peer('claude', { stats: stats({ medianMs: 9 * min }) }), peer('codex', { stats: stats({ medianMs: 5 * min }) })])).toBe('codex')
    expect(fastForBlocker(slow, [peer('codex', { stats: stats({ medianMs: 18 * min }) })])).toBeNull()
    expect(fastForBlocker(slow, [peer('codex', { fit: 0, stats: stats({ medianMs: min }) })])).toBeNull()
  })
  it('un modelo local siempre es el lento', () => {
    expect(fastForBlocker(peer('ollama', { slow: true }), [peer('codex')])).toBe('codex')
  })
})

describe('cuánto ha trabajado cada uno', () => {
  const now = 100 * 3_600_000
  const task = (x: Partial<Task>): Task => ({ status: 'done', createdAt: now - 60 * min, agentId: 'claude', ...x }) as Task
  it('suma lo reciente, cuenta lo que sigue en marcha y no lo de hace horas ni lo cancelado', () => {
    const l = loadOf(
      [
        task({ startedAt: now - 60 * min, finishedAt: now - 40 * min }),
        task({ status: 'running', startedAt: now - 11 * min }),
        task({ createdAt: now - 6 * 3_600_000, startedAt: now - 6 * 3_600_000, finishedAt: now - 5 * 3_600_000 }),
        task({ status: 'cancelled', startedAt: now - 60 * min, finishedAt: now })
      ],
      (t) => t.agentId,
      now
    )
    expect(l.get('claude')).toEqual({ tasks: 2, ms: 31 * min })
    expect(longShift('claude', l)).toBe(true)
  })
  it('quien coordina ve los números para poder explicarlo', () => {
    const text = loadLines(load, (id) => id).join('\n')
    expect(text).toContain('claude: 2 tareas, 34 min · antigravity: 1 tarea, 5 min')
    expect(text).toContain('Más de media hora de trabajo: claude')
    expect(loadLines(new Map([['claude', { tasks: 1, ms: 1 }]]), (id) => id)).toEqual([])
  })
})
