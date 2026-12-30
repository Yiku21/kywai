// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sistema', () => ({ app: { getPath: () => tmpdir() },  }))

import type { CoworkEvent } from '@shared/types'
import { apuntarPr, enlacesDePr, hacerArreglo, mirarPrs, prsVigilados, startVigiaPr, stopVigiaPr, type PrEnRojo } from './vigiaPr'

const T0 = Date.parse('2026-12-24T10:00:00Z')

describe('vigilar los PR que abre kywai', () => {
  let pr: Record<string, unknown>
  let encargos: string[]
  let rendidos: number[]
  let solo: boolean
  let preguntas: PrEnRojo[]
  let retirados: number[]
  let registro: string
  let notas: unknown[]
  let dir: string
  const arrancar = (): void =>
    startVigiaPr(
      dir,
      {
        solo: () => solo,
        preguntar: (_p, x) => void preguntas.push(x),
        yaNo: (_p, n) => void retirados.push(n),
        carpeta: () => '/x',
        empezo: () => T0,
        encargar: (_p, t) => void encargos.push(t),
        rendirse: (_p, x) => void rendidos.push(x.number)
      },
      async (cmd, args) => {
        if (cmd === 'git') return 'https://github.com/yo/repo.git'
        if (args[0] === 'run') return registro
        if (args[0] === 'api') return args[1]?.includes('annotations') ? JSON.stringify(notas) : 'yo\n'
        return JSON.stringify(pr)
      }
    )
  const dice = (text: string, author: unknown = { type: 'agent', agentId: 'claude' }): void =>
    apuntarPr({ kind: 'message.upsert', message: { id: 'm', projectId: 'p', runId: 'r', author, text, createdAt: T0 } } as CoworkEvent, T0)

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kywai-vigia-'))
    encargos = []
    rendidos = []
    solo = true
    preguntas = []
    retirados = []
    registro = 'Pruebas\tTipos\t2026-12-24T10:06:00.0Z src/a.ts(4,2): error TS2304: Cannot find name X.'
    notas = []
    pr = {
      title: 'Arreglo',
      url: 'https://github.com/yo/repo/pull/7',
      state: 'OPEN',
      author: { login: 'Yo' },
      createdAt: '2026-12-24T10:05:00Z',
      headRefName: 'kywai/arreglo',
      headRefOid: 'a1',
      isCrossRepository: false,
      statusCheckRollup: [{ name: 'pruebas', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://github.com/yo/repo/actions/runs/1/job/9' }]
    }
    arrancar()
  })
  afterEach(() => stopVigiaPr())

  it('saca los enlaces sin repetir', () => {
    expect(enlacesDePr('PR https://github.com/a/b/pull/3 y https://github.com/A/b/pull/3 y https://github.com/a/b/issues/4')).toHaveLength(1)
  })

  it('encarga el arreglo una vez por commit, también tras reiniciar', async () => {
    dice('Listo: https://github.com/yo/repo/pull/7')
    await mirarPrs(T0)
    await mirarPrs(T0)
    arrancar()
    await mirarPrs(T0)
    expect(encargos).toHaveLength(1)
    expect(encargos[0]).toContain('pruebas')
    expect(encargos[0]).toContain('kywai/arreglo')
  })

  it('tras tres intentos avisa y lo deja', async () => {
    dice('https://github.com/yo/repo/pull/7')
    for (const sha of ['a1', 'a2', 'a3', 'a4']) {
      pr.headRefOid = sha
      await mirarPrs(T0)
    }
    expect(encargos).toHaveLength(3)
    expect(rendidos).toEqual([7])
    expect(prsVigilados()).toEqual([])
  })

  it('espera a que acaben las comprobaciones y no cuenta las canceladas', async () => {
    dice('https://github.com/yo/repo/pull/7')
    pr.statusCheckRollup = [{ name: 'a', status: 'COMPLETED', conclusion: 'FAILURE' }, { name: 'b', status: 'IN_PROGRESS' }]
    await mirarPrs(T0)
    pr.statusCheckRollup = [{ name: 'a', status: 'COMPLETED', conclusion: 'CANCELLED' }]
    await mirarPrs(T0)
    expect(encargos).toEqual([])
    expect(prsVigilados()).toHaveLength(1)
  })

  it('no toca los PR de otros, de una copia ajena, de antes de la petición, cerrados o de otro repositorio', async () => {
    for (const cambio of [{ author: { login: 'otra' } }, { isCrossRepository: true }, { createdAt: '2026-12-20T10:00:00Z' }, { state: 'MERGED' }]) {
      const antes = pr
      pr = { ...pr, ...cambio }
      dice('https://github.com/yo/repo/pull/7')
      await mirarPrs(T0)
      expect(prsVigilados(), JSON.stringify(cambio)).toEqual([])
      pr = antes
    }
    dice('https://github.com/otra/cosa/pull/7')
    await mirarPrs(T0)
    expect(prsVigilados()).toEqual([])
    dice('mira https://github.com/yo/repo/pull/7', { type: 'user' })
    expect(prsVigilados()).toEqual([])
    expect(encargos).toEqual([])
  })

  it('de fábrica dice qué falla y dónde, una vez por commit, y no encarga nada hasta «Hacerlo»', async () => {
    solo = false
    dice('https://github.com/yo/repo/pull/7')
    await mirarPrs(T0)
    await mirarPrs(T0)
    arrancar()
    await mirarPrs(T0)
    expect(encargos).toEqual([])
    expect(preguntas).toHaveLength(1)
    expect(preguntas[0]!.diagnostico).toEqual({ ajeno: false, comprobaciones: [{ nombre: 'pruebas', fallos: [{ texto: 'error TS2304: Cannot find name X.', donde: 'src/a.ts:4' }] }] })
    expect(hacerArreglo('p', 7)).toBe(true)
    expect(hacerArreglo('p', 7)).toBe(false)
    expect(encargos).toHaveLength(1)
    expect(encargos[0]).toContain('src/a.ts:4')
    await mirarPrs(T0)
    expect(preguntas).toHaveLength(1)
  })

  it('retira la pregunta si el PR ya está en verde, y vuelve a preguntar si falla otro commit', async () => {
    solo = false
    dice('https://github.com/yo/repo/pull/7')
    await mirarPrs(T0)
    pr.headRefOid = 'a2'
    await mirarPrs(T0)
    expect(retirados).toEqual([7])
    expect(preguntas).toHaveLength(2)
    pr.statusCheckRollup = [{ name: 'pruebas', status: 'COMPLETED', conclusion: 'SUCCESS' }]
    await mirarPrs(T0)
    expect(retirados).toEqual([7, 7])
    expect(hacerArreglo('p', 7)).toBe(false)
  })

  it('si GitHub no arrancó la comprobación (pagos), lo cuenta y no gasta un intento ni con el arreglo automático', async () => {
    registro = ''
    notas = [{ annotation_level: 'failure', message: 'The job was not started because recent account payments have failed' }]
    dice('https://github.com/yo/repo/pull/7')
    await mirarPrs(T0)
    await mirarPrs(T0)
    expect(encargos).toEqual([])
    expect(preguntas.map((p) => p.diagnostico.ajeno)).toEqual([true])
    expect(hacerArreglo('p', 7)).toBe(false)
  })
})
