// «Revisar código»: los pull requests de tu cuenta de GitHub dentro de kywai (tipos y cálculos en shared/revisarPr.ts;
// la revisión del agente en revisarPrAgente.ts). Va con el programa `gh` y la sesión que ya tengas en él; si falta, kywai
// lo instala y te enseña el código para entrar. En GitHub solo se escribe cuando pulsas un botón: quitar el borrador,
// aprobar, repetir las comprobaciones o fusionar. Con el «Piloto automático» encendido (pilotoPr.ts), además se ponen al
// día solas las ramas atrasadas.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { tr } from '@shared/i18n'
import type { AgentConfig } from '@shared/types'
import {
  hallazgosTexto,
  ojoCon,
  prId,
  type PrArchivo,
  type PrCheck,
  type PrCi,
  type PrComentario,
  type PrCommit,
  type PrConexion,
  type PrDetalle,
  type PrFila,
  type PrGrupo,
  type PrLista,
  type PrMetodo,
  type PrRef,
  type PrRevision
} from '@shared/revisarPr'
import { githubRepo } from './gitPr'
import { ciFixText, realExec, type Exec } from './repoTareas'
import { cambioParaElAgente, encargoRevision, leerRevision } from './revisarPrAgente'

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object') : [])
const nodes = (v: unknown): Obj[] => arr(obj(v).nodes)
const str = (v: unknown, max = 300): string => (typeof v === 'string' ? v.replace(/\r/g, '').slice(0, max) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const fecha = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) || 0 : 0)

const FILA = `number title url isDraft state mergedAt updatedAt additions deletions headRefName baseRefName
  author { login } repository { nameWithOwner } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`
const BUSCA = (alias: string, q: string, n: number): string => `${alias}: search(type: ISSUE, first: ${n}, query: "${q}") { nodes { ... on PullRequest { ${FILA} } } }`

export const LISTA_QUERY = `query {
  viewer { login }
  ${BUSCA('tuyos', 'is:pr is:open archived:false author:@me sort:updated-desc', 50)}
  ${BUSCA('revisar', 'is:pr is:open archived:false review-requested:@me sort:updated-desc', 30)}
  ${BUSCA('otros', 'is:pr is:open archived:false user:@me -author:@me sort:updated-desc', 30)}
  ${BUSCA('fusionados', 'is:pr is:merged archived:false author:@me sort:updated-desc', 30)}
  ${BUSCA('fusionadosDeOtros', 'is:pr is:merged archived:false user:@me -author:@me sort:updated-desc', 20)}
}`

export const DETALLE_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    viewerPermission squashMergeAllowed mergeCommitAllowed rebaseMergeAllowed
    pullRequest(number: $number) {
      ${FILA}
      body changedFiles headRefOid mergeable mergeStateStatus reviewDecision
      allCommits: commits(last: 50) { totalCount nodes { commit { oid messageHeadline committedDate author { name user { login } } } } }
      checks: commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
        __typename
        ... on CheckRun { name status conclusion startedAt detailsUrl checkSuite { workflowRun { databaseId workflow { name } } } }
        ... on StatusContext { context state targetUrl createdAt }
      } } } } } }
      reviewThreads(first: 50) { nodes { isResolved comments(first: 1) { nodes { author { login } authorAssociation body path line createdAt } } } }
      reviews(last: 20) { nodes { author { login } authorAssociation state body submittedAt } }
    }
  }
}`

const CI: Record<string, PrCi> = { SUCCESS: 'verde', FAILURE: 'rojo', ERROR: 'rojo', PENDING: 'marcha', EXPECTED: 'marcha' }

export function filaDe(raw: Obj, grupos: PrGrupo[]): PrFila | null {
  const repo = str(obj(raw.repository).nameWithOwner)
  const number = num(raw.number)
  if (!repo || !number) return null
  const rollup = obj(obj(obj(nodes(raw.commits)[0]).commit).statusCheckRollup)
  const mergedAt = fecha(raw.mergedAt)
  return {
    repo,
    number,
    title: str(raw.title),
    url: str(raw.url) || `https://github.com/${repo}/pull/${number}`,
    author: str(obj(raw.author).login) || '?',
    branch: str(raw.headRefName),
    base: str(raw.baseRefName),
    draft: raw.isDraft === true,
    state: raw.state === 'MERGED' ? 'fusionado' : raw.state === 'CLOSED' ? 'cerrado' : 'abierto',
    add: num(raw.additions),
    del: num(raw.deletions),
    updatedAt: fecha(raw.updatedAt),
    ...(mergedAt ? { mergedAt } : {}),
    ci: CI[String(rollup.state)] ?? 'ninguna',
    grupos
  }
}

/** Junta las búsquedas: un PR puede salir en varias (es de otro y te piden revisarlo). */
export function listaDe(data: Obj): PrLista {
  const porId = new Map<string, PrFila>()
  const busquedas: Array<[string, PrGrupo]> = [['tuyos', 'tuyos'], ['revisar', 'aprobar'], ['otros', 'aprobar'], ['fusionados', 'fusionados'], ['fusionadosDeOtros', 'fusionados']]
  for (const [busqueda, g] of busquedas) {
    for (const raw of nodes(data[busqueda])) {
      const f = filaDe(raw, [g])
      if (!f) continue
      const ya = porId.get(prId(f))
      if (ya) ya.grupos.includes(g) || ya.grupos.push(g)
      else porId.set(prId(f), f)
    }
  }
  return { login: str(obj(data.viewer).login), prs: [...porId.values()].sort((a, b) => b.updatedAt - a.updatedAt) }
}

const MAL = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR'])

/** Las comprobaciones del último commit. Si una se repitió, vale la más reciente. */
export function checksDe(contexts: Obj[]): PrCheck[] {
  const ultimo = new Map<string, { at: number; check: PrCheck }>()
  for (const c of contexts) {
    const run = obj(obj(c.checkSuite).workflowRun)
    const name = str(c.name ?? c.context, 160) || '?'
    const clave = `${str(obj(run.workflow).name)}/${name}`
    const result = String(c.conclusion ?? c.state ?? '').toUpperCase()
    const status = String(c.status ?? '').toUpperCase()
    const estado: PrCheck['estado'] = MAL.has(result) ? 'mal' : (status && status !== 'COMPLETED') || result === 'PENDING' || result === 'EXPECTED' ? 'marcha' : 'bien'
    const at = fecha(c.startedAt ?? c.createdAt)
    const ya = ultimo.get(clave)
    // Sin hora de inicio es que aún no ha empezado: es la más nueva.
    if (ya && at && ya.at > at) continue
    const url = str(c.detailsUrl ?? c.targetUrl, 500)
    const runId = num(run.databaseId)
    ultimo.set(clave, { at: at || Number.MAX_SAFE_INTEGER, check: { name, estado, ...(/^https:\/\//.test(url) ? { url } : {}), ...(runId ? { runId } : {}), ...(result === 'CANCELLED' || result === 'ACTION_REQUIRED' ? { cancelada: true } : {}) } })
  }
  const orden = { mal: 0, marcha: 1, bien: 2 }
  return [...ultimo.values()].map((x) => x.check).sort((a, b) => orden[a.estado] - orden[b.estado])
}

export function archivosDe(raw: unknown): PrArchivo[] {
  return arr(raw).map((f) => {
    const path = str(f.filename, 500)
    const ojo = ojoCon(path)
    return {
      path,
      status: f.status === 'added' ? 'A' : f.status === 'removed' ? 'D' : f.status === 'renamed' ? 'R' : 'M',
      add: num(f.additions),
      del: num(f.deletions),
      ...(typeof f.patch === 'string' ? { patch: f.patch } : {}),
      ...(ojo ? { ojo } : {})
    }
  })
}

const PUEDE_FUSIONAR = new Set(['WRITE', 'MAINTAIN', 'ADMIN'])

const deConfianza = (c: Obj): Pick<PrComentario, 'confianza'> => (['OWNER', 'MEMBER', 'COLLABORATOR'].includes(String(c.authorAssociation)) ? { confianza: true } : {})

export function detalleDe(data: Obj, archivos: PrArchivo[]): PrDetalle | null {
  const repo = obj(data.repository)
  const p = obj(repo.pullRequest)
  const login = str(obj(data.viewer).login)
  const fila = filaDe(p, [])
  if (!fila) return null
  fila.grupos = fila.state === 'fusionado' ? ['fusionados'] : fila.author === login ? ['tuyos'] : ['aprobar']
  const metodos: PrMetodo[] = PUEDE_FUSIONAR.has(String(repo.viewerPermission))
    ? [...(repo.squashMergeAllowed ? (['squash'] as const) : []), ...(repo.mergeCommitAllowed ? (['merge'] as const) : []), ...(repo.rebaseMergeAllowed ? (['rebase'] as const) : [])]
    : []
  const hilos = nodes(p.reviewThreads)
    .filter((h) => h.isResolved !== true)
    .map((h) => nodes(h.comments)[0])
    .filter(Boolean)
    .map((c): PrComentario => ({ author: str(obj(c.author).login) || '?', body: str(c.body, 1500), ...(c.path ? { path: str(c.path, 500) } : {}), ...(num(c.line) ? { line: num(c.line) } : {}), at: fecha(c.createdAt), ...deConfianza(c) }))
  const revisiones = nodes(p.reviews)
    .filter((r) => str(r.body).trim() && r.state !== 'APPROVED' && r.state !== 'DISMISSED')
    .map((r): PrComentario => ({ author: str(obj(r.author).login) || '?', body: str(r.body, 1500), at: fecha(r.submittedAt), ...deConfianza(r) }))
  const decision = p.reviewDecision
  const contextos = nodes(obj(obj(obj(nodes(p.checks)[0]).commit).statusCheckRollup).contexts)
  return {
    ...fila,
    body: str(p.body, 20_000),
    headSha: str(p.headRefOid),
    checks: checksDe(contextos),
    revision: decision === 'APPROVED' ? 'aprobada' : decision === 'CHANGES_REQUESTED' ? 'cambios' : decision === 'REVIEW_REQUIRED' ? 'falta' : 'no-hace-falta',
    conflictos: p.mergeable === 'CONFLICTING' ? 'si' : p.mergeable === 'MERGEABLE' ? 'no' : 'mirando',
    bloqueado: p.mergeStateStatus === 'BLOCKED',
    atrasado: p.mergeStateStatus === 'BEHIND',
    metodos,
    archivos,
    totalArchivos: Math.max(num(p.changedFiles), archivos.length),
    commits: nodes(p.allCommits)
      .map((n) => obj(n.commit))
      .map((c): PrCommit => ({ sha: str(c.oid), title: str(c.messageHeadline), author: str(obj(obj(c.author).user).login) || str(obj(c.author).name) || '?', at: fecha(c.committedDate) }))
      .reverse(),
    totalCommits: num(obj(p.allCommits).totalCount),
    comentarios: [...hilos, ...revisiones].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 30)
  }
}

/** Lo que se puede hacer en GitHub desde la pantalla, siempre porque lo pulsas tú. */
export type PrAccion = 'listo' | 'aprobar' | 'repetir' | 'actualizar' | 'fusionar'

const MAX_ARCHIVOS = 300
/** Las revisiones que se guardan (las más nuevas). */
const MAX_REVISIONES = 100

export interface RevisarPrDeps {
  /** Archivo donde se guardan las revisiones de los agentes. */
  file: string
  exec?: Exec
  /** Los proyectos de kywai con su carpeta, para saber cuál es el del repositorio. */
  proyectos(): { id: string; dir: string }[]
  /** Los agentes que pueden revisar ahora, por orden de preferencia. */
  agentes(): AgentConfig[]
  /** Una consulta a un agente que solo lee. */
  preguntar(agent: AgentConfig, prompt: string, cwd: string): Promise<{ ok: boolean; text: string; error?: string }>
  cambio(): void
  /** Instala `gh` en este equipo. */
  instalar(): Promise<{ ok: boolean; message: string }>
  /** Lanza `gh auth login` y avisa de cada línea; inyectable en las pruebas. */
  entrar?(linea: (l: string) => void): Promise<number>
}

/** `gh auth login` sin terminal: escribe el código y se queda esperando a que lo confirmes en la web. */
function entrarConGh(linea: (l: string) => void): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--skip-ssh-key'], {
      env: { ...process.env, GH_TOKEN: undefined, GITHUB_TOKEN: undefined, BROWSER: 'true' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })
    // El código caduca a los 15 minutos.
    const tope = setTimeout(() => child.kill(), 16 * 60_000)
    const leer = (b: Buffer): void => b.toString('utf8').split('\n').forEach((l) => l.trim() && linea(l.trim()))
    child.stdout.on('data', leer)
    child.stderr.on('data', leer)
    child.on('error', (e) => (clearTimeout(tope), reject(e)))
    child.on('close', (code) => (clearTimeout(tope), resolve(code ?? 1)))
  })
}

export function problemaDe(e: unknown): PrLista['problema'] {
  const err = e as { code?: unknown; message?: string }
  if (err?.code === 'ENOENT') return 'programa'
  return /gh auth login|authentication|HTTP 401|bad credentials|not logged/i.test(err?.message ?? '') ? 'cuenta' : undefined
}

export class RevisarPr {
  private exec: Exec
  private revisiones: Record<string, PrRevision> = {}
  private conexion: PrConexion = { estado: 'nada' }

  constructor(private deps: RevisarPrDeps) {
    this.exec = deps.exec ?? realExec
    try {
      const v = JSON.parse(readFileSync(deps.file, 'utf8')) as Record<string, PrRevision>
      // Una revisión a medias de antes de cerrar kywai ya no la hace nadie.
      for (const [id, r] of Object.entries(v)) if (r?.estado === 'lista') this.revisiones[id] = r
    } catch {
      /* aún no hay ninguna */
    }
  }

  private gh(args: string[]): Promise<string> {
    return this.exec('gh', args, dirname(this.deps.file))
  }

  private async graphql(query: string, vars: string[] = []): Promise<Obj> {
    const r = JSON.parse(await this.gh(['api', 'graphql', '-f', `query=${query}`, ...vars])) as unknown
    return obj(obj(r).data)
  }

  async lista(): Promise<PrLista> {
    try {
      return listaDe(await this.graphql(LISTA_QUERY))
    } catch (e) {
      const problema = problemaDe(e)
      if (problema) return { login: '', prs: [], problema }
      throw new Error(tr('GitHub no respondió: {message}', { message: (e as Error).message.slice(0, 200) }))
    }
  }

  async detalle(ref: PrRef): Promise<PrDetalle> {
    const [owner, name] = ref.repo.split('/')
    const [data, archivos] = await Promise.all([this.graphql(DETALLE_QUERY, ['-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${ref.number}`]), this.archivos(ref)])
    const d = detalleDe(data, archivos)
    if (!d) throw new Error(tr('No se encontró ese pull request.'))
    const projectId = await this.proyectoDe(ref.repo)
    const revisionAgente = this.revisiones[prId(ref)]
    return { ...d, ...(projectId ? { projectId } : {}), ...(revisionAgente ? { revisionAgente } : {}) }
  }

  private async archivos(ref: PrRef): Promise<PrArchivo[]> {
    const out: PrArchivo[] = []
    for (let page = 1; out.length < MAX_ARCHIVOS; page++) {
      const lote = archivosDe(JSON.parse(await this.gh(['api', `repos/${ref.repo}/pulls/${ref.number}/files?per_page=100&page=${page}`])))
      out.push(...lote)
      if (lote.length < 100) break
    }
    return out
  }

  /** El proyecto de kywai cuya carpeta es ese repositorio. */
  private async proyectoDe(repo: string): Promise<string | undefined> {
    const encontrados = await Promise.all(
      this.deps.proyectos().map(async (p) => {
        const remoto = existsSync(join(p.dir, '.git')) ? await this.exec('git', ['remote', 'get-url', 'origin'], p.dir).catch(() => '') : ''
        return githubRepo(remoto)?.toLowerCase() === repo.toLowerCase() ? p.id : undefined
      })
    )
    return encontrados.find(Boolean)
  }

  async accion(ref: PrRef, accion: PrAccion, sha: string): Promise<void> {
    const ruta = `repos/${ref.repo}`
    if (accion === 'listo') await this.gh(['pr', 'ready', String(ref.number), '--repo', ref.repo])
    // El commit va en la petición: si alguien subió algo después de lo que ves, GitHub no lo aprueba ni lo fusiona.
    else if (accion === 'aprobar') await this.gh(['api', '-X', 'POST', `${ruta}/pulls/${ref.number}/reviews`, '-f', 'event=APPROVE', '-f', `commit_id=${sha}`])
    else if (accion === 'actualizar') await this.gh(['api', '-X', 'PUT', `${ruta}/pulls/${ref.number}/update-branch`, '-f', `expected_head_sha=${sha}`])
    else if (accion === 'repetir') {
      const { checks } = await this.detalle(ref)
      const runs = [...new Set(checks.filter((c) => c.estado === 'mal' && c.runId).map((c) => c.runId!))]
      if (!runs.length) throw new Error(tr('Esas comprobaciones no son de GitHub Actions: se repiten desde su web.'))
      for (const id of runs) await this.gh(['api', '-X', 'POST', `${ruta}/actions/runs/${id}/rerun-failed-jobs`])
    } else {
      const { metodos } = await this.detalle(ref)
      if (!metodos.length) throw new Error(tr('Tu cuenta no tiene permiso para fusionar en {repo}.', { repo: ref.repo }))
      await this.gh(['api', '-X', 'PUT', `${ruta}/pulls/${ref.number}/merge`, '-f', `sha=${sha}`, '-f', `merge_method=${metodos[0]}`])
    }
  }

  /** El encargo de arreglarlo: lo que falla, los comentarios y, si hay, los hallazgos de la revisión. `solo` recorta qué entra. */
  async encargo(ref: PrRef, solo = (d: PrDetalle): PrDetalle => d): Promise<{ text: string; projectId?: string }> {
    const d = solo(await this.detalle(ref))
    const partes = [
      ciFixText({
        number: d.number,
        title: d.title,
        url: d.url,
        branch: d.branch,
        failing: d.checks.filter((c) => c.estado === 'mal').map((c) => ({ name: c.name, ...(c.url ? { url: c.url } : {}) })),
        comments: d.comentarios
      })
    ]
    if (d.conflictos === 'si') partes.push(tr('Además choca con `{base}`: trae `{base}` a la rama con un merge y resuelve los conflictos.', { base: d.base }))
    if (d.revisionAgente?.hallazgos.length) partes.push(hallazgosTexto(d.revisionAgente.hallazgos))
    if (!d.projectId) partes.push(tr('El repositorio es {repo}: si no está en la carpeta del proyecto, clónalo antes en una carpeta nueva.', { repo: d.repo }))
    return { text: partes.join('\n\n'), ...(d.projectId ? { projectId: d.projectId } : {}) }
  }

  /** Pone a un agente a revisarlo. Vuelve enseguida: el resultado llega con el aviso de cambio. */
  async revisar(ref: PrRef, agentId?: string): Promise<PrRevision> {
    const id = prId(ref)
    const ya = this.revisiones[id]
    if (ya?.estado === 'en-marcha') return ya
    const todos = this.deps.agentes()
    const cola = agentId ? todos.filter((a) => a.id === agentId) : todos.slice(0, 3)
    if (!cola.length) throw new Error(agentId ? tr('Ese agente no está disponible ahora.') : tr('No hay ningún agente disponible para revisar.'))
    const r: PrRevision = { estado: 'en-marcha', agentId: cola[0].id, agentName: cola[0].name, sha: '', at: Date.now(), hallazgos: [], recorrido: [] }
    this.revisiones[id] = r
    this.deps.cambio()
    void this.hacer(ref, cola).then(
      (fin) => this.apuntar(id, fin),
      (e) => this.apuntar(id, { ...this.revisiones[id], estado: 'error', error: (e as Error).message, at: Date.now() })
    )
    return r
  }

  private async hacer(ref: PrRef, cola: AgentConfig[]): Promise<PrRevision> {
    const d = await this.detalle(ref)
    const { texto, parcial } = cambioParaElAgente(d.archivos, d.totalArchivos)
    const proyecto = this.deps.proyectos().find((p) => p.id === d.projectId)
    // Sin el repositorio delante, en una carpeta vacía: que no lea por error otro proyecto.
    const vacia = proyecto ? null : mkdtempSync(join(tmpdir(), 'kywai-revision-'))
    let error = ''
    try {
      for (const agent of cola) {
        this.revisiones[prId(ref)] = { ...this.revisiones[prId(ref)], agentId: agent.id, agentName: agent.name, sha: d.headSha }
        this.deps.cambio()
        const out = await this.deps.preguntar(agent, encargoRevision(d, texto, !!proyecto), proyecto?.dir ?? vacia!)
        if (out.ok && out.text.trim()) {
          return { estado: 'lista', agentId: agent.id, agentName: agent.name, sha: d.headSha, at: Date.now(), ...leerRevision(out.text, d.archivos), ...(parcial ? { parcial } : {}) }
        }
        error = tr('{name} no pudo revisarlo: {message}', { name: agent.name, message: out.error || tr('no contestó') })
      }
    } finally {
      if (vacia) rmSync(vacia, { recursive: true, force: true })
    }
    throw new Error(error)
  }

  private apuntar(id: string, r: PrRevision): void {
    this.revisiones[id] = r
    const guardar = Object.entries(this.revisiones)
      .filter(([, x]) => x.estado === 'lista')
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX_REVISIONES)
    try {
      mkdirSync(dirname(this.deps.file), { recursive: true })
      writeFileSync(`${this.deps.file}.tmp`, JSON.stringify(Object.fromEntries(guardar)))
      renameSync(`${this.deps.file}.tmp`, this.deps.file)
    } catch (e) {
      console.warn('[revisar código] no se pudo guardar la revisión:', (e as Error).message)
    }
    this.deps.cambio()
  }

  estadoConexion(): PrConexion {
    return this.conexion
  }

  /** «Conectar con GitHub»: instala `gh` si falta y pide el código. El avance llega con el aviso de cambio. */
  conectar(): PrConexion {
    if (this.conexion.estado === 'instalando' || this.conexion.estado === 'codigo') return this.conexion
    this.poner({ estado: 'instalando' })
    void this.entrar().catch((e) => this.poner({ estado: 'error', error: (e as Error).message }))
    return this.conexion
  }

  private poner(c: PrConexion): void {
    this.conexion = c
    this.deps.cambio()
  }

  private async entrar(): Promise<void> {
    const hay = await this.gh(['--version']).then(
      () => true,
      (e) => problemaDe(e) !== 'programa'
    )
    if (!hay) {
      const r = await this.deps.instalar()
      if (!r.ok) return this.poner({ estado: 'error', error: r.message })
    }
    let ultima = ''
    const code = await (this.deps.entrar ?? entrarConGh)((l) => {
      ultima = l
      const codigo = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/.exec(l)?.[1]
      if (codigo) this.poner({ estado: 'codigo', codigo, url: 'https://github.com/login/device' })
    })
    if (code === 0) this.poner({ estado: 'conectado' })
    else this.poner({ estado: 'error', error: tr('No se pudo entrar en GitHub: {message}', { message: ultima.slice(0, 200) || tr('se acabó el tiempo') }) })
  }
}
