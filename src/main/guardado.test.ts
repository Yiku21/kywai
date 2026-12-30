// @vitest-environment node
// Lo que se guarda en el disco: que un fallo al escribir no pierda nada y que al reiniciar vuelva todo.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

const fail = vi.hoisted(() => ({ left: 0, match: '' }))
vi.mock('node:fs', async (original) => {
  const m = await original<typeof import('node:fs')>()
  const renameSync = (a: string, b: string): void => {
    if (fail.match && String(b).includes(fail.match) && fail.left-- > 0) throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' })
    m.renameSync(a, b)
  }
  return { ...m, default: { ...m, renameSync }, renameSync }
})

import * as conv from './conversations'
import { pickWinner, type ExploreCandidate } from './explore'
import { memoryPromptSections } from './memory'
import { createProjectWithContext } from './nuevoProyecto'
import * as store from './projects'
import { createRoutine, initRoutines, runRoutineNow } from './routines'

const root = mkdtempSync(join(tmpdir(), 'guardado-'))
store.initProjects(root)
const onDisk = (dir: string): { instructions: string; contextIds?: string[] } => JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'))
afterEach(() => {
  fail.match = ''
  vi.spyOn(console, 'error').mockRestore()
})

it('los documentos de contexto siguen ahí al reiniciar', async () => {
  const doc = join(mkdtempSync(join(tmpdir(), 'docs-')), 'brief.md')
  writeFileSync(doc, '# b')
  const p = createProjectWithContext('W', { filePaths: [doc] })
  store.flushAll()
  expect(memoryPromptSections(p.id).join('\n')).toContain('brief.md')
  vi.resetModules()
  const again = await import('./projects')
  again.initProjects(root)
  expect((await import('./memory')).memoryPromptSections(p.id).join('\n')).toContain('brief.md')
  again.scheduleSave(p.id)
  again.flushAll()
  expect(onDisk(p.dir).contextIds).toHaveLength(1)
})

it('si no se puede guardar el proyecto, se reintenta (también al cerrar)', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const p = store.createProject('G')
  store.flushAll()
  Object.assign(fail, { match: 'project.json', left: 2 })
  store.getProject(p.id).instructions = 'uno'
  store.scheduleSave(p.id)
  await vi.waitFor(() => expect(onDisk(p.dir).instructions).toBe('uno'), { timeout: 6000 })

  fail.left = 2
  store.getProject(p.id).instructions = 'dos'
  store.scheduleSave(p.id)
  store.flushAll()
  expect(onDisk(p.dir).instructions).toBe('dos')
}, 10_000)

it('una conversación en segundo plano que no se puede guardar sigue pendiente y no se pierde', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const p = store.createProject('C')
  const say = (text: string): void => void store.upsertMessage({ id: text, projectId: p.id, runId: 'r1', author: { type: 'user' }, text, createdAt: Date.now() })
  say('primero')
  conv.conversationOfRun(p.id, 'r1')
  const cid = store.getProject(p.id).conversation!.id
  conv.newConversation(p.id)
  Object.assign(fail, { match: cid, left: 1 })
  say('segundo')
  const file = join(p.dir, 'conversaciones', `${cid}.json`)
  await vi.waitFor(() => expect(readFileSync(file, 'utf8')).toContain('segundo'), { timeout: 6000 })

  // Sin poder escribir, abrirla avisa en vez de soltar lo que solo está en memoria.
  say('tercero')
  fail.left = 99
  expect(() => conv.openConversation(p.id, cid)).toThrow(/No se pudo guardar/)
  fail.left = 0
  conv.openConversation(p.id, cid)
  expect(store.getProject(p.id).messages.map((m) => m.text)).toEqual(['primero', 'segundo', 'tercero'])
}, 10_000)

it('una rutina en marcha no se olvida por muchas veces que se salte', async () => {
  const p = store.createProject('R')
  let sent = 0
  initRoutines({ send: async () => ({ runId: `run-${++sent}` }), runState: () => 'waiting', projectBusy: () => false, webBases: () => [], notice: () => {} } as never)
  const r = createRoutine(p.id, { name: 'X', request: 'Haz X', trigger: { type: 'webhook' } } as never)
  for (let i = 0; i < 25; i++) await runRoutineNow(p.id, r.id)
  expect(sent).toBe(1)
  expect(store.getProject(p.id).routines![0].runs!.length).toBeLessThanOrEqual(20)
})

it('«/explorar» solo premia a quien pasa la comprobación', () => {
  const c = (taskId: string, over: Partial<ExploreCandidate>): ExploreCandidate => ({ taskId, agentName: taskId, done: true, lines: 5, ...over })
  expect(pickWinner([c('a', { verdict: 'failed', tests: 'failed' }), c('b', { verdict: 'failed', tests: 'passed' }), c('c', { tests: 'failed' })])).toBeNull()
  expect(pickWinner([c('a', { verdict: 'passed', tests: 'failed' }), c('b', { verdict: 'failed', tests: 'passed' })])?.taskId).toBe('a')
  expect(pickWinner([c('a', { verdict: 'passed', tests: 'none' }), c('b', { verdict: 'passed', tests: 'passed', lines: 90 })])?.taskId).toBe('b')
})

it('en una carpeta con más de 3000 archivos se ven todos', async () => {
  const d = mkdtempSync(join(tmpdir(), 'muchos-'))
  for (let i = 0; i < 3200; i++) {
    const s = join(d, `c${i % 40}`)
    if (!existsSync(s)) mkdirSync(s)
    writeFileSync(join(s, `${i}.txt`), '')
  }
  expect(readdirSync(d)).toHaveLength(40)
  expect((await store.snapshotFiles(d)).size).toBe(3200)
})
