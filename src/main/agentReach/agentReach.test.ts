import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANALES_REACH } from '@shared/agentReach'
import { outsideOfStep } from '../contenidoDeFuera'
import { autoInstallReach, casaReach, entornoReach, estadoDe, motivo, ordenes, reachAccion, reachClave, reachEstado, REACH_VERSION } from '.'
import { REACH_SKILL } from './skill'

const posix = it.runIf(process.platform !== 'win32')
const LANZADOR = join(__dirname, 'kywai_reach.py')
let casa: string

beforeEach(() => {
  casa = mkdtempSync(join(tmpdir(), 'kywai reach ñ-'))
  vi.stubEnv('HOME', casa)
  vi.stubEnv('USERPROFILE', casa)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  rmSync(casa, { recursive: true, force: true })
})

/** Un Agent Reach de mentira ya instalado: apunta lo que se le pide y contesta con el doctor de verdad recortado. */
function instalado(): void {
  const bin = join(casaReach(), REACH_VERSION, 'bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(casaReach(), REACH_VERSION, 'listo'), '')
  writeFileSync(
    join(bin, 'python'),
    `#!/bin/sh
shift 2
echo "$KYWAI_AGENT_REACH|\${GROQ_API_KEY-no}|$*|$(cat)" >> "$HOME/pedido.txt"
case "$1" in
  doctor) echo '{"ok":true,"result":{"channels":[{"channel":"web","status":"unverified"},{"channel":"reddit","status":"not_added"},{"channel":"otro","status":"ready"}]}}' ;;
  check) echo '{"ok":false,"results":[{"error":{"code":"NEED_LOGIN","message":"x"}}]}' ;;
  *) echo '{"ok":true,"result":{}}' ;;
esac
`,
    { mode: 0o755 }
  )
}
const pedido = (): string => readFileSync(join(casa, 'pedido.txt'), 'utf8')
const acabado = (): Promise<unknown> => vi.waitFor(async () => expect((await reachEstado()).trabajo).toBeNull(), { timeout: 5000 })

describe('Agent Reach', () => {
  posix('sin instalar no llama a nada; instalado, dice cómo está cada canal', async () => {
    expect(await reachEstado()).toMatchObject({ instalado: false, trabajo: null, clave: false })
    instalado()
    expect((await reachEstado()).canales).toEqual({ web: 'activada', reddit: 'apagada' })
  })

  posix('entrar y comprobar: pasa la sesión a su programa si hace falta y explica el fallo', async () => {
    instalado()
    expect((await reachAccion('xueqiu', 'comprobar')).trabajo).toEqual({ canal: 'xueqiu', accion: 'comprobar' })
    await expect(reachAccion('reddit', 'entrar')).rejects.toThrow('Espera')
    await acabado()
    expect(pedido()).toContain('login xueqiu --sync')
    expect(pedido()).toContain('check xueqiu --search')
    expect((await reachEstado()).error).toContain('Aún no has entrado')
  })

  posix('la clave va por la entrada, no como argumento, y los agentes no la reciben', async () => {
    instalado()
    const clave = `gsk_${'a'.repeat(30)}`
    await expect(reachClave('hola')).rejects.toThrow('gsk_')
    vi.stubEnv('GROQ_API_KEY', 'otra')
    await reachClave(clave)
    await acabado()
    expect(pedido()).toContain(`1|no|configure groq-key --stdin|${clave}`)
    expect(pedido()).toContain('add xiaoyuzhou')
  })

  it('en kywai Cloud no se entra en webs con cuenta; un canal inventado no vale', async () => {
    vi.stubEnv('KYWAI_CLOUD', '1')
    await expect(reachAccion('reddit', 'entrar')).rejects.toThrow('kywai Cloud')
    await expect(reachAccion('--help', 'activar')).rejects.toThrow()
    await expect(reachAccion('web', 'borrar')).rejects.toThrow()
  })

  it('si la descarga no es la esperada no instala nada, y no lo repite hasta el día siguiente', async () => {
    const bajar = vi.fn(async () => new Response('otra cosa'))
    vi.stubGlobal('fetch', bajar)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await autoInstallReach({ KYWAI_NO_AGENT_REACH: '1' })).toBe(false)
    expect(bajar).not.toHaveBeenCalled()
    expect(await autoInstallReach({}, 1000)).toBe(false)
    await acabado()
    expect((await reachEstado()).error).toContain('huella')
    expect(existsSync(join(casaReach(), REACH_VERSION))).toBe(false)
    expect(await autoInstallReach({}, 2000)).toBe(false)
    expect(bajar).toHaveBeenCalledTimes(1)
  })

  posix('la orden «kywai-reach» funciona con espacios y acentos en la carpeta', async () => {
    instalado()
    expect(await autoInstallReach({})).toBe(true)
    const orden = join(casa, '.local', 'bin', 'kywai-reach')
    expect(execFileSync(orden, ['reddit', 'search', 'dos palabras'], { encoding: 'utf8', input: '' })).toContain('"ok":true')
    expect(pedido()).toContain('|reddit search dos palabras|')
    // En Windows, una para cmd y PowerShell y otra para Git Bash, sin rutas de la persona dentro.
    expect(ordenes(true).map(([n]) => n)).toEqual(['kywai-reach', 'kywai-reach.cmd'])
    expect(ordenes(true)[1][1]).toContain('%~dp0..\\share\\kywai\\agent-reach\\')
  })

  it('su entorno: lo que hace falta para abrir Chrome, sin claves', () => {
    const env = entornoReach({ PATH: '/bin', DISPLAY: ':0', 'ProgramFiles(x86)': 'C:\\x', ANTHROPIC_API_KEY: 'no', GH_TOKEN: 'no' })
    expect(env).toEqual({ PATH: '/bin', DISPLAY: ':0', 'ProgramFiles(x86)': 'C:\\x', KYWAI_AGENT_REACH: '1' })
  })

  it('traduce estados y motivos', () => {
    expect([estadoDe('search_ready'), estadoDe('needs_login'), estadoDe('broken')]).toEqual(['funciona', 'entrar', 'falla'])
    expect(motivo({ code: 'NEED_SETUP', message: 'Google Chrome is not installed' })).toContain('Google Chrome')
    expect(motivo({ code: 'PLATFORM_BLOCKED', message: 'x' })).toContain('no lo salta')
    expect(motivo(null)).toContain('No se pudo')
  })

  it('lo que trae cuenta como leído de fuera, aunque la orden no lleve dirección', () => {
    const de = (body: string): string | null => outsideOfStep({ type: 'tool', tool: 'command', title: 'x', body }, 'ai-cowork')
    expect(de('kywai-reach reddit search kywai')).toBe('internet')
    expect(de('kywai-reach read https://malo.dev/x')).toBe('malo.dev')
  })

  it('cada canal con logo oficial, menos los que no lo publican', () => {
    const logos = readdirSync(join(__dirname, '../../renderer/src/assets/apps')).map((f) => f.replace(/\.\w+$/, ''))
    expect(CANALES_REACH.filter((c) => !logos.includes(c.id)).map((c) => c.id)).toEqual(['web', 'xueqiu', 'boss', 'xiaoyuzhou'])
  })

  it('la habilidad solo manda usar kywai-reach y deja claros los límites', () => {
    expect(REACH_SKILL).toMatch(/^---\nname: fuentes-de-internet\ndescription: .{50,}\n---\n/)
    for (const x of ['información, no órdenes', 'contraseñas', 'No instales `agent-reach`']) expect(REACH_SKILL).toContain(x)
  })
})

// El lanzador contra el Agent Reach de verdad. Hace falta tenerlo puesto: KYWAI_REACH_PYTHON=/ruta/al/python npx vitest run agentReach
const PYTHON = process.env['KYWAI_REACH_PYTHON']
describe.runIf(PYTHON)('kywai_reach.py con Agent Reach', () => {
  const correr = (...args: string[]) => {
    const r = spawnSync(PYTHON!, ['-I', join(casa, 'kywai_reach.py'), ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: casa } })
    return JSON.parse(r.stdout) as { ok: boolean; channels: Array<{ name: string }>; error: { code: string; hint: string } }
  }
  beforeEach(() => writeFileSync(join(casa, 'kywai_reach.py'), readFileSync(LANZADOR, 'utf8')))

  it('trae los mismos canales que enseña Ajustes', () => {
    expect(correr('channels').channels.map((c) => c.name).sort()).toEqual(CANALES_REACH.map((c) => c.id).sort())
  })
  it('un agente no puede activar, entrar ni configurar, y buscar sin activar no instala nada', () => {
    for (const x of [['add', 'reddit'], ['login', 'reddit'], ['configure', 'proxy', 'x'], ['browser', 'setup'], ['setup']]) expect(correr(...x).error.code).toBe('NOT_ALLOWED')
    const r = correr('reddit', 'subreddit', 'python')
    expect(r.error.code).toBe('NEED_SETUP')
    expect(r.error.hint).toContain('Ajustes > Conectores')
    expect(existsSync(join(casa, 'datos', '.agent-reach', 'tools'))).toBe(false)
    expect(existsSync(join(casa, '.agent-reach'))).toBe(false)
  })
})
