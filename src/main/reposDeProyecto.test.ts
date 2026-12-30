import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { repoDeGitHub } from '@shared/reposDeProyecto'
import { commitHiloBranch } from './hiloRama'
import { memoryPromptSections } from './memory'
import { createProjectWithContext, contextoDeProyecto } from './nuevoProyecto'
import * as store from './projects'
import { __probarRepos, anadirRepo, carpetaDe, ponerAlDia, quitarRepo, reposDe, reposDeCuenta, reposListos, type Clonar } from './reposDeProyecto'

const base = mkdtempSync(join(tmpdir(), 'kywai-repos-'))
const casa = join(base, 'proyectos')
store.initProjects(join(base, 'workspace'))
afterAll(() => {
  __probarRepos()
  store.flushAll()
  rmSync(base, { recursive: true, force: true })
})

const git = (dir: string, ...args: string[]): string => execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=p@example.com', ...args], { cwd: dir, encoding: 'utf8' }).trim()

/** Un repositorio «de GitHub» en el disco, con un archivo. */
function remoto(nombre: string): string {
  const dir = join(base, `${nombre}.origen`)
  mkdirSync(dir, { recursive: true })
  git(dir, 'init', '--quiet', '-b', 'main')
  writeFileSync(join(dir, 'app.txt'), 'uno\n')
  writeFileSync(join(dir, 'otro.txt'), 'otro\n')
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'primero')
  return dir
}

const sinCuenta = (): Promise<string> => Promise.reject(new Error('To get started with GitHub CLI, please run:  gh auth login'))
/** Clona del disco y deja la dirección de GitHub como remoto. */
const delDisco: Clonar = async (repo, destino) => {
  git(base, 'clone', '--quiet', join(base, `${repo.split('/')[1]}.origen`), destino)
  git(destino, 'remote', 'set-url', 'origin', `https://github.com/${repo}.git`)
}

beforeEach(() => __probarRepos({ casa: () => casa, clonar: delDisco, exec: async () => '{"login":"ana","id":7}' }))

describe('repositorios de un proyecto', () => {
  it('entiende «dueño/repo» y las direcciones de GitHub, y nada más', () => {
    for (const x of ['ana/web', 'https://github.com/ana/web', 'github.com/ana/web.git', 'git@github.com:ana/web.git', 'https://github.com/ana/web/tree/main/src?x=1']) expect(repoDeGitHub(x)).toBe('ana/web')
    for (const x of ['web', 'ana/web/src', 'https://gitlab.com/ana/web', '--upload-pack=x/y', 'ana/..', '', null]) expect(repoDeGitHub(x)).toBeNull()
  })

  it('el primero es la carpeta de trabajo y los demás van aparte; la petición los espera', async () => {
    remoto('web')
    remoto('api')
    const p = createProjectWithContext('Mi app', { repos: ['ana/web', 'https://github.com/ana/api'], agentAccess: 'ask' })
    expect(p.repos?.map((r) => r.estado)).toEqual(['trayendo', 'trayendo'])
    expect(p.agentAccess).toBe('ask')
    expect(await reposListos(p.id, false)).toBe(true)
    const [web, api] = reposDe(p.id)
    expect(web).toMatchObject({ repo: 'ana/web', estado: 'listo', principal: true })
    expect(store.workRoot(p.id)).toBe(join(casa, 'web'))
    expect(carpetaDe(p.id, api)).toBe(join(p.dir, 'repos', 'api'))
    expect(existsSync(join(p.dir, 'repos', 'api', 'app.txt'))).toBe(true)
    const texto = memoryPromptSections(p.id).join('\n')
    expect(texto).toContain('ana/web: es la carpeta del proyecto')
    expect(texto).toContain(join(p.dir, 'repos', 'api'))
  })

  it('un repositorio mal escrito no deja un proyecto a medias', () => {
    const antes = store.listProjects().length
    expect(() => createProjectWithContext('Mal', { repos: ['https://gitlab.com/a/b'] })).toThrow()
    expect(store.listProjects()).toHaveLength(antes)
  })

  it('si no se puede traer lo dice, no deja restos y se puede reintentar', async () => {
    remoto('privado')
    __probarRepos({ casa: () => casa, exec: sinCuenta, clonar: async () => Promise.reject(new Error('sin acceso')) })
    const p = createProjectWithContext('Privado', { repos: ['ana/privado'] })
    await reposListos(p.id, false)
    expect(reposDe(p.id)[0]).toMatchObject({ estado: 'error', error: 'sin acceso' })
    expect(store.getProject(p.id).project.workDir).toBeUndefined()
    expect(memoryPromptSections(p.id).join('\n')).toContain('todavía no está en este equipo (sin acceso)')
    __probarRepos({ casa: () => casa, clonar: delDisco, exec: sinCuenta })
    anadirRepo(p.id, 'ana/privado')
    await reposListos(p.id, false)
    expect(reposDe(p.id)[0]).toMatchObject({ estado: 'listo', principal: true })
    expect(reposDe(p.id)[0].error).toBeUndefined()
  })

  it('no trae otra copia si la carpeta del proyecto ya es ese repositorio, y quitarlo no borra nada', async () => {
    remoto('mio')
    const dir = join(base, 'mio-local')
    await delDisco('ana/mio', dir, false, new AbortController().signal)
    const p = store.createProject('Ya lo tengo')
    store.setWorkDir(p.id, dir)
    anadirRepo(p.id, 'ana/mio')
    await reposListos(p.id, false)
    expect(reposDe(p.id)).toEqual([{ repo: 'ana/mio', estado: 'listo', principal: true }])
    expect(store.workRoot(p.id)).toBe(dir)
    quitarRepo(p.id, 'ANA/mio')
    expect(reposDe(p.id)).toEqual([])
    expect(store.getProject(p.id).project.workDir).toBeUndefined()
    expect(existsSync(join(dir, 'app.txt'))).toBe(true)
  })

  it('cambiar la carpeta de trabajo suelta el repositorio que la ocupaba', async () => {
    remoto('viejo')
    const p = createProjectWithContext('Cambio', { repos: ['ana/viejo'] })
    await reposListos(p.id, false)
    const otra = join(base, 'otra')
    mkdirSync(otra)
    store.setWorkDir(p.id, otra)
    expect(reposDe(p.id)).toEqual([])
  })

  it('lista los repositorios de la cuenta y dice si falta entrar', async () => {
    __probarRepos({ exec: async () => JSON.stringify([{ full_name: 'ana/web', private: true, description: null, pushed_at: '2026-12-01T00:00:00Z' }, { full_name: 'ana/vieja', archived: true }]) })
    expect((await reposDeCuenta()).repos).toEqual([{ repo: 'ana/web', privado: true, descripcion: '', subido: Date.parse('2026-12-01T00:00:00Z') }])
    __probarRepos({ exec: sinCuenta })
    expect(await reposDeCuenta()).toEqual({ repos: [], problema: 'cuenta' })
    __probarRepos({ exec: () => Promise.reject(Object.assign(new Error('x'), { code: 'ENOENT' })) })
    expect((await reposDeCuenta()).problema).toBe('programa')
  })

  it('los documentos de un proyecto que ya existe se añaden y se quitan', () => {
    const doc = join(base, 'notas.md')
    writeFileSync(doc, 'hola')
    const p = createProjectWithContext('Docs', { about: 'Algo' })
    const c = contextoDeProyecto(p.id, { anadir: [doc] })
    expect(c).toMatchObject({ about: 'Algo', documentos: [{ name: 'notas.md' }] })
    expect(contextoDeProyecto(p.id, { quitar: [c.documentos[0].id] }).documentos).toEqual([])
  })
})

describe('poner al día la carpeta', () => {
  const montar = (nombre: string): { origen: string; dir: string } => {
    const origen = remoto(nombre)
    const dir = join(base, `${nombre}-copia`)
    git(base, 'clone', '--quiet', origen, dir)
    return { origen, dir }
  }
  const publicar = (origen: string, archivo: string, texto: string): void => {
    writeFileSync(join(origen, archivo), texto)
    git(origen, 'add', '.')
    git(origen, 'commit', '-qm', 'nuevo')
  }

  it('lo que hizo un hilo y ya se fusionó no estorba para traer lo nuevo', async () => {
    const { origen, dir } = montar('dia')
    git(origen, 'config', 'receive.denyCurrentBranch', 'ignore')
    // El hilo cambió un archivo y creó otro; siguen sin guardar en la carpeta.
    writeFileSync(join(dir, 'app.txt'), 'dos\n')
    writeFileSync(join(dir, 'nuevo.txt'), 'nuevo\n')
    const r = await commitHiloBranch({ dir, title: 'Cambio', body: 'x', files: ['app.txt', 'nuevo.txt'] })
    expect(r.pushed).toBe(true)
    git(origen, 'merge', '--squash', '--quiet', r.branch)
    git(origen, 'commit', '-qm', 'fusionado')
    publicar(origen, 'otro.txt', 'de otra persona\n')
    expect(await ponerAlDia(dir)).toBe(true)
    expect(readFileSync(join(dir, 'otro.txt'), 'utf8')).toBe('de otra persona\n')
    expect(readFileSync(join(dir, 'app.txt'), 'utf8')).toBe('dos\n')
    expect(git(dir, 'status', '--porcelain')).toBe('')
  })

  it('no pisa un cambio propio que choca, y respeta el que no', async () => {
    const { origen, dir } = montar('choca')
    writeFileSync(join(dir, 'app.txt'), 'lo mío\n')
    publicar(origen, 'app.txt', 'lo suyo\n')
    const antes = git(dir, 'rev-parse', 'HEAD')
    expect(await ponerAlDia(dir)).toBe(false)
    expect(readFileSync(join(dir, 'app.txt'), 'utf8')).toBe('lo mío\n')
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(antes)
    const b = montar('libre')
    writeFileSync(join(b.dir, 'app.txt'), 'lo mío\n')
    publicar(b.origen, 'otro.txt', 'lo suyo\n')
    expect(await ponerAlDia(b.dir)).toBe(true)
    expect(readFileSync(join(b.dir, 'app.txt'), 'utf8')).toBe('lo mío\n')
    expect(readFileSync(join(b.dir, 'otro.txt'), 'utf8')).toBe('lo suyo\n')
  })
})
