import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentEnv, claudeDenyRules, claudeRulePath, dataFencePromptNote, protectedDataPaths, setKywaiDataDirs } from './frontera'
import { claudeArgs } from './claude'
import { buildCommandLine } from './spawn'
import { isolateCommands, setIsolateCommands } from './aislar'
import { claudeFenceSettingsFile, claudeSqueezeSettingsFile, installSqueeze } from '../outputSqueeze'

interface Ajustes {
  permissions?: { deny?: string[] }
  sandbox?: { enabled?: boolean; filesystem?: { denyRead?: string[] } }
}
const leer = (file: string): Ajustes => JSON.parse(readFileSync(file, 'utf8')) as Ajustes

describe('frontera de secretos: la carpeta de datos de kywai', () => {
  const data = resolve('/datos/AI Cowork')
  const config = join(data, 'workspace')
  beforeEach(() => setKywaiDataDirs(data, config))
  afterEach(() => {
    setKywaiDataDirs('', '')
    setIsolateCommands(true)
  })

  it('protege las claves, la sesión de WhatsApp y config.json, no la carpeta de proyectos', () => {
    const paths = protectedDataPaths()
    for (const name of ['clave-local.key', 'agent-keys.json', 'secretos-proyectos.json', 'whatsapp-sesion', 'acceso-servidor.txt', 'navegador', 'cuentas'])
      expect(paths).toContain(join(data, name))
    expect(paths).toContain(join(config, 'config.json'))
    expect(paths).not.toContain(config)
    expect(paths.some((p) => p.startsWith(join(config, 'mcp')) || p.startsWith(join(config, 'ahorro')))).toBe(false)
  })

  it('escribe las rutas como las reglas de Claude Code (también las de Windows)', () => {
    expect(claudeRulePath('C:\\Users\\Ana\\AppData\\Roaming\\AI Cowork\\agent-keys.json')).toBe('//c/Users/Ana/AppData/Roaming/AI Cowork/agent-keys.json')
    expect(claudeRulePath('/home/kywai/.config/AI Cowork/secretos-proyectos.json')).toBe('//home/kywai/.config/AI Cowork/secretos-proyectos.json')
    const rules = claudeDenyRules(['/d/secretos-proyectos.json'])
    expect(rules).toEqual(['Read(//d/secretos-proyectos.json)', 'Read(//d/secretos-proyectos.json/**)', 'Edit(//d/secretos-proyectos.json)', 'Edit(//d/secretos-proyectos.json/**)'])
  })

  it('con la configuración de fábrica, Claude tiene denegado leer la carpeta de datos al trabajar y al revisar', () => {
    expect(isolateCommands()).toBe(true)
    const dir = mkdtempSync(join(tmpdir(), 'frontera-'))
    installSqueeze(dir, { execPath: process.execPath, node: process.execPath })
    const secretos = `Read(${claudeRulePath(join(data, 'secretos-proyectos.json'))})`
    const llave = `Read(${claudeRulePath(join(data, 'clave-local.key'))})`
    // Trabajar (con los ganchos y la caja de arena encendida de fábrica).
    const work = leer(claudeSqueezeSettingsFile())
    expect(work.permissions?.deny).toContain(secretos)
    expect(work.permissions?.deny).toContain(llave)
    expect(work.sandbox?.enabled).toBe(true)
    expect(work.sandbox?.filesystem?.denyRead).toContain(join(data, 'secretos-proyectos.json'))
    // Sin caja de arena (apagada a sabiendas, Windows, kywai Cloud): las reglas siguen.
    expect(leer(claudeSqueezeSettingsFile(null, false)).permissions?.deny).toContain(secretos)
    expect(leer(claudeSqueezeSettingsFile(null, false)).sandbox).toBeUndefined()
    // Planificar y revisar: solo la frontera, y Claude la recibe por --settings.
    const fence = claudeFenceSettingsFile(false)
    expect(leer(fence).permissions?.deny).toContain(secretos)
    const args = claudeArgs('', 'plan', 'full', undefined, undefined, undefined, fence)
    expect(args[args.indexOf('--settings') + 1]).toBe(fence.replace(/\\/g, '/'))
    expect(() => buildCommandLine('claude', args)).not.toThrow()
  })

  it('ningún agente hereda las variables con claves de kywai', () => {
    const env = agentEnv({ PATH: '/bin', KYWAI_CLOUD: '1', KYWAI_VOZ_SECRETO: 'x', KYWAI_CARA: 'a@b.c', KYWAI_PEXELS_KEY: 'k', KYWAI_TURN_TOKEN: 't', KYWAI_YOUTUBE_CLIENT_SECRET: 's', KYWAI_CHROMIUM: '/c' })
    expect(env).toEqual({ PATH: '/bin', KYWAI_CLOUD: '1', KYWAI_CHROMIUM: '/c' })
  })

  it('ningún agente hereda credenciales del entorno ajenas a la tarea', () => {
    const env = agentEnv({
      PATH: '/usr/bin',
      HOME: '/home/u',
      LANG: 'es_ES.UTF-8',
      XDG_CONFIG_HOME: '/home/u/.config',
      KYWAI_CLOUD: '1',
      OPENAI_API_KEY: 'sk-falsa-openai',
      ANTHROPIC_API_KEY: 'sk-ant-falsa',
      AWS_ACCESS_KEY_ID: 'AKIAFALSA123456',
      AWS_SECRET_ACCESS_KEY: 'aws-secreto-falso',
      AWS_SESSION_TOKEN: 'aws-session-falsa',
      GITHUB_TOKEN: 'ghp_falso123456',
      STRIPE_SECRET_KEY: 'sk_test_falsa',
      HOMEBREW_GITHUB_API_TOKEN: 'ghp_brew_falso',
      NPM_CONFIG__AUTHTOKEN: 'npm_falso',
      DATABASE_URL: 'postgres://u:p@host/db'
    })
    expect(env).toEqual({
      PATH: '/usr/bin',
      HOME: '/home/u',
      LANG: 'es_ES.UTF-8',
      XDG_CONFIG_HOME: '/home/u/.config',
      KYWAI_CLOUD: '1'
    })
  })

  it('deja pasar las variables de agent-browser y de configuración de Claude sin claves', () => {
    const env = agentEnv({
      PATH: '/usr/bin',
      KYWAI_CLOUD: '1',
      AGENT_BROWSER_EXECUTABLE_PATH: '/usr/local/bin/kywai-chromium',
      AGENT_BROWSER_NO_VERSION_CHECK: '1',
      AGENT_BROWSER_API_KEY: 'clave-navegador-falsa',
      AGENT_BROWSER_AUTH_TOKEN: 'token-navegador-falso',
      ANTHROPIC_BASE_URL: 'http://localhost:20128/v1',
      ANTHROPIC_MODEL: 'claude-sonnet-4-6',
      ANTHROPIC_API_KEY: 'sk-ant-falsa',
      ANTHROPIC_AUTH_TOKEN: 'token-ant-falso',
      CLAUDE_CODE_USE_BEDROCK: '1',
      CLAUDE_CODE_USE_VERTEX: '0',
      CLAUDE_CODE_USE_TOKEN: 'token-falso',
      CLAUDE_CODE_OAUTH_TOKEN: 'sk-ant-oat-falso',
      AWS_PROFILE: 'bedrock-dev',
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'AKIAFALSA123456',
      AWS_SECRET_ACCESS_KEY: 'aws-secreto-falso',
      AWS_SESSION_TOKEN: 'aws-session-falsa',
      GEMINI_API_KEY: 'AIzaFalsaNoHeredar'
    })
    expect(env).toEqual({
      PATH: '/usr/bin',
      KYWAI_CLOUD: '1',
      AGENT_BROWSER_EXECUTABLE_PATH: '/usr/local/bin/kywai-chromium',
      AGENT_BROWSER_NO_VERSION_CHECK: '1',
      ANTHROPIC_BASE_URL: 'http://localhost:20128/v1',
      ANTHROPIC_MODEL: 'claude-sonnet-4-6',
      CLAUDE_CODE_USE_BEDROCK: '1',
      CLAUDE_CODE_USE_VERTEX: '0',
      AWS_PROFILE: 'bedrock-dev',
      AWS_REGION: 'us-east-1'
    })
  })

  it('conserva las variables necesarias para ejecutar pruebas en Windows, macOS y Linux sin pasar claves', () => {
    const env = agentEnv({
      Path: 'C:\\Program Files\\nodejs;C:\\Windows\\System32',
      PATHEXT: '.COM;.EXE;.BAT;.CMD',
      ComSpec: 'C:\\Windows\\System32\\cmd.exe',
      SystemRoot: 'C:\\Windows',
      USERPROFILE: 'C:\\Users\\dev',
      APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
      TEMP: 'C:\\Users\\dev\\AppData\\Local\\Temp',
      TMP: 'C:\\Users\\dev\\AppData\\Local\\Temp',
      HOME: '/Users/dev',
      TMPDIR: '/var/folders/tmp',
      XDG_CACHE_HOME: '/home/dev/.cache',
      HOMEBREW_PREFIX: '/opt/homebrew',
      STRIPE_SECRET_KEY: 'sk_test_falsa',
      GITHUB_TOKEN: 'ghp_falsa'
    })
    expect(env).toEqual({
      Path: 'C:\\Program Files\\nodejs;C:\\Windows\\System32',
      PATHEXT: '.COM;.EXE;.BAT;.CMD',
      ComSpec: 'C:\\Windows\\System32\\cmd.exe',
      SystemRoot: 'C:\\Windows',
      USERPROFILE: 'C:\\Users\\dev',
      APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
      TEMP: 'C:\\Users\\dev\\AppData\\Local\\Temp',
      TMP: 'C:\\Users\\dev\\AppData\\Local\\Temp',
      HOME: '/Users/dev',
      TMPDIR: '/var/folders/tmp',
      XDG_CACHE_HOME: '/home/dev/.cache',
      HOMEBREW_PREFIX: '/opt/homebrew'
    })
  })

  it('cada encargo dice que la carpeta de datos no se toca', () => {
    expect(dataFencePromptNote()).toContain(data)
    expect(dataFencePromptNote('')).toBe('')
  })
})
