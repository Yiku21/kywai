import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import { GEMINI_KEY_MODEL, GEMINI_LOGIN_STALL_NOTICE, createGeminiParser, geminiAuthType, geminiRunModel, geminiStallNotice, geminiUsesKey, geminiWarmLaunch, isGeminiKey, useGeminiKeyAuth } from './gemini'
import { setAccountsRoot } from './accounts'
import { secretScope } from './secretScope'
import { STALL_NOTICE } from './spawn'

describe('isGeminiKey', () => {
  it('admite las claves de siempre («AIza…») y las nuevas de AI Studio («AQ.…», con punto)', () => {
    expect(isGeminiKey('\u0041IzaSyA1234567890abcdefghijklmnopqrstu')).toBe(true)
    expect(isGeminiKey('AQ.Ab8RN6Kq1xYz-abc_DEF.ghiJKLmnoPQRstuVWX')).toBe(true)
  })

  it('rechaza lo que no es una clave', () => {
    expect(isGeminiKey('')).toBe(false)
    expect(isGeminiKey('corta')).toBe(false)
    expect(isGeminiKey('AQ.Ab8RN6Kq1xYz abc DEF ghiJKL')).toBe(false)
    expect(isGeminiKey('AQ.Ab8RN6Kq1xYz\nGEMINI_API_KEY=otra')).toBe(false)
  })
})

describe('geminiStallNotice', () => {
  it('con la sesión de Google, el aviso de silencio pide una clave de API', () => {
    expect(geminiStallNotice(STALL_NOTICE, 'oauth-personal')).toBe(GEMINI_LOGIN_STALL_NOTICE)
  })

  it('con clave de API (o sin saberlo) queda el aviso de siempre, y otros avisos no se tocan', () => {
    expect(geminiStallNotice(STALL_NOTICE, 'gemini-api-key')).toBe(STALL_NOTICE)
    expect(geminiStallNotice(STALL_NOTICE, undefined)).toBe(STALL_NOTICE)
    expect(geminiStallNotice('Esperando permiso de la carpeta', 'oauth-personal')).toBe('Esperando permiso de la carpeta')
  })
})

describe('geminiAuthType', () => {
  it('lee el método de ~/.gemini/settings.json (formato nuevo y antiguo)', () => {
    const home = mkdtempSync(join(tmpdir(), 'gem-'))
    try {
      expect(geminiAuthType(home)).toBeUndefined()
      mkdirSync(join(home, '.gemini'))
      writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ security: { auth: { selectedType: 'oauth-personal' } } }))
      expect(geminiAuthType(home)).toBe('oauth-personal')
      writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ selectedAuthType: 'gemini-api-key' }))
      expect(geminiAuthType(home)).toBe('gemini-api-key')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})

describe('useGeminiKeyAuth', () => {
  // Gemini salía «Con fallos» con una clave buena: un inicio de sesión con Google a medias dejó «oauth-personal».
  it('pasa los ajustes a la clave de API sin perder el resto y no reescribe si ya está', () => {
    const home = mkdtempSync(join(tmpdir(), 'gem-'))
    try {
      mkdirSync(join(home, '.gemini'))
      writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ ui: { theme: 'x' }, security: { auth: { selectedType: 'oauth-personal' } } }))
      expect(useGeminiKeyAuth(home)).toBe(true)
      const saved = JSON.parse(readFileSync(join(home, '.gemini', 'settings.json'), 'utf8'))
      expect(saved).toEqual({ ui: { theme: 'x' }, security: { auth: { selectedType: 'gemini-api-key' } } })
      expect(useGeminiKeyAuth(home)).toBe(false)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('sin ajustes todavía, los crea', () => {
    const home = mkdtempSync(join(tmpdir(), 'gem-'))
    try {
      expect(useGeminiKeyAuth(home)).toBe(true)
      expect(geminiAuthType(home)).toBe('gemini-api-key')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})

describe('mensajes de Gemini sin acceso', () => {
  afterEach(() => vi.unstubAllEnvs())
  const fail = (stderr: string) => createGeminiParser({}).finish({ code: 1, stderrTail: stderr, cancelled: false })

  it('clave rechazada por Google: lo dice claro y dónde poner otra', () => {
    vi.stubEnv('KYWAI_CLOUD', '1')
    const res = fail('ApiError: {"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}')
    expect(res.errorKind).toBe('auth')
    expect(res.errorMessage).toContain('Google no acepta tu clave')
    expect(res.errorMessage).toContain('Poner la clave')
  })

  it('en la nube no manda a Ajustes del ordenador', () => {
    vi.stubEnv('KYWAI_CLOUD', '1')
    const res = fail('Please set an Auth method in your settings.json or specify GEMINI_API_KEY')
    expect(res.errorKind).toBe('auth')
    expect(res.errorMessage).toContain('Poner la clave')
    expect(res.errorMessage).not.toContain('⚙')
  })

  it('en el ordenador sigue indicando Ajustes', () => {
    vi.stubEnv('KYWAI_CLOUD', '')
    expect(fail('API key expired. Please renew the API key.').errorMessage).toContain('⚙ → Ajustes')
  })
})

describe('Gemini con clave de AI Studio y su cuota (25 nov 2026)', () => {
  it('con clave y sin modelo fijado va con Flash, no con «Auto» (que acaba en Pro, sin cuota en la clave gratis)', () => {
    expect(geminiRunModel('', true)).toBe(GEMINI_KEY_MODEL)
    expect(geminiRunModel('auto', true)).toBe(GEMINI_KEY_MODEL)
    expect(geminiRunModel('gemini-3.1-pro', true)).toBe('gemini-3.1-pro')
    // Con la sesión de una cuenta de empresa, «Auto» sigue siendo lo que elija Gemini CLI.
    expect(geminiRunModel('', false)).toBe('')
  })

  it('sabe si entra con clave: por la variable o por sus ajustes', () => {
    expect(geminiUsesKey({ GEMINI_API_KEY: 'AQ.clave-de-prueba' }, undefined)).toBe(true)
    expect(geminiUsesKey({}, 'gemini-api-key')).toBe(true)
    expect(geminiUsesKey({}, 'oauth-personal')).toBe(false)
  })

  it('«limit: 0» es un modelo sin cuota en esa clave (se repite con otro), no un límite que se agotó', () => {
    const p = createGeminiParser({})
    p.line({ type: 'init', model: 'gemini-3.1-pro' })
    p.line({ type: 'error', message: 'You exceeded your current quota. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0, model: gemini-3.1-pro. Please retry in 15h56m.' })
    const res = p.finish({ code: 1, stderrTail: '', cancelled: false })
    expect(res.errorKind).toBe('quota')
    expect(res.modelUnavailable).toBe(true)
    expect(res.errorMessage).toContain('gemini-3.1-pro')
  })

  it('la cuota diaria agotada sigue siendo «alcanzó su límite de uso»', () => {
    const p = createGeminiParser({})
    p.line({ type: 'error', message: 'TerminalQuotaError: You have exhausted your daily quota on this model.' })
    const res = p.finish({ code: 1, stderrTail: '', cancelled: false })
    expect(res.errorKind).toBe('quota')
    expect(res.modelUnavailable).toBeUndefined()
    expect(res.errorMessage).toBe('Gemini alcanzó su límite de uso')
  })
})

describe('Gemini de «otra cuenta»: clave o sesión según su propia carpeta', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    setAccountsRoot(null)
  })

  const geminiAgent = (accountId?: string): AgentConfig => ({
    id: accountId ? `gemini-${accountId}` : 'gemini',
    name: 'Gemini',
    provider: 'gemini',
    model: '',
    modelLabel: 'Auto',
    color: '#fff',
    stationId: 'st-gemini',
    role: '',
    strengths: [],
    enabled: true,
    ...(accountId ? { accountId } : {})
  })

  it('mira los ajustes de la carpeta de la cuenta, no los de la principal', () => {
    const home = mkdtempSync(join(tmpdir(), 'gem-cuenta-'))
    try {
      mkdirSync(join(home, '.gemini'))
      writeFileSync(join(home, '.gemini', 'settings.json'), JSON.stringify({ security: { auth: { selectedType: 'oauth-personal' } } }))
      expect(geminiUsesKey({}, geminiAuthType(home))).toBe(false)
      expect(geminiRunModel('', geminiUsesKey({}, geminiAuthType(home)))).toBe('')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('pasa GEMINI_API_KEY de process.env al Gemini principal, respeta los secretos del encargo y no la filtra a otra cuenta', () => {
    const home = mkdtempSync(join(tmpdir(), 'gem-env-'))
    const accounts = mkdtempSync(join(tmpdir(), 'gem-acc-'))
    try {
      vi.stubEnv('GEMINI_CLI_HOME', home)
      vi.stubEnv('GEMINI_API_KEY', 'AIzaClaveEntornoPrincipal123456')
      setAccountsRoot(accounts)

      // Gemini principal sin .env: hereda su propia GEMINI_API_KEY desde process.env.
      const mainLaunch = geminiWarmLaunch(geminiAgent(), [])
      expect(mainLaunch?.env.GEMINI_API_KEY).toBe('AIzaClaveEntornoPrincipal123456')

      // Si el encargo trae GEMINI_API_KEY propia en secretScope (p. ej. nube), manda sobre process.env.
      const scopedLaunch = secretScope.run({ GEMINI_API_KEY: 'AQ.clave-de-encargo-123456' }, () => geminiWarmLaunch(geminiAgent(), []))
      expect(scopedLaunch?.env.GEMINI_API_KEY).toBe('AQ.clave-de-encargo-123456')

      // Otra cuenta sin .env propio (con sesión oauth-personal): nunca recibe la clave del entorno principal.
      const otraDir = join(accounts, 'cuenta-dos')
      mkdirSync(join(otraDir, '.gemini'), { recursive: true })
      writeFileSync(join(otraDir, '.gemini', 'settings.json'), JSON.stringify({ security: { auth: { selectedType: 'oauth-personal' } } }))
      const otraOauth = geminiWarmLaunch(geminiAgent('cuenta-dos'), [])
      expect(otraOauth).not.toBeNull()
      expect(otraOauth?.env.GEMINI_API_KEY).toBeUndefined()

      // Otra cuenta con su propio .env: usa su clave, no la del entorno principal.
      writeFileSync(join(otraDir, '.gemini', '.env'), 'GEMINI_API_KEY=AIzaClaveDeCuentaDos123456\n')
      const otraKey = geminiWarmLaunch(geminiAgent('cuenta-dos'), [])
      expect(otraKey?.env.GEMINI_API_KEY).toBe('AIzaClaveDeCuentaDos123456')
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(accounts, { recursive: true, force: true })
    }
  })
})
