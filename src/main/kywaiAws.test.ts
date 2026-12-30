// build/nube/kywai-aws.py con un `aws` de mentira que sigue los pasos de `aws login --remote` (24 dic 2026).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const AWS = `#!/bin/sh
case "$1" in
  --version) echo aws-cli/2 ;;
  sts) cat "$HOME/cuenta" ;;
  login)
    echo $$ >> "$HOME/pids"
    echo 'Please visit the following URL:'; echo; echo 'https://ejemplo.signin.aws.amazon.com/x'; echo
    read -r codigo
    [ "$codigo" = BUENO ] || { echo 'aws: [ERROR]: Failed to decode the verification code.'; exit 255; }
    if [ -f "$HOME/cuenta" ]; then
      echo 'Profile default is already configured to use session VIEJA. Do you want to overwrite it to use NUEVA instead? (y/n): '
      read -r si; [ "$si" = y ] || exit 1
    fi
    echo NUEVA > "$HOME/cuenta"; echo 'Updated profile default to use NUEVA credentials.' ;;
esac
`

// Es un programa del espacio (Linux): usa /proc y FIFO.
describe.skipIf(process.platform !== 'linux')('kywai-aws.py', () => {
  let home = ''
  const run = (...args: string[]): { code: number | null; out: string } => {
    const r = spawnSync('python3', [resolve('build/nube/kywai-aws.py'), ...args], { env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 20_000 })
    return { code: r.status, out: r.stdout + r.stderr }
  }
  const vivo = (pid: string): boolean => existsSync(`/proc/${pid}/cmdline`) && readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('login')
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'kywai-aws-prueba-'))
    mkdirSync(join(home, '.local', 'bin'), { recursive: true })
    writeFileSync(join(home, '.local', 'bin', 'aws'), AWS, { mode: 0o755 })
  })
  afterEach(() => {
    run('codigo', 'fin')
    rmSync(home, { recursive: true, force: true })
  })

  it('da el enlace y, en otra orden, entra con el código', () => {
    const e = run('entrar', 'eu-west-1')
    expect(e.code, e.out).toBe(0)
    expect(e.out).toContain('https://ejemplo.signin.aws.amazon.com/x')
    const c = run('codigo', 'BUENO')
    expect(c.code, c.out).toBe(0)
    expect(c.out).toContain('NUEVA')
    expect(existsSync(join(home, '.cache', 'aws-login'))).toBe(false)
  }, 30_000)

  it('sin el código en la orden, lo lee de su entorno (el cuadro seguro)', () => {
    expect(run('codigo').out).toContain('Falta el código')
    run('entrar')
    process.env.AWS_LOGIN_CODE = 'BUENO\n'
    try {
      const c = run('codigo')
      expect(c.code, c.out).toBe(0)
      expect(c.out).not.toContain('BUENO')
    } finally {
      delete process.env.AWS_LOGIN_CODE
    }
  }, 30_000)

  it('al cambiar de cuenta se queda la nueva', () => {
    writeFileSync(join(home, 'cuenta'), 'VIEJA')
    run('entrar')
    const c = run('codigo', 'BUENO')
    expect(c.code, c.out).toBe(0)
    expect(c.out).toContain('NUEVA')
  }, 30_000)

  it('con un código malo falla aunque la sesión anterior siga valiendo', () => {
    writeFileSync(join(home, 'cuenta'), 'VIEJA')
    run('entrar')
    const c = run('codigo', 'MALO')
    expect(c.code).toBe(1)
    expect(c.out).not.toContain('Sesión de AWS iniciada')
    expect(run('codigo', 'BUENO').out).toContain('ya no está abierto')
  }, 30_000)

  it('un segundo enlace cierra el primero', () => {
    run('entrar')
    run('entrar')
    const [uno, dos] = readFileSync(join(home, 'pids'), 'utf8').trim().split('\n')
    expect(vivo(uno)).toBe(false)
    expect(vivo(dos)).toBe(true)
  }, 30_000)

  it('no acepta una región ni un código con otra forma', () => {
    expect(run('entrar', '--profile').code).toBe(1)
    expect(run('codigo', 'a b; ls').code).toBe(1)
  }, 30_000)
})
