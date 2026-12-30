/// <reference types="node" />
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ProjectSummary } from '@shared/types'
import { buildProjectCard, buildProjectCards } from './projectCard'

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim()

const project = (over: Partial<ProjectSummary>): ProjectSummary => ({ id: 'p1', name: 'Tienda', dir: '/x', createdAt: 0, updatedAt: 0, ...over })

let root: string
let repo: string
let wtMerged: string
let wtOpen: string
let now: number

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'ficha-')))
  repo = join(root, 'repo')
  mkdirSync(repo)
  git(repo, 'init', '-q', '-b', 'main')
  writeFileSync(join(repo, 'a.txt'), 'uno\n')
  writeFileSync(join(repo, 'AGENTS.md'), '# Reglas\n- Nunca subas código al repositorio público.\n- Usa español.\n')
  writeFileSync(join(repo, 'CLAUDE.md'), '- No toques `workspace/`.\n- Nunca subas código al repositorio público.\n')
  writeFileSync(join(repo, '.env'), 'NUNCA_SE_LEE=sk-abcdefghijklmnopqrstuvwxyz0123\n')
  git(repo, 'add', 'a.txt', 'AGENTS.md', 'CLAUDE.md')
  git(repo, 'commit', '-q', '-m', 'inicio')
  // Rama con trabajo sin fusionar.
  git(repo, 'checkout', '-q', '-b', 'feat/pagos')
  writeFileSync(join(repo, 'pagos.txt'), 'x\n')
  git(repo, 'add', 'pagos.txt')
  git(repo, 'commit', '-q', '-m', 'Añade pagos')
  git(repo, 'checkout', '-q', 'main')
  // Rama ya fusionada con su carpeta de trabajo.
  wtMerged = join(root, 'wt-merged')
  git(repo, 'worktree', 'add', '-q', '-b', 'feat/hecho', wtMerged)
  // Otra carpeta de trabajo con trabajo sin fusionar: no se puede limpiar.
  wtOpen = join(root, 'wt-open')
  git(repo, 'worktree', 'add', '-q', wtOpen, 'feat/pagos')
  // Cambios sin guardar en la carpeta principal.
  writeFileSync(join(repo, 'a.txt'), 'dos\n')
  now = Date.now() + 1000
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('ficha de un proyecto con git de verdad', () => {
  it('lee el estado, lo que está a medias y las carpetas que se pueden quitar', async () => {
    const c = await buildProjectCard(project({ workDir: repo, updatedAt: 5 }), { now })
    expect(c.isGit).toBe(true)
    expect(c.defaultBranch).toBe('main')
    expect(c.currentBranch).toBe('main')
    expect(c.status).toBe('active')
    expect(c.lastActivityFrom).toBe('commit')
    expect(c.dirtyFiles).toBe(2) // a.txt cambiado y .env sin seguir
    expect(c.hanging.map((b) => [b.name, b.ahead, b.subject])).toEqual([['feat/pagos', 1, 'Añade pagos']])
    expect(c.folders.map((f) => f.path).sort()).toEqual([wtMerged, wtOpen].sort())
    expect(c.cleanable.map((f) => f.path)).toEqual([wtMerged])
    expect(c.rules).toEqual(['Nunca subas código al repositorio público.', 'No toques workspace/.'])
    expect(c.rulesFrom).toEqual(['AGENTS.md', 'CLAUDE.md'])
  })

  it('una carpeta con cambios sin guardar no se ofrece para limpiar', async () => {
    writeFileSync(join(wtMerged, 'sucio.txt'), 'x')
    const c = await buildProjectCard(project({ workDir: repo }), { now })
    expect(c.folders.find((f) => f.path === wtMerged)).toMatchObject({ merged: true, clean: false })
    expect(c.cleanable).toEqual([])
    rmSync(join(wtMerged, 'sucio.txt'))
  })

  it('es de solo lectura: no cambia ramas, archivos ni el índice', async () => {
    const before = [git(repo, 'branch', '-a'), git(repo, 'status', '--porcelain'), git(repo, 'worktree', 'list'), readFileSync(join(repo, 'a.txt'), 'utf8')]
    await buildProjectCard(project({ workDir: repo }), { now })
    expect([git(repo, 'branch', '-a'), git(repo, 'status', '--porcelain'), git(repo, 'worktree', 'list'), readFileSync(join(repo, 'a.txt'), 'utf8')]).toEqual(before)
    expect(existsSync(wtMerged)).toBe(true)
  })

  it('nunca abre .env ni nada que no sea AGENTS.md, CLAUDE.md o GEMINI.md', async () => {
    const opened: string[] = []
    await buildProjectCard(project({ workDir: repo }), {
      now,
      readText: (_dir, name) => {
        opened.push(name)
        return null
      }
    })
    expect(opened.sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'])
  })

  it('no sigue un enlace que apunta fuera de la carpeta', async () => {
    const dir = join(root, 'enlace')
    mkdirSync(dir)
    writeFileSync(join(root, 'fuera.md'), '- Nunca hagas esto fuera.\n')
    try {
      symlinkSync(join(root, 'fuera.md'), join(dir, 'AGENTS.md'))
    } catch {
      return // sin permiso para enlaces simbólicos (Windows sin modo desarrollador)
    }
    const c = await buildProjectCard(project({ workDir: dir }), { now })
    expect(c.rules).toEqual([])
  })
})

describe('proyectos sin git o sin carpeta', () => {
  it('sin carpeta: estado según la última vez que se usó', async () => {
    const day = 86_400_000
    const c = await buildProjectCard(project({ createdAt: 0, updatedAt: now - 40 * day }), { now })
    expect(c.note).toBe('no-folder')
    expect(c.status).toBe('dormant')
    expect(c.lastActivityFrom).toBe('project')
  })
  it('sin carpeta y nunca usado: sin decidir', async () => {
    const c = await buildProjectCard(project({ createdAt: 100, updatedAt: 100 }), { now })
    expect(c.status).toBe('undecided')
  })
  it('carpeta que ya no existe: sin decidir y con aviso', async () => {
    const c = await buildProjectCard(project({ workDir: join(root, 'no-existe') }), { now })
    expect(c.note).toBe('missing')
    expect(c.status).toBe('undecided')
  })
  it('carpeta sin git', async () => {
    const dir = join(root, 'sin-git')
    mkdirSync(dir)
    writeFileSync(join(dir, 'AGENTS.md'), '- Nunca borres la base de datos.\n')
    const c = await buildProjectCard(project({ workDir: dir, createdAt: 0, updatedAt: now - 3 * 86_400_000 }), { now })
    expect(c.note).toBe('no-git')
    expect(c.isGit).toBe(false)
    expect(c.status).toBe('active')
    expect(c.rules).toEqual(['Nunca borres la base de datos.'])
  })
  it('varios proyectos a la vez, cada uno con su ficha', async () => {
    const list = await buildProjectCards([project({ id: 'a', workDir: repo }), project({ id: 'b' })], { now })
    expect(list.map((c) => c.projectId)).toEqual(['a', 'b'])
  })
})
