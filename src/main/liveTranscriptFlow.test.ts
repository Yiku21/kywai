// @vitest-environment node
// «Hablar con kywai»: lo que se dice sale escrito en el chat según se habla (un mensaje que se actualiza) y queda
// guardado como historial al colgar. Un id que es de otro mensaje no se pisa.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import { loadConfig } from './config'
import { saveLiveTranscript } from './orchestrator'
import * as store from './projects'
import { initUsageLog } from './usageLog'
import { initTaskTraces } from './taskTrace'
import { initInbox } from './inbox'

let projectId = ''

beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-voz-chat-'))
  const cfg = loadConfig()
  store.initProjects(cfg.workspaceRoot)
  store.ensureFirstProject()
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  projectId = store.listProjects()[0].id
})

const messages = () => store.snapshotProject(projectId).messages

describe('conversación por voz escrita en el chat', () => {
  it('se escribe en directo, se actualiza en el mismo mensaje y queda guardada al colgar', () => {
    const id = 'voz-tramo-0001'
    saveLiveTranscript({ projectId, id, lines: [{ who: 'user', text: 'hola  kywai' }], live: true })
    let m = messages().find((x) => x.id === id)!
    expect(m.author.type).toBe('system')
    expect(m.liveTranscript).toEqual({ lines: [{ who: 'user', text: 'hola kywai' }], live: true })
    const created = m.createdAt
    saveLiveTranscript({ projectId, id, lines: [{ who: 'user', text: 'hola kywai' }, { who: 'voice', text: '¡Hola! ¿Qué hacemos?' }], live: false })
    m = messages().find((x) => x.id === id)!
    expect(messages().filter((x) => x.id === id)).toHaveLength(1)
    expect(m.liveTranscript).toEqual({ lines: [{ who: 'user', text: 'hola kywai' }, { who: 'voice', text: '¡Hola! ¿Qué hacemos?' }] })
    expect(m.createdAt).toBe(created)
    expect(m.text).toBe('Conversación por voz\nTú: hola kywai\nkywai: ¡Hola! ¿Qué hacemos?')
  })

  it('no pisa otro mensaje ni acepta líneas raras', () => {
    store.upsertMessage({ id: 'msg-normal-01', projectId, author: { type: 'system' }, text: 'Aviso', createdAt: Date.now() })
    expect(() => saveLiveTranscript({ projectId, id: 'msg-normal-01', lines: [{ who: 'user', text: 'x' }], live: true })).toThrow(/no válida/)
    expect(() => saveLiveTranscript({ projectId, id: 'voz-tramo-0002', lines: [{ who: 'hacker', text: 'x' }] as never, live: true })).toThrow(/no válida/)
    expect(() => saveLiveTranscript({ projectId, id: '../x', lines: [], live: true })).toThrow(/no válida/)
  })

  it('un tramo vacío no deja nada en el chat', () => {
    const before = messages().length
    saveLiveTranscript({ projectId, id: 'voz-tramo-0003', lines: [{ who: 'voice', text: '   ' }], live: false })
    expect(messages().length).toBe(before)
  })
})
