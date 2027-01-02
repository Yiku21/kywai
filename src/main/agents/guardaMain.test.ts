import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { carpetaMarcas, comoRutina, envDeRutina, envGanchos, marcarParche, marcasDe, parchesDe, prepararGanchos, scriptGancho, setGitGlobal, setGuardaBase, soltarParche, type ParcheGuardado } from './guardaMain'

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

  it('fuera de una rutina y sin parches, git va como siempre', () => {
    const env = envDeRutina({})
    expect(env).toMatchObject({ GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'include.path' })
    expect(existsSync(env.GIT_CONFIG_VALUE_0)).toBe(false)
    expect(git(['config', 'core.hooksPath'], env).out.trim()).toBe('')
    expect(git(['push', '-q', 'origin', 'main'], env).ok).toBe(true)
  })

  it('también con corchetes en la ruta', () => {
    const raro = join(raiz, '[web] tienda')
    renameSync(repo, raro)
    repo = raro
    const env = envDeRutina(process.env)
    marcarParche(parche('t13'), [git(['rev-parse', 'HEAD']).out.trim()])
    expect(git(['push', '-q', 'origin', 'main'], env).out).toContain('esperan el permiso')
  }, 30_000)

  it('también si la carpeta del proyecto es un enlace', () => {
    const enlace = join(raiz, 'enlace')
    symlinkSync(repo, enlace, 'junction')
    marcarParche({ ...parche('t12'), repos: [enlace], carpetas: [enlace] }, ['f'.repeat(40)])
    expect(git(['config', 'core.hooksPath'], envDeRutina(process.env)).out.trim()).not.toBe('')
    soltarParche('t12')
  })

  it('un agente que ya trabajaba cuando se apuntó el parche tampoco puede subirlo', () => {
    const deAntes = envDeRutina(process.env)
    writeFileSync(join(repo, 'b.txt'), 'parche\n')
    marcarParche(parche('t12'), [git(['hash-object', 'b.txt']).out.trim()])
    git(['add', 'b.txt'])
    git(['commit', '-q', '-m', 'colado'], deAntes)
    const r = git(['push', '-q', 'origin', 'main'], deAntes)
    expect(r.ok).toBe(false)
    expect(r.out).toContain('esperan el permiso')
    soltarParche('t12')
    expect(git(['push', '-q', 'origin', 'main'], deAntes).ok).toBe(true)
  }, 30_000)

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

  const parche = (taskId: string): ParcheGuardado => ({ taskId, projectId: 'p1', runId: 'r', chat: 'c', title: 'Parche\ncon salto', description: '', estado: 'espera', desde: 1, repos: [repo] })
  it('el registro de parches se lee por proyecto', () => {
    marcarParche(parche('t8'), ['a', 'b'])
    expect(parchesDe('p1')).toEqual([parche('t8')])
    expect(marcasDe('t8')).toEqual(['a', 'b'])
    expect(parchesDe('p2')).toEqual([])
    soltarParche('t8')
    expect(parchesDe('p1')).toEqual([])
  })

  it('el mismo contenido en un commit nuevo tampoco sale', () => {
    expect(git(['push', '-q', 'origin', 'main']).ok).toBe(true)
    writeFileSync(join(repo, 'b.txt'), 'parche\n')
    marcarParche(parche('t10'), [git(['hash-object', 'b.txt']).out.trim()])
    const env = envDeRutina(process.env)
    git(['add', 'b.txt'])
    git(['commit', '-q', '-m', 'colado'], env)
    expect(git(['push', '-q', 'origin', 'main'], env).ok).toBe(false)
    soltarParche('t10')
  }, 30_000)

  it('con un parche pendiente siguen funcionando los ganchos globales de la persona', () => {
    const suyos = join(raiz, 'suyos')
    mkdirSync(suyos)
    writeFileSync(join(suyos, 'pre-commit'), '#!/bin/sh\necho gancho-suyo >&2\nexit 1\n')
    chmodSync(join(suyos, 'pre-commit'), 0o755)
    const global = join(raiz, 'gitconfig')
    writeFileSync(global, `[core]\n\thooksPath = ${suyos.replace(/\\/g, '/')}\n`)
    marcarParche(parche('t11'), ['f'.repeat(40)])
    const env = { ...envDeRutina(process.env), GIT_CONFIG_GLOBAL: global }
    const r = git(['commit', '-q', '--allow-empty', '-m', 'x'], env)
    expect(r.ok).toBe(false)
    expect(r.out).toContain('gancho-suyo')
    soltarParche('t11')
  }, 30_000)

  it('con un parche pendiente, el pre-push del repositorio sigue viendo todas las ramas que se suben', () => {
    const hook = join(repo, '.git', 'hooks', 'pre-push')
    writeFileSync(hook, '#!/bin/sh\nwhile read lref lsha rref rsha; do\n  echo "no: $rref" >&2; exit 1\ndone\nexit 0\n')
    chmodSync(hook, 0o755)
    marcarParche(parche('t14'), ['f'.repeat(40)])
    const r = git(['push', '-q', 'origin', 'main'], envDeRutina(process.env))
    expect(r.ok).toBe(false)
    expect(r.out).toContain('no: refs/heads/main')
    soltarParche('t14')
  }, 30_000)

  it('un parche que espera permiso no se sube, ni dentro de otra rama; lo demás sí', () => {
    const cabeza = (): string => git(['rev-parse', 'HEAD']).out.trim()
    expect(git(['push', '-q', 'origin', 'main']).ok).toBe(true)
    git(['checkout', '-q', '-b', 'parche'])
    writeFileSync(join(repo, 'b.txt'), 'parche\n')
    git(['add', 'b.txt'])
    git(['commit', '-q', '-m', 'parche'])
    marcarParche(parche('t9'), [cabeza()])
    const env = envDeRutina(process.env)
    expect(env.KYWAI_RUTINA).toBeUndefined()
    git(['checkout', '-q', '-b', 'otra'])
    writeFileSync(join(repo, 'c.txt'), 'otra\n')
    git(['add', 'c.txt'])
    git(['commit', '-q', '-m', 'otra'], env)
    const mala = git(['push', '-q', 'origin', 'otra'], env)
    expect(mala.ok).toBe(false)
    expect(mala.out).toContain('esperan el permiso')
    // Una rama limpia sale igual que siempre, también si es main: esto no es una rutina.
    git(['checkout', '-q', 'main'])
    git(['commit', '-q', '--allow-empty', '-m', 'limpio'], env)
    expect(git(['push', '-q', 'origin', 'main'], env).ok).toBe(true)
    soltarParche('t9')
    expect(git(['config', 'core.hooksPath'], env).out.trim()).toBe('')
    expect(git(['push', '-q', 'origin', 'otra'], env).ok).toBe(true)
  }, 30_000)
})
