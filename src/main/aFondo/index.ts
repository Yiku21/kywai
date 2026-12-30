// «Investigación»: explica un repositorio, una carpeta o un archivo por páginas (24 dic 2026, por el «Deep Dive» de
// Friday, github.com/splashxmoon/friday-code, MIT: la idea es suya y el código, de aquí). Pasos: leer el código (sin agentes) → un agente propone el índice → varias páginas a la vez, cada
// una con el código que le toca delante → guardar. Todo queda en <espacio de trabajo>/a-fondo/<id>/.
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, promises as fsp, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join } from 'node:path'
import type { AFondoDetalle, AFondoMapa, AFondoOrigen, AFondoPagina, AFondoPregunta, AFondoResumen, AFondoTrozo } from '@shared/aFondo'
import { tr } from '@shared/i18n'
import { archivosDe, encargoIndice, encargoPagina, encargoPregunta, indicePorCarpetas, leerIndice, limpiarPagina, paginaNueva } from './encargos'
import { commitDe, leerCodigo, leerTexto, type ArchivoLeido } from './leerCodigo'
import { leerWeb, webDe, type WebLeida } from './leerWeb'
import { hacerMapa, sinCubrir } from './mapa'

export type Contestacion = { ok: true; texto: string; agente: string } | { ok: false; error: string }

export interface AFondoDeps {
  /** Dónde se guarda todo. */
  dir: () => string
  proyecto: (id: string) => { nombre: string; raiz: string } | null
  /** Comprueba una ruta que escribió la persona (y que se le puede enseñar); la devuelve arreglada o lanza el motivo. */
  ruta: (valor: string) => string
  /**
   * Pregunta a un agente sin crear tareas. `encargo` recibe las letras que le caben: si uno falla y sigue otro con menos
   * sitio, se vuelve a preparar. `ligero`: con su modelo rápido y barato.
   */
  preguntar: (encargo: (tope: number) => Promise<string>, opts: { cwd?: string; agenteId?: string; ligero?: boolean; signal: AbortSignal }) => Promise<Contestacion>
  /** Cuántas páginas a la vez aguanta ese agente. */
  aLaVez: (agenteId?: string) => number
  cambio: (id: string) => void
  /** Terminó una guía entera (para avisar). */
  lista?: (doc: AFondoResumen) => void
  clonar?: (url: string, destino: string, signal: AbortSignal) => Promise<void>
  /** ¿Contesta git en esa dirección? */
  esGit?: (url: string, signal: AbortSignal) => Promise<boolean>
  leerWeb?: (url: string, destino: string, signal: AbortSignal) => Promise<WebLeida>
}

interface Guardado extends Omit<AFondoResumen, 'paginas' | 'listas'> {
  /** Carpeta que se explica. */
  raiz: string
  /** Solo este archivo de la carpeta. */
  solo?: string
  paginas: AFondoPagina[]
  preguntas: AFondoPregunta[]
  direcciones?: Record<string, string>
  webSigue?: boolean
}

const MAX_PREGUNTAS = 60
const ID = /^[a-z0-9-]{6,40}$/
/** La carpeta es de un proyecto de la persona: el agente puede abrir ahí más archivos. Lo de fuera, solo lo que se le da. */
const propia = (d: Guardado): boolean => d.origen.tipo === 'proyecto'
const esWeb = (d: Guardado): boolean => d.origen.tipo === 'web'

/** «dueño/repo», «github.com/dueño/repo» o una dirección https de git → la dirección que clonar; null si no lo es. */
export function repoDe(valor: string): { url: string; nombre: string } | null {
  const x = valor.trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  // Un dueño de GitHub no lleva puntos: «ejemplo.dev/docs» es una web.
  if (/^[\w-]+\/[\w.-]+$/.test(x) && !/\/\.+$/.test(x)) return { url: `https://github.com/${x.replace(/\.git$/, '')}.git`, nombre: x.replace(/\.git$/, '') }
  const ssh = /^git@([\w.-]+):([\w./-]+)$/.exec(x)
  const m = ssh ?? /^(?:https:\/\/)?([\w-]+(?:\.[\w-]+)+)\/([\w./~-]+)$/.exec(x)
  if (!m) return null
  // En GitHub vale también el enlace de una página de dentro («…/tree/main/src»): cuenta el repositorio.
  const partes = m[2].replace(/\.git$/, '').split('/').filter(Boolean)
  const camino = (/^(www\.)?github\.com$/i.test(m[1]) ? partes.slice(0, 2) : partes).join('/').replace(/\/-\/.*$/, '').replace(/\.git$/, '')
  if (!camino.includes('/') || camino.split('/').some((p) => /^\.+$/.test(p))) return null
  return { url: `https://${m[1].replace(/^www\./i, '')}/${camino}.git`, nombre: camino }
}

/** Seguro que es de git, sin preguntarle a nadie: un sitio de repositorios conocido, «.git», ssh o «dueño/repo». */
const soloGit = (valor: string): boolean => {
  const x = valor.trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  return /\.git$|^git@/.test(x) || /^(https:\/\/)?(www\.)?(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)\//i.test(x) || /^[\w-]+\/[\w.-]+$/.test(x)
}

/** Un servidor de git propio («git.miempresa.com/equipo/app») se escribe igual que una web: se le pregunta a git. */
async function contestaGit(url: string, signal: AbortSignal): Promise<boolean> {
  return (await correr('git', ['ls-remote', '--heads', '--', url], AbortSignal.any([signal, AbortSignal.timeout(10_000)]))).ok
}

function correr(cmd: string, args: string[], signal: AbortSignal): Promise<{ ok: boolean; err: string }> {
  return new Promise((done) =>
    execFile(cmd, args, { signal, timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GH_PROMPT_DISABLED: '1' } }, (e, _o, err) =>
      done({ ok: !e, err: e ? String(err || e.message) : '' })
    )
  )
}

/** Trae el repositorio (solo su última versión). Con tu sesión de git; si es de GitHub y no puede, con la de `gh`. */
export async function clonarRepo(url: string, destino: string, signal: AbortSignal): Promise<void> {
  // Sin enlaces simbólicos: los de un repositorio ajeno podrían apuntar a archivos tuyos.
  const opciones = ['--depth', '1', '--single-branch', '--no-tags', '-c', 'core.symlinks=false']
  const r = await correr('git', ['clone', ...opciones, '--', url, destino], signal)
  if (r.ok) return
  rmSync(destino, { recursive: true, force: true })
  if (/^https:\/\/github\.com\//.test(url) && !signal.aborted) {
    const g = await correr('gh', ['repo', 'clone', url, destino, '--', ...opciones], signal)
    if (g.ok) return
    rmSync(destino, { recursive: true, force: true })
  }
  if (/ENOENT/.test(r.err)) throw new Error(tr('Falta git en el equipo donde trabajan los agentes.'))
  if (/could not read Username|Authentication failed|not found|403|401/i.test(r.err)) throw new Error(tr('No se pudo abrir el repositorio: o no existe, o es privado y este equipo no tiene acceso a él.'))
  throw new Error(tr('No se pudo descargar el repositorio: {error}', { error: r.err.trim().split('\n').pop()!.slice(0, 200) }))
}

export class AFondo {
  private docs = new Map<string, Guardado>()
  private cargado = false
  private enMarcha = new Map<string, AbortController>()
  private codigo = new Map<string, Promise<ArchivoLeido[]>>()

  constructor(private readonly deps: AFondoDeps) {}

  // --- Guardar y leer ---

  private carpeta(id: string): string {
    return join(this.deps.dir(), id)
  }

  private cargar(): Map<string, Guardado> {
    if (this.cargado) return this.docs
    this.cargado = true
    const dir = this.deps.dir()
    for (const id of existsSync(dir) ? readdirSync(dir) : []) {
      try {
        const d = JSON.parse(readFileSync(join(dir, id, 'guia.json'), 'utf8')) as Guardado
        if (d.id !== id || !ID.test(id)) continue
        // Se cerró kywai a medias: lo escrito vale y lo demás se puede seguir.
        for (const p of d.paginas) if (p.estado === 'escribiendo') p.estado = 'pendiente'
        for (const p of d.preguntas) if (!p.respuesta && !p.error) p.error = tr('kywai se cerró antes de contestar.')
        if (d.estado !== 'listo' && d.estado !== 'error') d.estado = 'parado'
        this.docs.set(id, d)
      } catch {
        /* una carpeta a medias: se ignora */
      }
    }
    return this.docs
  }

  private guardar(d: Guardado): void {
    // Borrada mientras un agente terminaba su página: no vuelve a aparecer.
    if (this.docs.get(d.id) !== d) return
    d.actualizado = Date.now()
    const file = join(this.carpeta(d.id), 'guia.json')
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(`${file}.tmp`, JSON.stringify(d), 'utf8')
    renameSync(`${file}.tmp`, file)
    this.deps.cambio(d.id)
  }

  private doc(id: unknown): Guardado {
    const d = typeof id === 'string' ? this.cargar().get(id) : undefined
    if (!d) throw new Error(tr('Esa guía ya no existe'))
    return d
  }

  private resumen(d: Guardado): AFondoResumen {
    const { raiz: _r, solo: _s, paginas, preguntas: _p, direcciones: _d, webSigue: _w, ...resto } = d
    return { ...resto, paginas: paginas.length, listas: paginas.filter((p) => p.estado === 'lista').length }
  }

  private leido(d: Guardado): Promise<ArchivoLeido[]> {
    let p = this.codigo.get(d.id)
    if (!p) {
      p = existsSync(d.raiz) ? leerCodigo(d.raiz, d.solo) : Promise.resolve([])
      this.codigo.set(d.id, p)
      p.catch(() => this.codigo.delete(d.id))
    }
    return p
  }

  // --- Lo que pide la pantalla ---

  listar(): AFondoResumen[] {
    return [...this.cargar().values()].sort((a, b) => b.creado - a.creado).map((d) => this.resumen(d))
  }

  async detalle(id: unknown): Promise<AFondoDetalle> {
    const d = this.doc(id)
    const quieto = !this.enMarcha.has(d.id)
    const archivos = quieto && d.paginas.length ? await this.leido(d) : []
    // El repositorio o la web que se descargó no cambia solo; en lo demás, se mira si algún archivo de la página es más nuevo que ella.
    const viejas = quieto && d.origen.tipo !== 'repo' && !esWeb(d) ? await this.viejas(d, archivos) : new Set<string>()
    return {
      ...this.resumen(d),
      paginas: d.paginas.map((p) => (viejas.has(p.id) ? { ...p, vieja: true } : p)),
      preguntas: d.preguntas,
      sinCubrir: sinCubrir(archivos, d.paginas),
      ...(esWeb(d) ? { direcciones: d.direcciones, webSigue: d.webSigue } : {})
    }
  }

  private async viejas(d: Guardado, archivos: readonly ArchivoLeido[]): Promise<Set<string>> {
    const out = new Set<string>()
    await Promise.all(
      d.paginas.map(async (p) => {
        if (!p.en || p.estado !== 'lista') return
        for (const a of archivosDe(p, archivos)) {
          const st = await fsp.stat(join(d.raiz, a.ruta)).catch(() => null)
          if (!st || st.mtimeMs > p.en) return void out.add(p.id)
        }
      })
    )
    return out
  }

  async mapa(id: unknown): Promise<AFondoMapa> {
    const d = this.doc(id)
    return hacerMapa(await this.leido(d), d.paginas)
  }

  /** Unas líneas de un archivo de la guía, para enseñar una cita. */
  async trozo(id: unknown, ruta: unknown): Promise<AFondoTrozo> {
    const d = this.doc(id)
    // Solo archivos que forman parte de la guía: no sirve para leer otra cosa del disco.
    if (typeof ruta !== 'string' || !(await this.leido(d)).some((a) => a.ruta === ruta)) throw new Error(tr('Ese archivo ya no está en el código'))
    const x = await leerTexto(d.raiz, ruta)
    if (x === null) throw new Error(tr('Ese archivo ya no está en el código'))
    const lineas = x.replace(/\n$/, '').split('\n')
    return { ruta, desde: 1, total: lineas.length, lineas: lineas.slice(0, 5000).map((l) => l.slice(0, 1000)) }
  }

  crear(input: unknown): AFondoResumen {
    const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    const agenteId = typeof i.agenteId === 'string' && i.agenteId ? i.agenteId : undefined
    const valor = typeof i.valor === 'string' ? i.valor.trim().replace(/^["']|["']$/g, '') : ''
    let origen: AFondoOrigen
    let nombre: string
    let raiz = ''
    let solo: string | undefined
    if (typeof i.projectId === 'string') {
      const p = this.deps.proyecto(i.projectId)
      if (!p) throw new Error(tr('Proyecto no válido'))
      origen = { tipo: 'proyecto', valor: i.projectId }
      nombre = p.nombre
      raiz = p.raiz
    } else if (isAbsolute(valor)) {
      const abs = this.deps.ruta(valor)
      const st = existsSync(abs) ? statSync(abs) : null
      if (!st) throw new Error(tr('No existe esa carpeta o ese archivo en el equipo donde trabajan los agentes.'))
      origen = { tipo: st.isDirectory() ? 'carpeta' : 'archivo', valor: abs }
      nombre = basename(abs)
      raiz = st.isDirectory() ? abs : dirname(abs)
      if (!st.isDirectory()) solo = basename(abs)
    } else {
      const r = repoDe(valor)
      const w = r && soloGit(valor) ? null : webDe(valor)
      if (w) {
        origen = { tipo: 'web', valor: w.url }
        nombre = w.nombre
      } else if (r) {
        origen = { tipo: 'repo', valor: r.url }
        nombre = r.nombre
      } else throw new Error(tr('Escribe la dirección de una web o de un repositorio, «dueño/repositorio» o la ruta completa de una carpeta.'))
    }
    // Pedir otra vez lo mismo abre la que ya hay.
    const deGit = origen.tipo === 'web' ? repoDe(valor)?.url : undefined
    const ya = [...this.cargar().values()].find((d) => (d.origen.tipo === origen.tipo && d.origen.valor === origen.valor) || (deGit && d.origen.tipo === 'repo' && d.origen.valor === deGit))
    if (ya) {
      if (ya.estado === 'error' || ya.estado === 'parado') return this.seguir(ya.id)
      return this.resumen(ya)
    }
    const ahora = Date.now()
    const d: Guardado = { id: randomUUID().slice(0, 13), nombre, origen, raiz, ...(solo ? { solo } : {}), estado: 'leyendo', ...(agenteId ? { agenteId } : {}), creado: ahora, actualizado: ahora, paginas: [], preguntas: [] }
    this.docs.set(d.id, d)
    this.guardar(d)
    void this.trabajar(d, true)
    return this.resumen(d)
  }

  /** Vuelve a leer el código y a escribir la guía entera, o solo una página. Lo de antes se ve hasta que hay índice nuevo. */
  reescribir(id: unknown, paginaId?: unknown, agenteId?: unknown): AFondoResumen {
    const d = this.libre(id)
    if (typeof agenteId === 'string') d.agenteId = agenteId || undefined
    if (paginaId === undefined || paginaId === null) {
      void this.trabajar(d, true)
      return this.resumen(d)
    }
    const p = d.paginas.find((x) => x.id === paginaId)
    if (!p) throw new Error(tr('Esa página ya no existe'))
    p.estado = 'pendiente'
    void this.trabajar(d, false)
    return this.resumen(d)
  }

  /** Sigue donde se quedó: las páginas que faltan o fallaron, o todo si no llegó a haber índice. */
  seguir(id: unknown): AFondoResumen {
    const d = this.libre(id)
    for (const p of d.paginas) if (p.estado === 'error') p.estado = 'pendiente'
    void this.trabajar(d, !d.paginas.length)
    return this.resumen(d)
  }

  /** Una página nueva sobre una carpeta que no tocaba ninguna. */
  async cubrir(id: unknown, carpeta: unknown): Promise<AFondoResumen> {
    const d = this.libre(id)
    if (typeof carpeta !== 'string' || !sinCubrir(await this.leido(d), d.paginas).includes(carpeta)) throw new Error(tr('Esa carpeta ya tiene su página'))
    this.libre(id)
    d.paginas.push(paginaNueva(carpeta, tr('Qué hay en «{carpeta}» y para qué sirve.', { carpeta }), [carpeta]))
    void this.trabajar(d, false)
    return this.resumen(d)
  }

  parar(id: unknown): void {
    this.enMarcha.get(this.doc(id).id)?.abort()
  }

  borrar(id: unknown): void {
    const d = this.doc(id)
    this.docs.delete(d.id)
    this.enMarcha.get(d.id)?.abort()
    this.codigo.delete(d.id)
    // Solo lo de «Investigación» (la guía y el repositorio que se descargó): el proyecto o la carpeta de la persona no se toca.
    rmSync(this.carpeta(d.id), { recursive: true, force: true, maxRetries: 3 })
    this.deps.cambio(d.id)
  }

  async preguntar(id: unknown, input: unknown): Promise<AFondoPregunta> {
    const d = this.doc(id)
    const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
    const pregunta = typeof i.pregunta === 'string' ? i.pregunta.trim().slice(0, 4000) : ''
    if (!pregunta) throw new Error(tr('Escribe una pregunta'))
    const archivos = await this.leido(d)
    if (!archivos.length) throw new Error(tr('Aún no se ha leído el código. Espera un momento.'))
    const p: AFondoPregunta = { id: randomUUID().slice(0, 8), pregunta, en: Date.now() }
    const antes = [...d.preguntas]
    d.preguntas = [...d.preguntas, p].slice(-MAX_PREGUNTAS)
    this.guardar(d)
    const pagina = d.paginas.find((x) => x.id === i.paginaId)
    const r = await this.deps
      .preguntar((tope) => encargoPregunta(d.nombre, d.raiz, pregunta, pagina, d.paginas, antes, archivos, tope, esWeb(d)), { ligero: true, ...(propia(d) ? { cwd: d.raiz } : {}), agenteId: d.agenteId, signal: AbortSignal.timeout(8 * 60_000) })
      .catch((e: unknown): Contestacion => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
    if (r.ok) Object.assign(p, { respuesta: limpiarPagina(r.texto, archivos), agente: r.agente })
    else p.error = r.error
    this.guardar(d)
    return p
  }

  olvidarPregunta(id: unknown, pregunta: unknown): void {
    const d = this.doc(id)
    d.preguntas = d.preguntas.filter((p) => p.id !== pregunta)
    this.guardar(d)
  }

  // --- El trabajo ---

  private libre(id: unknown): Guardado {
    const d = this.doc(id)
    if (this.enMarcha.has(d.id)) throw new Error(tr('Ya se está escribiendo. Espera a que termine o páralo.'))
    return d
  }

  private async trabajar(d: Guardado, desdeCero: boolean): Promise<void> {
    const ctrl = new AbortController()
    this.enMarcha.set(d.id, ctrl)
    const { signal } = ctrl
    const habia = d.paginas.length > 0
    d.error = undefined
    let fin: Guardado['estado'] = 'listo'
    try {
      if (desdeCero) await this.indice(d, signal)
      else this.codigo.delete(d.id)
      if (!signal.aborted) {
        d.estado = 'escribiendo'
        this.guardar(d)
        await this.paginas(d, signal)
      }
      if (d.paginas.length && d.paginas.every((p) => p.estado === 'error')) {
        fin = 'error'
        d.error = d.paginas[0].error
      }
    } catch (e) {
      if (!signal.aborted) {
        d.error = e instanceof Error ? e.message : String(e)
        // Si ya había guía, se queda la de antes y se dice qué pasó al rehacerla.
        fin = habia ? 'listo' : 'error'
      }
    }
    if (signal.aborted) {
      fin = d.paginas.length && d.paginas.every((p) => p.estado === 'lista') ? 'listo' : 'parado'
      for (const p of d.paginas) if (p.estado === 'escribiendo') p.estado = 'pendiente'
    }
    this.enMarcha.delete(d.id)
    d.estado = fin
    this.guardar(d)
    if (fin === 'listo' && desdeCero && !d.error && this.docs.get(d.id) === d) this.deps.lista?.(this.resumen(d))
  }

  private async indice(d: Guardado, signal: AbortSignal): Promise<void> {
    d.estado = 'leyendo'
    this.guardar(d)
    if (esWeb(d)) {
      const git = repoDe(d.origen.valor)
      if (git && (await (this.deps.esGit ?? contestaGit)(git.url, signal))) {
        d.origen = { tipo: 'repo', valor: git.url }
        d.nombre = git.nombre
      }
    }
    if (signal.aborted) return
    if (d.origen.tipo === 'repo') await this.traer(d, 'repo', signal, (destino) => (this.deps.clonar ?? clonarRepo)(d.origen.valor, destino, signal))
    else if (esWeb(d))
      await this.traer(d, 'web', signal, async (destino) => {
        const w = await (this.deps.leerWeb ?? leerWeb)(d.origen.valor, destino, signal)
        return () => Object.assign(d, { direcciones: w.direcciones, webSigue: w.mas })
      })
    else if (d.origen.tipo === 'proyecto') {
      const p = this.deps.proyecto(d.origen.valor)
      if (!p) throw new Error(tr('Ese proyecto ya no está en kywai.'))
      d.raiz = p.raiz
    }
    if (!existsSync(d.raiz)) throw new Error(tr('No existe esa carpeta o ese archivo en el equipo donde trabajan los agentes.'))
    this.codigo.delete(d.id)
    const [archivos, commit] = await Promise.all([this.leido(d), esWeb(d) ? undefined : commitDe(d.raiz)])
    if (signal.aborted) return
    if (!archivos.length) throw new Error(tr('No hay código ni documentos de texto que explicar ahí.'))
    d.estado = 'indice'
    this.guardar(d)
    let paginas: AFondoPagina[] | null = null
    let error = ''
    for (let intento = 0; intento < 2 && !paginas && !signal.aborted; intento++) {
      const r = await this.deps.preguntar((tope) => encargoIndice(d.nombre, d.raiz, archivos, tope, esWeb(d)), { ...(propia(d) ? { cwd: d.raiz } : {}), agenteId: d.agenteId, signal })
      if (r.ok) {
        paginas = leerIndice(r.texto, archivos)
        d.agente = r.agente
      } else {
        error = r.error
        break
      }
    }
    if (signal.aborted) return
    if (error) throw new Error(error)
    d.paginas = paginas ?? indicePorCarpetas(archivos)
    d.commit = commit
  }

  /** Descarga a un lado y lo cambia por lo de antes al acabar: si falla, la guía sigue con lo que tenía. */
  private async traer(d: Guardado, nombre: 'repo' | 'web', signal: AbortSignal, bajar: (destino: string) => Promise<void | (() => void)>): Promise<void> {
    const repo = join(this.carpeta(d.id), nombre)
    const nuevo = `${repo}-nuevo`
    await fsp.rm(nuevo, { recursive: true, force: true })
    mkdirSync(this.carpeta(d.id), { recursive: true })
    const alCambiar = await bajar(nuevo)
    if (signal.aborted) {
      await fsp.rm(nuevo, { recursive: true, force: true })
      return
    }
    await fsp.rm(repo, { recursive: true, force: true, maxRetries: 3 })
    await fsp.rename(nuevo, repo)
    d.raiz = repo
    alCambiar?.()
  }

  private async paginas(d: Guardado, signal: AbortSignal): Promise<void> {
    const archivos = await this.leido(d)
    const cola = d.paginas.filter((p) => p.estado !== 'lista')
    const uno = async (): Promise<void> => {
      for (let p = cola.shift(); p && !signal.aborted; p = cola.shift()) {
        const pagina = p
        pagina.estado = 'escribiendo'
        pagina.error = undefined
        this.guardar(d)
        const en = Date.now()
        const r = await this.deps
          .preguntar((tope) => encargoPagina(d.nombre, d.raiz, pagina, d.paginas, archivos, tope, esWeb(d)), { ligero: true, ...(propia(d) ? { cwd: d.raiz } : {}), agenteId: d.agenteId, signal })
          .catch((e: unknown): Contestacion => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
        if (signal.aborted) return
        const texto = r.ok ? limpiarPagina(r.texto, archivos) : ''
        if (r.ok && texto) {
          Object.assign(pagina, { estado: 'lista', texto, agente: r.agente, en })
          d.agente = r.agente
        } else {
          pagina.estado = 'error'
          pagina.error = r.ok ? tr('El agente no escribió nada.') : r.error
        }
        this.guardar(d)
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, this.deps.aLaVez(d.agenteId)) }, uno))
  }
}
