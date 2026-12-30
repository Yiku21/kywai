import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { initRunJournal, journalEnd, journalEntries, journalMarkResumed, journalPlanned, journalStart } from './runJournal'

describe('registro de trabajo en marcha', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kywai-journal-'))
    initRunJournal(dir)
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('lo que estaba en marcha sigue apuntado tras un reinicio; lo terminado no', () => {
    journalStart({ runId: 'a', projectId: 'p', planning: true, plain: true })
    journalStart({ runId: 'b', projectId: 'p', planning: false, plain: false })
    journalPlanned('a')
    journalEnd('b')
    initRunJournal(dir) // como al volver a arrancar
    expect(journalEntries().map((e) => [e.runId, e.planning, e.plain, !!e.resumed])).toEqual([['a', false, true, false]])
  })

  it('recuerda que ya se retomó sola, también al volver a apuntarla y entre reinicios', () => {
    journalStart({ runId: 'a', projectId: 'p', planning: false, plain: false })
    const startedAt = journalEntries()[0].startedAt
    journalMarkResumed('a')
    journalStart({ runId: 'a', projectId: 'p', planning: false, plain: false })
    initRunJournal(dir)
    expect(journalEntries()).toEqual([{ runId: 'a', projectId: 'p', planning: false, plain: false, startedAt, resumed: 1 }])
    journalMarkResumed('a')
    initRunJournal(dir)
    expect(journalEntries()[0].resumed).toBe(2)
    // Un registro de antes de contar (sí o no) vale por una vez.
    writeFileSync(join(dir, 'active-runs.json'), JSON.stringify({ runs: [{ runId: 'v', projectId: 'p', resumed: true }] }))
    initRunJournal(dir)
    expect(journalEntries()[0].resumed).toBe(1)
  })

  it('un archivo roto o con entradas raras no impide arrancar', () => {
    writeFileSync(join(dir, 'active-runs.json'), '{no es json')
    initRunJournal(dir)
    expect(journalEntries()).toEqual([])
    writeFileSync(join(dir, 'active-runs.json'), JSON.stringify({ runs: [null, { runId: 7 }, { runId: 'ok', projectId: 'p' }] }))
    initRunJournal(dir)
    expect(journalEntries()).toEqual([{ runId: 'ok', projectId: 'p', startedAt: 0, planning: false, plain: false }])
    journalEnd('ok')
    expect(JSON.parse(readFileSync(join(dir, 'active-runs.json'), 'utf8'))).toEqual({ runs: [] })
  })
})
