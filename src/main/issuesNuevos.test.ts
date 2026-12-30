// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { IssuesNuevos, type IssueNuevo } from './issuesNuevos'

const H = 3_600_000
const DIA = new Date(2026, 11, 27, 12).getTime()

describe('avisar de los issues nuevos', () => {
  let issues: { number: number; title: string; author: { login: string } }[]
  let avisos: number[][]
  let activo: boolean
  let file: string
  let pedidos: string[]
  const crear = (): IssuesNuevos =>
    new IssuesNuevos({
      file,
      activo: () => activo,
      proyectos: () => [{ id: 'p', dir: '/x' }, { id: 'q', dir: '/y' }],
      avisar: (_p, _r, n: IssueNuevo[]) => void avisos.push(n.map((i) => i.number)),
      exec: async (cmd, args) => {
        pedidos.push(`${cmd} ${args.join(' ')}`)
        if (cmd === 'git') return 'https://github.com/yo/repo.git'
        return args[0] === 'api' ? 'Yo\n' : JSON.stringify(issues)
      }
    })
  const issue = (number: number, login = 'otra'): (typeof issues)[number] => ({ number, title: `T${number}`, author: { login } })

  beforeEach(() => {
    file = join(mkdtempSync(join(tmpdir(), 'kywai-issues-')), 'i.json')
    issues = [issue(1), issue(2)]
    avisos = []
    pedidos = []
    activo = true
  })

  it('la primera vez no avisa; después, solo de los nuevos, una vez y también tras reiniciar', async () => {
    await crear().mirar(DIA)
    expect(avisos).toEqual([])
    issues.push(issue(3))
    await crear().mirar(DIA + H)
    await crear().mirar(DIA + 2 * H)
    expect(avisos).toEqual([[3]])
  })

  it('como mucho un aviso al día: los que llegan entre medias salen juntos', async () => {
    const v = crear()
    await v.mirar(DIA)
    issues.push(issue(3))
    await v.mirar(DIA + H)
    issues.push(issue(4))
    await v.mirar(DIA + 2 * H)
    issues.push(issue(5))
    await v.mirar(DIA + 25 * H)
    expect(avisos).toEqual([[3], [4, 5]])
  })

  it('no avisa de los tuyos, ni de noche, ni apagado, y dos proyectos del mismo repositorio cuentan una vez', async () => {
    const v = crear()
    await v.mirar(DIA)
    expect(pedidos.filter((p) => p.includes('issue list'))).toHaveLength(1)
    issues.push(issue(3, 'yo'))
    await v.mirar(DIA + H)
    issues.push(issue(4))
    await v.mirar(DIA + 11 * H)
    activo = false
    await v.mirar(DIA + 24 * H)
    expect(avisos).toEqual([])
  })
})
