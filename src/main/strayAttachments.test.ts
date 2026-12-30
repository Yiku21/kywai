import { afterAll, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as store from './projects'

const root = mkdtempSync(join(tmpdir(), 'kywai-stray-'))
store.initProjects(root)
afterAll(() => {
  store.flushAll()
  rmSync(root, { recursive: true, force: true })
})

describe('archivos que un agente deja junto a los adjuntos', () => {
  it('cuenta lo nuevo de attachments/ desde que empezó la tarea, pero no los adjuntos del usuario ni lo de antes', async () => {
    const p = store.createProject('Logo')
    const dir = join(p.dir, 'attachments')
    mkdirSync(dir, { recursive: true })
    const old = Date.now() - 600_000
    // El adjunto del usuario (aunque se haya vuelto a guardar) y un archivo de otra tarea de antes.
    writeFileSync(join(dir, 'oficial-lirio.png'), 'x')
    store.getProject(p.id).attachments.push({ id: 'a1', name: 'oficial-lirio.png', relPath: 'attachments/oficial-lirio.png', size: 1 } as never)
    writeFileSync(join(dir, 'de-antes.png'), 'x')
    utimesSync(join(dir, 'de-antes.png'), old / 1000, old / 1000)
    const start = Date.now() - 1000
    writeFileSync(join(dir, 'oficial-lirio-sin-logo.png'), 'png')
    writeFileSync(join(dir, '.oculto'), 'x')
    const found = await store.strayAttachmentFiles(p.id, start)
    expect([...found.keys()]).toEqual(['attachments/oficial-lirio-sin-logo.png'])
    expect(found.get('attachments/oficial-lirio-sin-logo.png')?.size).toBe(3)
  })

  it('con carpeta de trabajo mira también .ai-cowork/adjuntos/, con la ruta desde esa carpeta', async () => {
    const work = mkdtempSync(join(root, 'trabajo-'))
    const p = store.createProject('Con carpeta')
    store.getProject(p.id).project.workDir = work
    mkdirSync(join(work, '.ai-cowork', 'adjuntos'), { recursive: true })
    writeFileSync(join(work, '.ai-cowork', 'adjuntos', 'firma.png'), 'png')
    const found = await store.strayAttachmentFiles(p.id, Date.now() - 1000)
    expect([...found.keys()]).toEqual(['.ai-cowork/adjuntos/firma.png'])
    expect(store.resolveProjectFile(p.id, '.ai-cowork/adjuntos/firma.png')).toBe(join(work, '.ai-cowork', 'adjuntos', 'firma.png'))
  })

  it('sin carpeta de adjuntos no falla', async () => {
    const p = store.createProject('Vacío')
    rmSync(join(p.dir, 'attachments'), { recursive: true, force: true })
    expect((await store.strayAttachmentFiles(p.id, 0)).size).toBe(0)
  })
})
