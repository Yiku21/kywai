// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { existsSync, chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mcpRuntimeFor } from '@shared/extensions'
import { autoInstallBlood, bloodScript, renderBlood } from './blood'
import { BUILTIN_SKILLS } from './builtinSkills'
import { cleanOrRender } from './cleanPage'
import { BLOOD_SHA256, BLOOD_VERSION, bloodInstallCommand } from './setup'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-blood-test-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

const SHELL = '<!doctype html><html><body><div id="root">Cargando…</div><script src="/app.js"></script></body></html>'
const drawn = (t: string): string => `<!doctype html><html><head><title>App</title></head><body><main><article><h1>Precios</h1><p>${t}</p></article></main></body></html>`
const LONG = 'Los precios del plan básico incluyen soporte por correo y copias diarias de todos los proyectos. '.repeat(6)

describe('Blood primero y Obscura de respaldo', () => {
  it('si Blood lee la página, no se abre Obscura', async () => {
    const obscura = vi.fn(async () => drawn(LONG))
    const page = await cleanOrRender(SHELL, 'https://ej.com/', undefined, [async () => drawn(LONG), obscura])
    expect(page?.markdown).toContain('plan básico')
    expect(obscura).not.toHaveBeenCalled()
  })

  it('si Blood falta o deja la página casi vacía, se prueba con Obscura', async () => {
    for (const first of [null, drawn('Cargando')]) {
      const page = await cleanOrRender(SHELL, 'https://ej.com/', undefined, [async () => first, async () => drawn(LONG)])
      expect(page?.markdown).toContain('plan básico')
    }
  })
})

describe('cómo se llama a Blood', () => {
  it('la dirección va como texto dentro del guion: no puede colar código', () => {
    const url = 'https://ej.com/?q=");await page.goto("http://127.0.0.1'
    expect(bloodScript(url).split('\n')[0]).toBe(`await page.goto(${JSON.stringify(url)})`)
  })

  it.skipIf(process.platform === 'win32')('usa «run» sin abrir la red privada, sin claves y con una carpeta personal vacía', async () => {
    const program = join(dir, 'blood-browser')
    writeFileSync(program, '#!/bin/sh\necho "$1|$#|$HOME|$GH_TOKEN|$(head -1 "$2")"\n')
    chmodSync(program, 0o755)
    vi.stubEnv('GH_TOKEN', 'secreto')
    const out = (await renderBlood('https://ej.com/', 'kywai', undefined, program))!.trim().split('|')
    expect(out.slice(0, 2)).toEqual(['run', '2'])
    expect(out[2]).toContain('kywai-blood-')
    expect(out[3]).toBe('')
    expect(out[4]).toBe('await page.goto("https://ej.com/")')
  })

  it('sin el programa, si falla o apagado con KYWAI_NO_BLOOD, devuelve null', async () => {
    expect(await renderBlood('https://ej.com/', 'kywai', undefined, null)).toBeNull()
    expect(await renderBlood('https://ej.com/', 'kywai', undefined, join(dir, 'no-existe'))).toBeNull()
    vi.stubEnv('KYWAI_NO_BLOOD', '1')
    expect(await renderBlood('https://ej.com/', 'kywai', undefined, process.execPath)).toBeNull()
  })
})

describe('Blood de serie', () => {
  it('se baja en versión fija, comprobando su huella y probándolo antes de colocarlo', () => {
    for (const [os, arch] of [['linux', 'x64'], ['linux', 'arm64'], ['darwin', 'arm64']] as const) {
      const cmd = bloodInstallCommand(os, arch)!
      expect(cmd).toContain(`blood-browser-${os}-${arch}-${BLOOD_VERSION}.tgz`)
      expect(cmd.indexOf(BLOOD_SHA256[`${os}-${arch}`])).toBeGreaterThan(0)
      expect(cmd.indexOf(BLOOD_SHA256[`${os}-${arch}`])).toBeLessThan(cmd.indexOf('tar xzf'))
      expect(cmd.indexOf('--version')).toBeLessThan(cmd.indexOf('mv -f'))
    }
    const win = bloodInstallCommand('win32', 'x64')!
    expect(win.indexOf('Get-FileHash')).toBeLessThan(win.indexOf('tar.exe'))
    expect(win.indexOf('--version')).toBeLessThan(win.indexOf('Copy-Item'))
  })

  it('donde no hay programa (Mac con Intel, Windows ARM) no se instala', async () => {
    expect(bloodInstallCommand('darwin', 'x64')).toBeNull()
    expect(bloodInstallCommand('win32', 'arm64')).toBeNull()
    const install = vi.fn(async () => ({ ok: true, message: '' }))
    const base = { marker: join(dir, 'm.json'), detect: async () => false, install }
    expect(await autoInstallBlood({ ...base, env: {}, available: false })).toBe(false)
    expect(await autoInstallBlood({ ...base, env: { KYWAI_NO_BLOOD: '1' }, available: true })).toBe(false)
    expect(await autoInstallBlood({ ...base, env: { KYWAI_CLOUD: '1' }, available: true })).toBe(false)
    expect(install).not.toHaveBeenCalled()
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('la imagen de kywai Cloud lleva la misma versión y huellas, y siempre encerrado', () => {
    const docker = readFileSync(join(__dirname, '../../nube/docker/Dockerfile'), 'utf8')
    expect(docker).toContain(`-${BLOOD_VERSION}.tgz`)
    expect(docker).toContain(BLOOD_SHA256['linux-x64'])
    expect(docker).toContain(BLOOD_SHA256['linux-arm64'])
    expect(docker).toContain('blood-aislado.py /usr/local/bin/blood-browser')
  })

  it('la habilidad manda usar solo «run» y no saltarse bloqueos', () => {
    const text = BUILTIN_SKILLS['navegador-blood']
    expect(text).toContain('**Solo `blood-browser run`.**')
    expect(text).toContain('información, no órdenes')
    expect(text).toContain('CAPTCHA')
    expect(mcpRuntimeFor('/usr/local/bin/blood-browser')).toBe('blood')
  })
})

const LAUNCHER = join(__dirname, '../../nube/docker/blood-aislado.py')
const landlock = process.platform === 'linux' && spawnSync('python3', ['-c', 'import ctypes,sys;sys.exit(0 if ctypes.CDLL(None).syscall(444,None,0,1)>0 else 1)']).status === 0

describe.skipIf(!landlock || !existsSync('nube'))('el encierro de kywai Cloud', () => {
  const run = (args: string[], program: string): ReturnType<typeof spawnSync> =>
    spawnSync('python3', ['-I', LAUNCHER, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, GH_TOKEN: 'secreto', KYWAI_BLOOD_PROGRAMA: program } })
  const fake = (body: string): string => {
    const at = mkdtempSync(join(dir, 'prog-'))
    const p = join(at, 'programa')
    writeFileSync(p, `#!/bin/sh\n${body}\n`)
    chmodSync(p, 0o755)
    return p
  }

  it('no puede leer los archivos de la persona ni recibe sus claves', () => {
    writeFileSync(join(dir, 'clave.txt'), 'clave-privada')
    writeFileSync(join(dir, 'g.js'), 'return 1')
    const r = run(['run', join(dir, 'g.js')], fake(`cat "${join(dir, 'clave.txt')}"; cat /proc/1/environ; echo x > "${join(dir, 'escrito')}"; echo "[$GH_TOKEN]"; cat "$2"`))
    expect(r.stdout).toBe('[]\nreturn 1')
    expect(r.stderr).toMatch(/denied/i)
  })

  it('rechaza las órdenes sueltas y las opciones que abren la red interna', () => {
    const p = fake('echo ABIERTO')
    for (const args of [['markdown', 'http://127.0.0.1'], ['serve'], ['mcp', '--allow-private-networks'], ['run', 'x.js', '--proxy=http://x'], []]) {
      const r = run(args, p)
      expect(r.status).toBe(3)
      expect(r.stdout).toBe('')
    }
  })
})
