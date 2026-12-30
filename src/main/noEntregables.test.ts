import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Artifact, ProjectState } from '@shared/types'
import { dentroDeRepoAnidado, esRaizNoEntregable, esRutaNoEntregable } from './noEntregables'

vi.mock('./events', () => ({ emit: vi.fn(), emitMobileOnly: vi.fn() }))

describe('carpetas que no son entregables', () => {
  it('repos/ solo en la carpeta interna del proyecto; graphify-out/ siempre', () => {
    expect(esRaizNoEntregable('repos', true)).toBe(true)
    expect(esRaizNoEntregable('repos', false)).toBe(false)
    expect(esRaizNoEntregable('graphify-out', false)).toBe(true)
    expect(esRaizNoEntregable('artifacts', true)).toBe(false)
  })

  it('una ruta es de repos/ o graphify-out/ solo si empieza por esa carpeta', () => {
    expect(esRutaNoEntregable('repos/kywai/src/a.webp', true)).toBe(true)
    expect(esRutaNoEntregable('graphify-out/graph.json', true)).toBe(true)
    expect(esRutaNoEntregable('artifacts/repos/a.md', true)).toBe(false)
    expect(esRutaNoEntregable('repos', true)).toBe(false)
    expect(esRutaNoEntregable('repos/a.md', false)).toBe(false)
  })

  it('repo anidado: cuenta cualquier carpeta con .git por debajo de la raíz, no la raíz', () => {
    const git = (...dirs: string[]) => (d: string) => dirs.includes(d)
    expect(dentroDeRepoAnidado('clon/src/a.png', git('clon'))).toBe(true)
    expect(dentroDeRepoAnidado('a/b/c.png', git('a/b'))).toBe(true)
    expect(dentroDeRepoAnidado('clon/a.png', git(''))).toBe(false)
    expect(dentroDeRepoAnidado('informe.pdf', git('', 'informe.pdf'))).toBe(false)
    expect(dentroDeRepoAnidado('artifacts/a.png', git('clon'))).toBe(false)
  })
})

describe('escáner de archivos y migración', () => {
  let work = ''
  let store: typeof import('./projects')
  beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'kywai-noentregables-'))
    store = await import('./projects')
    store.initProjects(work)
  })
  afterAll(() => rmSync(work, { recursive: true, force: true }))

  const put = (dir: string, rel: string): void => {
    mkdirSync(join(dir, rel, '..'), { recursive: true })
    writeFileSync(join(dir, rel), 'x')
  }

  it('snapshotFiles se salta repos/ y graphify-out/ en la carpeta del proyecto, y deja artifacts/', async () => {
    const dir = join(work, 'proyecto')
    put(dir, 'project.json')
    put(dir, 'artifacts/informe.pdf')
    put(dir, 'repos/kywai/src/arte.webp')
    put(dir, 'repos/wt-pr1/a.ts')
    put(dir, 'graphify-out/graph.json')
    expect([...(await store.snapshotFiles(dir)).keys()]).toEqual(['artifacts/informe.pdf'])
  })

  it('en la carpeta del usuario, repos/ sí se mira (solo graphify-out/ no)', async () => {
    const dir = join(work, 'del-usuario')
    put(dir, 'repos/notas.md')
    put(dir, 'graphify-out/graph.json')
    expect([...(await store.snapshotFiles(dir)).keys()]).toEqual(['repos/notas.md'])
  })

  it('la migración quita de repos/ y graphify-out/ del registro, una sola vez, y lo demás se queda', () => {
    const art = (id: string, relPath: string): Artifact => ({ id, projectId: 'p', name: id, relPath, kind: 'other', size: 1, createdAt: 1 })
    const st = {
      project: { id: 'p', name: 'P', dir: work, createdAt: 1, updatedAt: 1 },
      messages: [{ id: 'm', artifactIds: ['a1', 'a2'] }],
      tasks: [{ id: 't', artifactIds: ['a2', 'a3', 'a4'] }],
      artifacts: [art('a1', 'artifacts/video.mp4'), art('a2', 'repos/kywai/arte.webp'), art('a3', 'graphify-out/graph.json'), art('a4', 'conversaciones/x.md')],
      attachments: []
    } as unknown as ProjectState
    expect(store.cleanRepoArtifacts(st)).toBe(true)
    expect(st.artifacts.map((a) => a.id)).toEqual(['a1', 'a4'])
    expect(st.messages[0].artifactIds).toEqual(['a1'])
    expect(st.tasks[0].artifactIds).toEqual(['a4'])
    expect(store.cleanRepoArtifacts(st)).toBe(false)
  })

  it('snapshotFiles se salta conversaciones/, avances/ e historial/ de kywai en la carpeta del proyecto', async () => {
    const dir = join(work, 'proyecto-chats')
    put(dir, 'project.json')
    put(dir, 'artifacts/checklist.md')
    put(dir, 'conversaciones/c-mx01gpcy-8d5955.json')
    put(dir, 'conversaciones/borradas/c-vieja.json')
    put(dir, 'avances/captura.png')
    put(dir, 'historial/chat-2026-10-01.json')
    expect([...(await store.snapshotFiles(dir)).keys()]).toEqual(['artifacts/checklist.md'])
  })

  it('en la carpeta del usuario, una carpeta suya llamada conversaciones/ sí se mira', async () => {
    const dir = join(work, 'del-usuario-chats')
    put(dir, 'conversaciones/entrevista.md')
    expect([...(await store.snapshotFiles(dir)).keys()]).toEqual(['conversaciones/entrevista.md'])
  })

  it('la migración quita conversaciones/ del registro, una sola vez; lo demás se queda', () => {
    const art = (id: string, relPath: string): Artifact => ({ id, projectId: 'p', name: id, relPath, kind: 'other', size: 1, createdAt: 1 })
    const st = {
      project: { id: 'p', name: 'P', dir: work, createdAt: 1, updatedAt: 1 },
      messages: [{ id: 'm', artifactIds: ['a1', 'a2'] }],
      tasks: [{ id: 't', artifactIds: ['a2', 'a3'] }],
      artifacts: [art('a1', 'artifacts/checklist.md'), art('a2', 'conversaciones/c-mx01gpcy-8d5955.json'), art('a3', 'conversaciones/borradas/c-vieja.json')],
      attachments: []
    } as unknown as ProjectState
    expect(store.cleanConversationArtifacts(st)).toBe(true)
    expect(st.artifacts.map((a) => a.id)).toEqual(['a1'])
    expect(st.messages[0].artifactIds).toEqual(['a1'])
    expect(st.tasks[0].artifactIds).toEqual([])
    expect(store.cleanConversationArtifacts(st)).toBe(false)
  })

  it('snapshotFiles se salta compartido.json (la libreta de los proyectos compartidos) solo en la carpeta del proyecto', async () => {
    const dir = join(work, 'proyecto-compartido')
    put(dir, 'project.json')
    put(dir, 'compartido.json')
    put(dir, 'artifacts/plan.md')
    expect([...(await store.snapshotFiles(dir)).keys()]).toEqual(['artifacts/plan.md'])
    const suyo = join(work, 'del-usuario-compartido')
    put(suyo, 'compartido.json')
    expect([...(await store.snapshotFiles(suyo)).keys()]).toEqual(['compartido.json'])
  })

  it('compartido.json ya registrado como entregable se quita del registro; lo demás se queda', () => {
    const art = (id: string, relPath: string): Artifact => ({ id, projectId: 'p', name: id, relPath, kind: 'other', size: 1, createdAt: 1 })
    const st = {
      project: { id: 'p', name: 'P', dir: work, createdAt: 1, updatedAt: 1 },
      messages: [{ id: 'm', artifactIds: ['a1', 'a2'] }],
      tasks: [{ id: 't', artifactIds: ['a2'] }],
      artifacts: [art('a1', 'artifacts/plan.md'), art('a2', 'compartido.json')],
      attachments: []
    } as unknown as ProjectState
    expect(store.cleanSidecarArtifacts(st)).toBe(true)
    expect(st.artifacts.map((a) => a.id)).toEqual(['a1'])
    expect(st.messages[0].artifactIds).toEqual(['a1'])
    expect(st.tasks[0].artifactIds).toEqual([])
    expect(store.cleanSidecarArtifacts(st)).toBe(false)
  })

  it('con carpeta de trabajo propia no toca el registro (las rutas son de la carpeta del usuario)', () => {
    const st = {
      project: { id: 'p', name: 'P', dir: work, workDir: '/tmp/x', createdAt: 1, updatedAt: 1 },
      messages: [],
      tasks: [],
      artifacts: [{ id: 'a1', projectId: 'p', name: 'a', relPath: 'repos/notas.md', kind: 'other', size: 1, createdAt: 1 }],
      attachments: []
    } as unknown as ProjectState
    expect(store.cleanRepoArtifacts(st)).toBe(true)
    expect(st.artifacts).toHaveLength(1)
    expect(st.reposCleaned).toBe(true)
  })
})
