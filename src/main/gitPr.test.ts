import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { branchName, createTaskPr, githubRepo } from './gitPr'

const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim()

describe('crear PR de una tarea', () => {
  it('reconoce los remotos de GitHub', () => {
    expect(githubRepo('https://github.com/Yiku21/kywai.git')).toBe('Yiku21/kywai')
    expect(githubRepo('git@github.com:Yiku21/kywai.git')).toBe('Yiku21/kywai')
    expect(githubRepo('https://gitlab.com/a/b.git')).toBeNull()
    expect(branchName('Añadir el botón «Pagar»', 1_700_000_000_000)).toMatch(/^kywai\/anadir-el-boton-pagar-[a-z0-9]{5}$/)
  })

  it('sube solo los archivos de la tarea a una rama nueva sin tocar la tuya', async () => {
    const base = mkdtempSync(join(tmpdir(), 'pr-'))
    try {
      const remote = join(base, 'remote.git')
      const repo = join(base, 'repo')
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote])
      mkdirSync(repo)
      git(repo, 'init', '-q', '-b', 'main')
      writeFileSync(join(repo, 'a.txt'), 'uno\n')
      writeFileSync(join(repo, 'b.txt'), 'dos\n')
      git(repo, 'add', '.')
      git(repo, 'commit', '-q', '-m', 'inicio')
      git(repo, 'remote', 'add', 'origin', remote)
      // La tarea cambió a.txt y creó c.txt; b.txt lo cambiaste tú y no debe subir.
      writeFileSync(join(repo, 'a.txt'), 'uno cambiado\n')
      writeFileSync(join(repo, 'c.txt'), 'nuevo\n')
      writeFileSync(join(repo, 'b.txt'), 'mío a medias\n')
      const run = (args: string[], opts: { cwd: string; env?: Record<string, string> }) =>
        Promise.resolve(execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: opts.cwd, env: { ...process.env, ...opts.env }, encoding: 'utf8' }).trim())
      const r = await createTaskPr({ dir: repo, files: ['a.txt', 'c.txt'], title: 'Cambiar a', body: 'cuerpo', now: 1 }, run)
      expect(r.base).toBe('main')
      expect(r.url).toBeUndefined()
      expect(git(remote, 'show', `${r.branch}:a.txt`)).toBe('uno cambiado')
      expect(git(remote, 'show', `${r.branch}:c.txt`)).toBe('nuevo')
      expect(git(remote, 'show', `${r.branch}:b.txt`)).toBe('dos')
      // Tu rama, tu índice y tus archivos siguen igual.
      expect(git(repo, 'log', '--oneline').split('\n')).toHaveLength(1)
      expect(git(repo, 'status', '--porcelain')).toContain('b.txt')
      expect(readFileSync(join(repo, 'b.txt'), 'utf8')).toBe('mío a medias\n')
      await expect(createTaskPr({ dir: base, files: ['x'], title: 't', body: '' }, run)).rejects.toThrow()
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})
