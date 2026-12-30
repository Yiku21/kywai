import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runProjectCheck } from './projectChecks'

const FAKE_SECRETS: Record<string, string> = {
  OPENAI_API_KEY: 'sk-falsa-project-check-openai',
  ANTHROPIC_API_KEY: 'sk-ant-falsa-project-check',
  AWS_ACCESS_KEY_ID: 'AKIAFALSAPROJECTCHECK',
  AWS_SECRET_ACCESS_KEY: 'aws-secreto-falso-project-check',
  GITHUB_TOKEN: 'ghp_falso_project_check_123456',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/falsa',
  KYWAI_VOZ_SECRETO: 'secreto-voz-kywai-falso',
  NPM_CONFIG__AUTHTOKEN: 'npm-token-falso-project-check'
}

describe('runProjectCheck: entorno sin claves del equipo', () => {
  const dirs: string[] = []
  const saved = new Map<string, string | undefined>()

  const withFakeSecrets = (): void => {
    for (const [k, v] of Object.entries(FAKE_SECRETS)) {
      if (!saved.has(k)) saved.set(k, process.env[k])
      process.env[k] = v
    }
  }

  const makeTempDir = (): string => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-project-checks-'))
    dirs.push(dir)
    return dir
  }

  afterEach(() => {
    for (const [k, v] of saved.entries()) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    saved.clear()
    while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
  })

  it('oculta las claves del entorno al comando real y conserva lo necesario para ejecutar node y npm', async () => {
    withFakeSecrets()
    const dir = makeTempDir()
    if (!saved.has('TMPDIR')) saved.set('TMPDIR', process.env.TMPDIR)
    process.env.TMPDIR = dir
    const probeScript = join(dir, 'probe.mjs')
    writeFileSync(
      probeScript,
      [
        `const keys = ${JSON.stringify(Object.keys(FAKE_SECRETS))};`,
        `const leaked = keys.filter((k) => Object.prototype.hasOwnProperty.call(process.env, k));`,
        `const pathVal = process.env.PATH ?? process.env.Path ?? '';`,
        `const homeVal = process.env.HOME ?? process.env.USERPROFILE ?? '';`,
        `console.log(JSON.stringify({`,
        `  leaked,`,
        `  nodeVersion: process.version,`,
        `  hasPath: pathVal.length > 0,`,
        `  hasHome: homeVal.length > 0,`,
        `  tmpdir: process.env.TMPDIR,`,
        `  ci: process.env.CI,`,
        `  noColor: process.env.NO_COLOR,`,
        `  forceColor: process.env.FORCE_COLOR`,
        `}));`
      ].join('\n'),
      'utf8'
    )

    const nodeRes = await runProjectCheck(dir, 'node probe.mjs', new AbortController().signal)
    expect(nodeRes.status).toBe('passed')
    const data = JSON.parse(nodeRes.output) as {
      leaked: string[]
      nodeVersion: string
      hasPath: boolean
      hasHome: boolean
      tmpdir?: string
      ci?: string
      noColor?: string
      forceColor?: string
    }
    expect(data.leaked).toEqual([])
    expect(data.nodeVersion).toMatch(/^v\d+\./)
    expect(data.hasPath).toBe(true)
    expect(data.hasHome).toBe(true)
    expect(data.tmpdir).toBe(dir)
    expect(data.ci).toBe('1')
    expect(data.noColor).toBe('1')
    expect(data.forceColor).toBe('0')

    const npmRes = await runProjectCheck(dir, 'npm --version', new AbortController().signal)
    expect(npmRes.status).toBe('passed')
    expect(npmRes.output).toMatch(/\d+\.\d+\.\d+/)
  })
})
