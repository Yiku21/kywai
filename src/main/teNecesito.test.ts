import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { actInbox, initInbox, listInbox } from './inbox'
import { __clearHandoffsForChecks, askHandoff, askHandoffFor, cleanWhat, endHandoffsOf, handoffAnswerText, onHandoffChange, waitingHandoff } from './teNecesito'

describe('«Te necesito aquí»: el agente pide que hagas algo y espera', () => {
  beforeEach(() => initInbox(mkdtempSync(join(tmpdir(), 'te-necesito-'))))
  afterEach(() => __clearHandoffsForChecks())

  const ask = { projectId: 'p1', what: 'inicia sesión en tu cuenta de Stripe', place: 'navegador' as const, url: 'dashboard.stripe.com/login', agentName: 'Codex', agentId: 'codex', runId: 'r1', taskId: 't1', taskTitle: 'Cobros' }
  const box = () => listInbox().find((i) => i.kind === 'blocked' && !i.resolvedAt)!

  it('sale en «Te necesita» con «Listo», «Ahora no puedo» y la página, y al pulsar «Listo» el agente sigue', async () => {
    const states: string[] = []
    onHandoffChange((_a, _id, s) => states.push(s))
    const p = askHandoff(ask)
    const item = box()
    expect(item.title).toBe('Codex te necesita un momento («Cobros»)')
    expect(item.detail).toContain('Inicia sesión en tu cuenta de Stripe')
    expect(item.detail).toContain('el control ya es tuyo')
    expect(item.actions.map((a) => a.id)).toEqual(['handoff-done', 'handoff-decline', 'handoff-page'])
    expect(item.actions[2].url).toBe('https://dashboard.stripe.com/login')
    expect(waitingHandoff('t1')).toBe(true)
    await actInbox(item.id, 'handoff-done')
    expect(await p).toBe('done')
    expect(states).toEqual(['pending', 'done'])
    expect(waitingHandoff('t1')).toBe(false)
  })

  it('«Ahora no puedo» y el final de la tarea cierran la espera como «no puede»', async () => {
    const p = askHandoff({ ...ask, place: 'equipo', url: undefined })
    expect(box().detail).toContain('en tu equipo o en tu móvil')
    expect(box().actions.map((a) => a.id)).toEqual(['handoff-done', 'handoff-decline'])
    await actInbox(box().id, 'handoff-decline')
    expect(await p).toBe('declined')
    const q = askHandoff(ask)
    endHandoffsOf('t1')
    expect(await q).toBe('declined')
    expect(listInbox().filter((i) => i.kind === 'blocked' && !i.resolvedAt)).toHaveLength(0)
  })

  it('no sale dos veces para la misma tarea y no espera para siempre', async () => {
    const a = askHandoff(ask)
    const b = askHandoff(ask)
    expect(listInbox().filter((i) => i.kind === 'blocked' && !i.resolvedAt)).toHaveLength(1)
    await actInbox(box().id, 'handoff-done')
    expect(await Promise.all([a, b])).toEqual(['done', 'done'])
    expect(await askHandoffFor({ ...ask, taskId: 't2' }, 10)).toBe('waiting')
  })

  it('pide una frase de verdad y le dice al agente qué hacer en cada caso', async () => {
    await expect(askHandoff({ ...ask, what: ' ' })).rejects.toThrow()
    expect(cleanWhat('  acepta   el permiso ')).toBe('Acepta el permiso')
    expect(handoffAnswerText('done', 'navegador')).toMatch(/navegador_estado/)
    expect(handoffAnswerText('declined', 'equipo')).toMatch(/BLOQUEADA:/)
    expect(handoffAnswerText('waiting', 'equipo')).toMatch(/sigue abierto/)
  })
})
