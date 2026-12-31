import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { actInbox, flushInbox, initInbox, openInbox } from './inbox'
import { checkLoginEnds, endOfLogin, noteLoginEnd, startLoginEndWatch } from './sesionPorCaducar'

const DAY = 24 * 3_600_000
const claude = { id: 'claude', name: 'Claude', provider: 'claude', enabled: true } as AgentConfig
const now = Date.parse('2026-12-30T12:00:00Z')
let dir = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sesion-'))
  initInbox(dir)
})
afterEach(() => {
  flushInbox()
  rmSync(dir, { recursive: true, force: true })
})

describe('cuándo acaba la sesión de Claude Code', () => {
  it('lee la fecha y descuenta los 3 días que puede adelantarse', () => {
    expect(endOfLogin('aviso\n{"loggedIn":true,"authMethod":"claude.ai","loginExpiresAt":"2027-01-10T00:00:00.000Z"}\n')).toBe(Date.parse('2027-01-07T00:00:00Z'))
  })
  it.each(['{"loggedIn":true}', '{"loggedIn":true,"loginExpiresAt":null}', '{"loggedIn":false,"loginExpiresAt":"2027-01-10T00:00:00Z"}', '{"loggedIn":true,"loginExpiresAt":"nada"}', 'sin json', ''])('sin fecha no inventa: %s', (out) =>
    expect(endOfLogin(out)).toBeNull()
  )
})

describe('el aviso', () => {
  it('con tiempo de sobra o sin fecha, nada', () => {
    noteLoginEnd(claude, now + 20 * DAY, now, false)
    noteLoginEnd(claude, null, now, false)
    expect(openInbox()).toHaveLength(0)
  })

  it('avisa una vez por tramo, no a diario', async () => {
    const end = now + 7 * DAY + 1000
    noteLoginEnd(claude, end, now, false)
    expect(openInbox()[0]?.title).toContain('7')
    await actInbox(openInbox()[0].id, 'dismiss')
    noteLoginEnd(claude, end, now + DAY, false)
    expect(openInbox()).toHaveLength(0)
    noteLoginEnd(claude, end, now + 4 * DAY, false)
    expect(openInbox()).toHaveLength(1)
    // El último tramo sustituye al anterior.
    noteLoginEnd(claude, end, now + 7 * DAY, false)
    expect(openInbox()).toHaveLength(1)
    expect(openInbox()[0].title).toContain('hoy o mañana')
  })

  it('al entrar otra vez se retira solo, y sin fecha se queda', () => {
    noteLoginEnd(claude, now + 2 * DAY, now, false)
    noteLoginEnd(claude, null, now, false)
    expect(openInbox()).toHaveLength(1)
    noteLoginEnd(claude, now + 30 * DAY, now, false)
    expect(openInbox()).toHaveLength(0)
  })

  it('en kywai Cloud el botón lleva a Mi cuenta; en el equipo abre el inicio de sesión', async () => {
    noteLoginEnd(claude, now + DAY, now, true)
    expect(openInbox()[0].actions[0].url).toMatch(/^https:\/\/cuenta\.kywai\.app\/cuenta\/agentes$/)
    const login = vi.fn(async () => undefined)
    const stop = startLoginEndWatch({ agents: () => [claude], endOf: async () => null, login, paused: () => true })
    noteLoginEnd({ ...claude, id: 'claude' }, now + 3.5 * DAY, now, false)
    const r = await actInbox(openInbox()[0].id, 'sesion-renovar')
    stop()
    expect(login).toHaveBeenCalledWith(claude)
    expect(r.message).toContain('Claude')
  })
})

it('solo pregunta por los Claude encendidos, y el fallo de uno no para a los demás', async () => {
  const asked: string[] = []
  await checkLoginEnds({
    agents: () => [claude, { ...claude, id: 'c2' }, { ...claude, id: 'off', enabled: false }, { ...claude, id: 'codex', provider: 'codex' }],
    endOf: async (a) => {
      asked.push(a.id)
      if (a.id === 'claude') throw new Error('no responde')
      return Date.now() + 2.5 * DAY
    },
    login: async () => undefined,
    paused: () => false
  })
  expect(asked).toEqual(['claude', 'c2'])
  expect(openInbox().map((i) => i.agentId)).toEqual(['c2'])
})
