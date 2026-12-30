import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { carpetaMarcas, comoRutina, envDeRutina, envGanchos, prepararGanchos, scriptGancho, setGitGlobal, setGuardaBase } from './guardaMain'

let raiz: string
let repo: string

const git = (args: string[], env: NodeJS.ProcessEnv = {}): { ok: boolean; out: string } => {
  const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env } })
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` }
}

beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), 'guarda-main-'))
  setGuardaBase(join(raiz, 'kywai'))
  setGitGlobal(() => '', false)
  const remoto = join(raiz, 'remoto.git')
  execFileSync('git', ['init', '-q', '--bare', remoto])
  repo = join(raiz, 'repo')
  mkdirSync(repo)
  git(['init', '-q', '-b', 'main'])
  git(['config', 'user.email', 'prueba@example.com'])
  git(['config', 'user.name', 'Prueba'])
  git(['remote', 'add', 'origin', remoto])
  writeFileSync(join(repo, 'a.txt'), 'hola\n')
  git(['add', 'a.txt'])
  git(['commit', '-q', '-m', 'primero'])
})

afterEach(() => {
  rmSync(raiz, { recursive: true, force: true })
})

describe('guardaMain', () => {
  it('el gancho es shell válido (también con una comilla en el camino)', () => {
    expect(spawnSync('sh', ['-n'], { input: scriptGancho("/x/con 'comilla'") }).status).toBe(0)
  })

  it('fuera de una rutina no añade nada', () => {
    expect(envDeRutina({})).toEqual({})
  })

  it('suma su core.hooksPath a las GIT_CONFIG_* que ya hubiera', () => {
    const env = envGanchos('/x/ganchos', { GIT_CONFIG_COUNT: '2' })
    expect(env).toMatchObject({ GIT_CONFIG_COUNT: '3', GIT_CONFIG_KEY_2: 'core.hooksPath', GIT_CONFIG_VALUE_2: '/x/ganchos' })
  })

  it('en una rutina, rechaza el push a main y a etiquetas, y deja subir una rama', async () => {
    await comoRutina('t1', repo, async () => {
      const env = envDeRutina(process.env)
      expect(env.KYWAI_RUTINA).toBe('1')
      const main = git(['push', '-q', 'origin', 'main'], env)
      expect(main.ok).toBe(false)
      expect(main.out).toContain('una rutina no puede publicar')
      git(['tag', 'v1.0.0'])
      expect(git(['push', '-q', 'origin', 'v1.0.0'], env).ok).toBe(false)
      git(['checkout', '-q', '-b', 'rutina/arreglo'])
      expect(git(['push', '-q', 'origin', 'rutina/arreglo'], env).ok).toBe(true)
    })
    expect(existsSync(join(carpetaMarcas(), 't1'))).toBe(false)
  })

  it('con la marca de la carpeta basta, sin variables (agentes que ya estaban encendidos)', async () => {
    const dir = prepararGanchos()!
    await comoRutina('t2', repo, async () => {
      const r = git(['-c', `core.hooksPath=${dir}`, 'push', '-q', 'origin', 'main'])
      expect(r.ok).toBe(false)
    })
    // Sin rutina en marcha, el mismo gancho deja pasar.
    expect(git(['-c', `core.hooksPath=${dir}`, 'push', '-q', 'origin', 'main']).ok).toBe(true)
  })

  it('pasa al gancho que el repositorio ya tenía', async () => {
    const hook = join(repo, '.git', 'hooks', 'pre-commit')
    writeFileSync(hook, `#!/bin/sh\necho hecho > "${join(raiz, 'precommit.txt').replace(/\\/g, '/')}"\nexit 1\n`)
    chmodSync(hook, 0o755)
    await comoRutina('t3', repo, async () => {
      writeFileSync(join(repo, 'b.txt'), 'b\n')
      git(['add', 'b.txt'])
      const r = git(['commit', '-q', '-m', 'segundo'], envDeRutina(process.env))
      expect(r.ok).toBe(false)
    })
    expect(existsSync(join(raiz, 'precommit.txt'))).toBe(true)
  })

  it('en la nube apunta la configuración global mientras hay rutinas y la quita al acabar', async () => {
    const llamadas: string[][] = []
    let actual = ''
    setGitGlobal((args) => {
      llamadas.push(args)
      if (args[0] === '--get') return actual
      if (args[0] === '--unset') actual = ''
      else actual = args[1]
      return ''
    })
    await comoRutina('t4', repo, async () => {
      expect(actual).toContain('ganchos-git')
    })
    expect(actual).toBe('')
    // Si ya tenía su propio core.hooksPath global, no se toca.
    actual = '/suyo'
    await comoRutina('t5', repo, async () => undefined)
    expect(actual).toBe('/suyo')
    expect(llamadas.some((a) => a[0] === '--unset')).toBe(true)
  })
})
