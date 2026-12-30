// @vitest-environment node
// 29 dic 2026: Aider abrió solo todos los archivos que nombraba el encargo (AGENTS.md cita el manual, los textos y el
// package-lock) y mandó 1.181.423 tokens. El modelo la rechazó, Aider salió con 0 y la tarea contaba como hecha.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { failureDiagnosis } from '@shared/failureDiagnosis'
import type { AgentConfig } from '@shared/types'
import { apartar, archivosQueNoCaben, MAX_ABIERTO } from './aiderArchivos'
import { exitZeroFailure, runGeneric, tooBigResult } from './generic'

const HEAD = 'Aider v0.86.2\nModel: openrouter/x with diff edit format\nGit repo: .git with 2,400 files\nAdded docs/MANUAL.md to the chat.\n\n'
const BIG = `${HEAD}litellm.BadRequestError: OpenrouterException - {"error":{"message":"This endpoint's maximum context length is 1000000 tokens. However, you requested about 1181423 tokens","code":400${',"x":"relleno"'.repeat(120)}}}\n`

describe('Aider y una petición que no cabe', () => {
  it('sale con 0, pero no hizo nada: es un fallo, y no de los pasajeros ni de su cuenta', () => {
    expect(exitZeroFailure(BIG)).toBe('big')
    expect(exitZeroFailure(`${HEAD}litellm.ContextWindowExceededError: too many`)).toBe('big')
    expect(exitZeroFailure(`${HEAD}litellm.BadRequestError: OpenrouterException - bad schema`)).toBe('rejected')
    const r = tooBigResult('Aider', BIG)
    expect(r).toMatchObject({ ok: false, errorKind: 'failed', tooBig: true })
    expect(failureDiagnosis(r.errorKind, r.errorMessage).why).toBe('El encargo era demasiado largo para su modelo.')
  })

  it('hablar de ese error en una respuesta no es tenerlo', () => {
    expect(exitZeroFailure('He añadido un aviso cuando sale litellm.BadRequestError por pasar de 1000000 tokens.')).toBeNull()
  })

  it('aparta lo que no cabe ni solo y lo más pesado de lo que nombra el encargo', () => {
    const files = [
      { rel: 'docs/MANUAL.md', size: MAX_ABIERTO + 1 },
      { rel: 'package-lock.json', size: 300_000 },
      { rel: 'src/a.ts', size: 90_000 },
      { rel: 'src/b.ts', size: 390_000 },
      { rel: 'x/index.ts', size: 200_000 },
      { rel: 'y/index.ts', size: 200_000 }
    ]
    // «index.ts» no es único: Aider no lo abre por el nombre solo. «src/b.ts» cabe y no se nombra: sigue a su alcance.
    expect(apartar(files, 'Cambia `src/a.ts`, sube package-lock.json. y mira index.ts')).toEqual(['docs/MANUAL.md'])
    expect(apartar(files, 'Cambia src/a.ts, package-lock.json y b.ts')).toEqual(['docs/MANUAL.md', 'src/b.ts'])
  })

  it.skipIf(process.platform === 'win32')('se lo pasa a Aider con su --aiderignore, respeta el del proyecto y ve su «BLOQUEADA»', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'aicw-aider-'))
    mkdirSync(join(dir, 'docs'))
    writeFileSync(join(dir, 'docs', 'MANUAL [1].md'), 'x'.repeat(MAX_ABIERTO + 10))
    writeFileSync(join(dir, 'a.ts'), 'a')
    writeFileSync(join(dir, '.aiderignore'), 'secreto/')
    execFileSync('git', ['init', '-q'], { cwd: dir })
    execFileSync('git', ['add', '.'], { cwd: dir })
    expect((await archivosQueNoCaben(dir, 'mira docs'))?.ignorados).toBe('secreto/\n/docs/MANUAL \\[1\\].md\n')
    expect(await archivosQueNoCaben(mkdtempSync(join(tmpdir(), 'aicw-singit-')), 'x')).toBeNull()

    const bin = mkdtempSync(join(tmpdir(), 'aicw-bin-'))
    const seen = join(bin, 'visto.txt')
    writeFileSync(join(bin, 'aider'), `#!/bin/sh\nwhile [ $# -gt 0 ]; do case "$1" in --aiderignore) cat "$2" > '${seen}';; esac; shift; done\nprintf 'Aider v0.86.2\\n\\nBLOQUEADA: hay que cambiar el manual\\n'\n`)
    chmodSync(join(bin, 'aider'), 0o755)
    const path = process.env.PATH
    process.env.PATH = `${bin}:${path}`
    try {
      const agent = { id: 'aider', name: 'Aider', provider: 'cli', model: '', cli: { command: 'aider', promptVia: 'file', args: ['--message-file', '{promptFile}'] } } as unknown as AgentConfig
      const r = await runGeneric({ agent, model: '', prompt: 'mira a.ts', cwd: dir, mode: 'work', signal: new AbortController().signal } as never)
      expect(r).toMatchObject({ ok: true, text: 'BLOQUEADA: hay que cambiar el manual' })
      expect(readFileSync(seen, 'utf8')).toContain('MANUAL')
      expect(readdirSync(join(dir, '.ai-cowork', 'encargos'))).toEqual([])
    } finally {
      process.env.PATH = path
    }
  })
})
