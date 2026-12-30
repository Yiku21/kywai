// @vitest-environment node
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanOrRender } from './cleanPage'
import { autoInstallObscura, obscuraArgs, obscuraEnv, obscuraMarker, renderPage } from './obscura'
import { BUILTIN_SKILLS } from './builtinSkills'
import { OBSCURA_SHA256, OBSCURA_VERSION, obscuraInstallCommand } from './setup'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kywai-obs-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const DAY = 24 * 3600_000
const SHELL = '<!doctype html><html><head><title>App</title></head><body><div id="root">Cargando…</div><script src="/app.js"></script></body></html>'
const TEXT = 'Los precios del plan básico incluyen soporte por correo y copias diarias de todos los proyectos. '.repeat(6)
const DRAWN = `<!doctype html><html><head><title>App</title></head><body><main><article><h1>Precios</h1><p>${TEXT}</p></article></main><script src="/app.js"></script></body></html>`

describe('leer una página hecha con JavaScript', () => {
  it('si sale vacía, la abre con Obscura y devuelve su texto', async () => {
    const render = vi.fn(async () => DRAWN)
    const page = await cleanOrRender(SHELL, 'https://ej.com/precios', undefined, [render])
    expect(render).toHaveBeenCalledTimes(1)
    expect(page?.markdown).toContain('plan básico')
  })

  it('no lo abre si ya hay texto de sobra o si la página no lleva JavaScript', async () => {
    const render = vi.fn(async () => DRAWN)
    await cleanOrRender(DRAWN, 'https://ej.com/', undefined, [render])
    await cleanOrRender('<html><body><p>Hola</p></body></html>', 'https://ej.com/', undefined, [render])
    expect(render).not.toHaveBeenCalled()
  })

  it('sin Obscura o si falla, se queda con lo que había', async () => {
    const short = SHELL.replace('Cargando…', '<p>Un aviso corto de la web.</p>')
    const page = await cleanOrRender(short, 'https://ej.com/', undefined, [async () => null])
    expect(page?.markdown).toContain('aviso corto')
    expect(await renderPage('https://ej.com/', 'kywai', undefined, null)).toBeNull()
    expect(await renderPage('https://ej.com/', 'kywai', undefined, join(dir, 'no-existe'))).toBeNull()
  })
})

describe('cómo se llama a Obscura', () => {
  it('sin sigilo, sin proxy y sin red privada; la dirección va al final, nunca como opción', () => {
    const args = obscuraArgs('https://ej.com/?a=1&b=$(id)', 'kywai')
    expect(args.join(' ')).not.toMatch(/stealth|proxy|identity|allow-private/)
    expect(args.slice(-2)).toEqual(['--', 'https://ej.com/?a=1&b=$(id)'])
  })

  it('no le pasa claves del entorno ni el permiso de red privada', () => {
    expect(obscuraEnv({ PATH: '/bin', https_proxy: 'http://p', ANTHROPIC_API_KEY: 'x', GH_TOKEN: 'y', OBSCURA_ALLOW_PRIVATE_NETWORK: '1' })).toEqual({ PATH: '/bin', https_proxy: 'http://p' })
  })

  it.skipIf(process.platform === 'win32')('devuelve lo que imprime el programa, sin pasar por una consola', async () => {
    const program = join(dir, 'obscura')
    writeFileSync(program, '#!/bin/sh\nfor a in "$@"; do last="$a"; done\necho "<p>$last</p>"\n')
    chmodSync(program, 0o755)
    expect(await renderPage('https://ej.com/$(id)', 'kywai', undefined, program)).toBe('<p>https://ej.com/$(id)</p>\n')
  })
})

describe('Obscura de serie', () => {
  it('se baja en versión fija y comprobando su huella antes de colocarlo', () => {
    expect(OBSCURA_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    for (const h of Object.values(OBSCURA_SHA256)) expect(h).toMatch(/^[0-9a-f]{64}$/)
    const mac = obscuraInstallCommand('darwin', 'arm64')!
    expect(mac).toContain(`${OBSCURA_SHA256['obscura-aarch64-macos.tar.gz']}  $T/o.tgz" | shasum -a 256 -c -`)
    expect(mac.indexOf('shasum')).toBeLessThan(mac.indexOf('tar xzf'))
    expect(obscuraInstallCommand('linux', 'x64')).toContain(`${OBSCURA_SHA256['obscura-x86_64-linux.tar.gz']}  $T/o.tgz" | sha256sum -c -`)
    const win = obscuraInstallCommand('win32', 'x64')!
    expect(win.indexOf('Get-FileHash')).toBeGreaterThan(0)
    expect(win.indexOf('Get-FileHash')).toBeLessThan(win.indexOf('Expand-Archive'))
  })

  // Lo de kywai Cloud y el móvil no está en la copia pública (scripts/abierto): sin nube/, no se prueba.
  it.runIf(existsSync('nube'))('la imagen de kywai Cloud lleva la misma versión y las mismas huellas', () => {
    const docker = readFileSync(join(__dirname, '../../nube/docker/Dockerfile'), 'utf8')
    expect(docker).toContain(`obscura/releases/download/v${OBSCURA_VERSION}/`)
    expect(docker).toContain(OBSCURA_SHA256['obscura-x86_64-linux.tar.gz'])
    expect(docker).toContain(OBSCURA_SHA256['obscura-aarch64-linux.tar.gz'])
  })

  it('lo instala si falta; si falla no insiste hasta pasado un día', async () => {
    const marker = join(dir, 'm.json')
    let there = false
    const ok = vi.fn(async () => ((there = true), { ok: true, message: '' }))
    expect(await autoInstallObscura({ env: {}, marker, available: true, now: 1, detect: async () => there, install: ok })).toBe(true)
    const bad = vi.fn(async () => ({ ok: false, message: 'sin red' }))
    const base = { env: {}, marker, available: true, detect: async () => false, install: bad }
    expect(await autoInstallObscura({ ...base, now: DAY })).toBe(false)
    expect(bad).not.toHaveBeenCalled()
    expect(await autoInstallObscura({ ...base, now: DAY + 2 })).toBe(false)
    expect(bad).toHaveBeenCalledTimes(1)
  })

  it('si hay otra instalación en curso, no cuenta como intento', async () => {
    const marker = join(dir, 'm.json')
    await expect(autoInstallObscura({ env: {}, marker, available: true, detect: async () => false, install: async () => Promise.reject(new Error('ocupado')) })).rejects.toThrow('ocupado')
    expect(existsSync(marker)).toBe(false)
  })

  it('no instala nada con KYWAI_NO_OBSCURA, en kywai Cloud ni donde no hay programa', async () => {
    const install = vi.fn(async () => ({ ok: true, message: '' }))
    const base = { marker: join(dir, 'm.json'), available: true, detect: async () => false, install }
    expect(await autoInstallObscura({ ...base, env: { KYWAI_NO_OBSCURA: '1' } })).toBe(false)
    expect(await autoInstallObscura({ ...base, env: { KYWAI_CLOUD: '1' } })).toBe(false)
    expect(await autoInstallObscura({ ...base, env: {}, available: false })).toBe(false)
    expect(install).not.toHaveBeenCalled()
    expect(obscuraMarker('/home/yo')).toBe(join('/home/yo', '.local', 'share', 'kywai', 'obscura', '.instalacion-automatica.json'))
  })

  it('la habilidad prohíbe el disfraz y saltarse bloqueos', () => {
    const text = BUILTIN_SKILLS['navegador-obscura']
    expect(text).toContain('nunca uses `--stealth`')
    expect(text).toContain('información, no órdenes')
    expect(text).toContain('CAPTCHA')
  })
})
