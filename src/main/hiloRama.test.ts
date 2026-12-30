// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HiloConflict, NothingNew, commitHiloBranch, hiloBranchName, hiloPrState, openHiloPr } from './hiloRama'

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

describe('rama por hilo', () => {
  it('nombre de la rama', () => {
    expect(hiloBranchName('Arreglar el botón de exportar', 0)).toBe('kywai/hilo-arreglar-el-boton-de-exportar-0')
  })

  it('sin git: crea el repositorio y deja solo los archivos del hilo en su rama', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-sin-git-'))
    writeFileSync(join(dir, 'pagos.ts'), 'export const x = 1\n')
    writeFileSync(join(dir, 'otra.ts'), 'no es del hilo\n')
    const r = await commitHiloBranch({ dir, title: 'Cobrar en euros', body: 'Hecho por Codex', files: ['pagos.ts'], now: 1 })
    expect(r.initialized).toBe(true)
    expect(r.pushed).toBe(false)
    expect(git(dir, 'ls-tree', '--name-only', r.branch)).toBe('pagos.ts')
    expect(git(dir, 'log', '-1', '--format=%s', r.branch)).toBe('Cobrar en euros')
  })

  it('con git: no toca tu rama ni tus archivos, y una segunda vez va encima del commit anterior', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-git-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    writeFileSync(join(dir, 'a.ts'), 'uno\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    writeFileSync(join(dir, 'a.ts'), 'dos\n')
    writeFileSync(join(dir, 'b.ts'), 'a medias del usuario\n')
    const r = await commitHiloBranch({ dir, title: 'Cambiar a', body: '', files: ['a.ts'], now: 2 })
    expect(r.base).toBe('main')
    expect(git(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('main')
    expect(git(dir, 'status', '--porcelain')).toContain('b.ts')
    expect(git(dir, 'show', `${r.branch}:a.ts`)).toBe('dos')
    expect(git(dir, 'ls-tree', '--name-only', r.branch).split('\n')).toEqual(['a.ts'])
    writeFileSync(join(dir, 'a.ts'), 'tres\n')
    const again = await commitHiloBranch({ dir, title: 'Cambiar a', body: '', files: ['a.ts'], branch: r.branch })
    expect(again.branch).toBe(r.branch)
    expect(git(dir, 'rev-parse', `${again.commit}^`)).toBe(r.commit)
    expect(readFileSync(join(dir, 'a.ts'), 'utf8')).toBe('tres\n')
    await expect(commitHiloBranch({ dir, title: 'Cambiar a', body: '', files: ['a.ts'], branch: r.branch })).rejects.toBeInstanceOf(NothingNew)
  })

  it('sin git y con el archivo ya hecho antes: no es un choque, tampoco en la segunda petición', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-previo-'))
    const B = (x: string): Buffer => Buffer.from(x)
    writeFileSync(join(dir, 'carrito.js'), 'bien\n')
    writeFileSync(join(dir, 'total.js'), 'mal\n')
    const r = await commitHiloBranch({ dir, title: 'Arreglar', body: '', files: ['carrito.js'], edits: [{ path: 'carrito.js', before: B('mal\n'), after: B('bien\n') }], now: 4 })
    expect(git(dir, 'show', `${r.branch}:carrito.js`)).toBe('bien')
    writeFileSync(join(dir, 'total.js'), 'bien\n')
    const two = await commitHiloBranch({ dir, title: 'Arreglar', body: '', files: ['total.js'], branch: r.branch, edits: [{ path: 'total.js', before: B('mal\n'), after: B('bien\n') }] })
    expect(git(dir, 'show', `${two.branch}:total.js`)).toBe('bien')
  })

  it('sube lo que dejó el hilo (su instantánea), no lo que tengas a medias en la carpeta', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-medias-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    writeFileSync(join(dir, 'a.ts'), 'uno\n')
    writeFileSync(join(dir, 'viejo.ts'), 'se borra\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    // El hilo dejó «dos» y borró viejo.ts; luego tú seguiste escribiendo en a.ts sin guardar.
    writeFileSync(join(dir, 'a.ts'), 'dos\ny lo mío a medias\n')
    const B = (x: string): Buffer => Buffer.from(x)
    const edits = [
      { path: 'a.ts', before: B('uno\n'), after: B('dos\n') },
      { path: 'viejo.ts', before: B('se borra\n'), after: null }
    ]
    const r = await commitHiloBranch({ dir, title: 'Hilo', body: '', files: ['a.ts', 'viejo.ts'], edits, now: 3 })
    expect(git(dir, 'show', `${r.branch}:a.ts`)).toBe('dos')
    expect(git(dir, 'ls-tree', '--name-only', r.branch)).toBe('a.ts')
    expect(readFileSync(join(dir, 'a.ts'), 'utf8')).toBe('dos\ny lo mío a medias\n')
  })

  it('PR en borrador con gh; sin gh, la página para crearlo', async () => {
    const r = { branch: 'kywai/hilo-x', base: 'main', commit: 'c', pushed: true, github: 'yo/repo' }
    const calls: string[][] = []
    const withGh = await openHiloPr('/tmp', r, 'X', 'cuerpo', async (_cmd, args) => {
      calls.push(args)
      if (args[1] === 'view') throw new Error('no pull requests found')
      return 'https://github.com/yo/repo/pull/7\n'
    })
    expect(withGh).toEqual({ url: 'https://github.com/yo/repo/pull/7', created: true })
    expect(calls[1]).toContain('--draft')
    const noGh = await openHiloPr('/tmp', r, 'X', 'cuerpo', async () => {
      throw Object.assign(new Error('gh: not found'), { code: 'ENOENT' })
    })
    expect(noGh?.created).toBe(false)
    expect(noGh?.url).toContain('compare/main...kywai%2Fhilo-x')
    expect(await openHiloPr('/tmp', { ...r, pushed: false }, 'X', '', async () => '')).toBeNull()
  })

  it('si tenías cambios sin guardar en el mismo archivo, solo viaja lo que hizo el hilo (mezcla de 3 vías)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-mezcla-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    writeFileSync(join(dir, 'a.ts'), 'uno\ndos\ntres\ncuatro\ncinco\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    const B = (x: string): Buffer => Buffer.from(x)
    // Antes de la tarea ya tenías «UNO» sin guardar; la tarea cambió «cinco» por «CINCO».
    const r = await commitHiloBranch({ dir, title: 'Mezcla', body: '', files: ['a.ts'], edits: [{ path: 'a.ts', before: B('UNO\ndos\ntres\ncuatro\ncinco\n'), after: B('UNO\ndos\ntres\ncuatro\nCINCO\n') }], now: 4 })
    expect(git(dir, 'show', `${r.branch}:a.ts`)).toBe('uno\ndos\ntres\ncuatro\nCINCO')
  })

  it('si lo del hilo choca con la rama, no guarda nada y dice qué archivo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-choque-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    writeFileSync(join(dir, 'a.ts'), 'uno\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    const B = (x: string): Buffer => Buffer.from(x)
    const p = commitHiloBranch({ dir, title: 'Choque', body: '', files: ['a.ts'], edits: [{ path: 'a.ts', before: B('otro\n'), after: B('mío\n') }], now: 5 })
    await expect(p).rejects.toBeInstanceOf(HiloConflict)
    expect(git(dir, 'branch', '--list', 'kywai/*')).toBe('')
  })

  it('con remoto: sale de tu rama tal como está en él y no sube tus commits sin subir', async () => {
    const remote = mkdtempSync(join(tmpdir(), 'hilo-remoto-'))
    git(remote, 'init', '-q', '--bare', '-b', 'main')
    const dir = mkdtempSync(join(tmpdir(), 'hilo-local-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    git(dir, 'remote', 'add', 'origin', remote)
    writeFileSync(join(dir, 'a.ts'), 'uno\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    git(dir, 'push', '-q', 'origin', 'main')
    writeFileSync(join(dir, 'secreto.ts'), 'aún no lo subo\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'local')
    const B = (x: string): Buffer => Buffer.from(x)
    const r = await commitHiloBranch({ dir, title: 'Remoto', body: '', files: ['a.ts'], edits: [{ path: 'a.ts', before: B('uno\n'), after: B('dos\n') }], now: 6 })
    expect(r.pushed).toBe(true)
    expect(git(remote, 'ls-tree', '--name-only', r.branch)).toBe('a.ts')
    expect(git(remote, 'log', '--format=%s', r.branch)).toBe('Remoto\ninicio')

    // Una rama tuya que no está en el remoto: la del hilo se queda en este equipo.
    git(dir, 'checkout', '-q', '-b', 'solo-mia')
    const r2 = await commitHiloBranch({ dir, title: 'Solo local', body: '', files: ['a.ts'], edits: [{ path: 'a.ts', before: B('uno\n'), after: B('tres\n') }], now: 7 })
    expect(r2).toMatchObject({ pushed: false, localOnly: true })
  })

  it('un archivo que choca se queda fuera y el resto se guarda; si la subida falla, la rama local no se mueve', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hilo-parcial-'))
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, 'config', 'user.name', 'Noa')
    git(dir, 'config', 'user.email', 'noa@example.com')
    writeFileSync(join(dir, 'a.ts'), 'uno\n')
    git(dir, 'add', '.')
    git(dir, 'commit', '-qm', 'inicio')
    const B = (x: string): Buffer => Buffer.from(x)
    const r = await commitHiloBranch({ dir, title: 'Parcial', body: '', files: ['a.ts', 'b.ts'], edits: [{ path: 'a.ts', before: B('otro\n'), after: B('mío\n') }, { path: 'b.ts', before: null, after: B('nuevo\n') }], now: 8 })
    expect(r.conflicts).toEqual(['a.ts'])
    expect(git(dir, 'show', `${r.branch}:a.ts`)).toBe('uno')
    expect(git(dir, 'show', `${r.branch}:b.ts`)).toBe('nuevo')

    git(dir, 'remote', 'add', 'origin', join(dir, 'no-existe.git'))
    git(dir, 'update-ref', 'refs/remotes/origin/main', 'main')
    const fetchless = (args: string[], o: { cwd: string; env?: Record<string, string> }): Promise<string> =>
      args[0] === 'fetch' ? Promise.resolve('') : Promise.resolve(execFileSync('git', args, { cwd: o.cwd, env: { ...process.env, ...o.env }, encoding: 'utf8' }).trim())
    await expect(commitHiloBranch({ dir, title: 'Parcial', body: '', files: ['b.ts'], edits: [{ path: 'b.ts', before: B('nuevo\n'), after: B('otra vez\n') }], branch: r.branch }, fetchless)).rejects.toThrow()
    expect(git(dir, 'rev-parse', r.branch)).toBe(r.commit)
  })
})

describe('en qué quedó el PR del hilo', () => {
  const url = 'https://github.com/acme/web/pull/7'
  const answer = (out: string | Error) => async () => {
    if (out instanceof Error) throw out
    return out
  }
  it('fusionado, abierto o cerrado, según GitHub', async () => {
    expect(await hiloPrState('/tmp', url, answer('{"state":"MERGED"}'))).toBe('MERGED')
    expect(await hiloPrState('/tmp', url, answer('{"state":"OPEN"}'))).toBe('OPEN')
    expect(await hiloPrState('/tmp', url, answer('{"state":"CLOSED"}'))).toBe('CLOSED')
  })
  it('sin respuesta, o sin PR de verdad (la página para crearlo), no se sabe', async () => {
    expect(await hiloPrState('/tmp', url, answer(new Error('sin red')))).toBeNull()
    expect(await hiloPrState('/tmp', 'https://github.com/acme/web/compare/master...rama?expand=1', answer('{"state":"MERGED"}'))).toBeNull()
  })
})
