/**
 * Avisar de los issues nuevos de GitHub (27 dic 2026). Cada hora pregunta con `gh` por los abiertos del repositorio
 * de cada proyecto y cuenta los que no estaban, como mucho una vez al día por repositorio y nunca de noche. No llama a
 * ningún agente. Un issue lo puede escribir cualquiera: solo se enseña su título, y no se trabaja en él hasta que la
 * persona pulsa «Hacerlo».
 */
import { enReposo } from './reposo'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { RepoIssue } from '@shared/types'
import { githubRepo } from './gitPr'
import { issueCardText, realExec, type Exec } from './repoTareas'

export const ISSUES_CADA_MS = 60 * 60_000
export const ISSUES_AVISO_MS = 24 * 60 * 60_000
/** Sin avisos entre estas horas del equipo. */
const NOCHE = { desde: 22, hasta: 8 }

interface Ficha {
  /** El número del último issue visto: GitHub los da en orden. */
  visto: number
  /** Cuándo se avisó por última vez. */
  avisado?: number
}

export interface IssueNuevo extends RepoIssue {
  number: number
  autor: string
}

export interface IssuesDeps {
  file: string
  activo(): boolean
  proyectos(): { id: string; dir: string }[]
  avisar(projectId: string, repo: string, nuevos: IssueNuevo[]): void
  exec?: Exec
}

const deNoche = (now: number): boolean => {
  const h = new Date(now).getHours()
  return h >= NOCHE.desde || h < NOCHE.hasta
}

export class IssuesNuevos {
  private repos: Record<string, Ficha> = {}
  private mirando = false
  private reloj: NodeJS.Timeout | null = null

  constructor(private deps: IssuesDeps) {
    try {
      const v = JSON.parse(readFileSync(deps.file, 'utf8')) as { repos?: Record<string, Partial<Ficha>> }
      for (const [r, f] of Object.entries(v.repos ?? {})) if (Number.isInteger(f?.visto)) this.repos[r] = { visto: f.visto!, ...(Number.isFinite(f.avisado) ? { avisado: f.avisado } : {}) }
    } catch {
      /* aún no se ha usado */
    }
  }

  start(): void {
    const vuelta = (): void => void (enReposo() || this.mirar())
    this.reloj ??= setInterval(vuelta, ISSUES_CADA_MS)
    this.reloj.unref?.()
    vuelta()
  }

  stop(): void {
    if (this.reloj) clearInterval(this.reloj)
    this.reloj = null
  }

  async mirar(now = Date.now()): Promise<void> {
    if (this.mirando || !this.deps.activo() || deNoche(now)) return
    this.mirando = true
    const exec = this.deps.exec ?? realExec
    const hechos = new Set<string>()
    try {
      for (const p of this.deps.proyectos()) {
        // Una carpeta sin GitHub, sin `gh`, sin sesión o sin red: se vuelve a mirar en la próxima vuelta.
        try {
          const repo = githubRepo(await exec('git', ['remote', 'get-url', 'origin'], p.dir))
          const clave = repo?.toLowerCase()
          if (!repo || !clave || hechos.has(clave)) continue
          hechos.add(clave)
          const f = this.repos[clave]
          if (f?.avisado && now - f.avisado < ISSUES_AVISO_MS) continue
          const lista = JSON.parse(await exec('gh', ['issue', 'list', '--repo', repo, '--state', 'open', '--limit', '30', '--json', 'number,title,url,author'], p.dir)) as Record<string, unknown>[]
          const abiertos = lista
            .filter((i) => Number.isInteger(i?.number))
            .map((i): IssueNuevo => {
              const number = i.number as number
              const issue = { source: 'github' as const, key: `#${number}`, title: String(i.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200), url: `https://github.com/${repo}/issues/${number}` }
              return { ...issue, number, autor: String((i.author as { login?: unknown } | undefined)?.login ?? ''), cardText: issueCardText(issue) }
            })
          const visto = Math.max(f?.visto ?? 0, ...abiertos.map((i) => i.number))
          // La primera vez se apunta por dónde va, sin avisar de todos los que ya estaban.
          if (!f) {
            this.repos[clave] = { visto }
            continue
          }
          let nuevos = abiertos.filter((i) => i.number > f.visto)
          if (nuevos.length) {
            const yo = (await exec('gh', ['api', 'user', '--jq', '.login'], p.dir)).trim().toLowerCase()
            nuevos = nuevos.filter((i) => i.autor.toLowerCase() !== yo)
          }
          if (nuevos.length) this.deps.avisar(p.id, repo, nuevos)
          this.repos[clave] = { visto, ...(nuevos.length ? { avisado: now } : {}) }
        } catch {
          continue
        }
      }
      this.guardar()
    } finally {
      this.mirando = false
    }
  }

  private guardar(): void {
    try {
      mkdirSync(dirname(this.deps.file), { recursive: true })
      writeFileSync(`${this.deps.file}.tmp`, JSON.stringify({ repos: this.repos }))
      renameSync(`${this.deps.file}.tmp`, this.deps.file)
    } catch (e) {
      console.warn('[issues nuevos] no se pudo guardar:', (e as Error).message)
    }
  }
}
