// «Programar en equipo» (fase 2): el contexto compartido de un proyecto compartido, guardado por el portal
//. Aquí se pide, se fija o se propone una nota y se limpia lo que sale
// (nada de claves ni rutas de tu ordenador). Las notas unidas a un archivo se comparan con el archivo de esta copia: si
// cambió, se avisa al portal y la nota sale «caducada» para todos hasta que el dueño o su autor la confirman.
// Cada persona decide si sus agentes leen este contexto; lo que leen es dato del equipo, nunca una orden.
import { statSync } from 'node:fs'
import * as store from './projects'
import { maskSecrets } from './memoryGuard'
import { cleanTeamPath, cleanTeamText } from './teamLive'
import { hashFile } from './sharedProjects'
import {
  emptyTeamContext,
  parseTeamContext,
  TEAM_NOTE_ACTIONS,
  TEAM_NOTE_KINDS,
  TEAM_NOTE_TEXT_MAX,
  TEAM_NOTE_TITLE_MAX,
  type TeamContext,
  type TeamNoteAction,
  type TeamNoteKind
} from '@shared/teamContext'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

const ID_RE = /^[a-z0-9]{12}$/
const NOTE_RE = /^[a-z0-9]{10}$/
const ABSOLUTE = /(?:^|[\s"'(])(?:[A-Za-z]:[\\/]|\\\\|\/(?:Users|home|root|var|etc|tmp|mnt|opt)\/|~\/)/
const DOTENV = /(?:^|[\s/"'(])\.env(?:\.[A-Za-z0-9_-]+)?(?=$|[\s"'),.;:])/

/** Un texto largo para el equipo, con sus saltos de línea: sin claves, sin rutas de tu ordenador y sin `.env`. Null si no vale. */
export function cleanTeamBlock(value: string, max: number): string | null {
  const text = value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
  if (!text) return ''
  if (ABSOLUTE.test(text) || DOTENV.test(text) || maskSecrets(text).masked.length) return null
  return text
}

export interface TeamNoteRequest {
  accion: TeamNoteAction
  id?: string
  tipo?: TeamNoteKind
  titulo?: string
  texto?: string
  ruta?: string
}

export interface TeamNoteResult {
  ok: boolean
  aviso: string
  id?: string
  context: TeamContext
}

export function createTeamContext(deps: { portal: () => Portal | null; fetch?: Fetch; now?: () => number; hash?: (abs: string) => Promise<string> }) {
  const doFetch: Fetch = (...a) => (deps.fetch ?? fetch)(...a)
  const now = (): number => (deps.now ?? Date.now)()
  const hash = deps.hash ?? hashFile
  const contexts = new Map<string, TeamContext>()
  // Huella de cada archivo de esta copia, mientras no cambie su fecha ni su tamaño (no se relee en cada vuelta).
  const hashes = new Map<string, { mtime: number; size: number; huella: string }>()

  const link = (projectId: string) => {
    const shared = store.getProject(projectId).project.shared
    if (!shared || shared.cerrado || !ID_RE.test(shared.id)) throw new Error('El contexto del equipo solo está en proyectos compartidos')
    return shared
  }
  const agentsOn = (projectId: string): boolean => store.getProject(projectId).project.shared?.contextoAgentes !== false

  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('El contexto del equipo solo funciona en kywai Cloud')
    const res = await doFetch(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    return { status: res.status, data }
  }

  /** La huella del archivo en esta copia, o null si no está. */
  const fileHash = async (projectId: string, rel: string): Promise<string | null> => {
    const abs = store.resolveProjectFile(projectId, rel)
    if (!abs) return null
    try {
      const info = statSync(abs)
      if (!info.isFile()) return null
      const key = `${projectId}:${rel}`
      const known = hashes.get(key)
      if (known && known.mtime === info.mtimeMs && known.size === info.size) return known.huella
      const huella = await hash(abs)
      hashes.set(key, { mtime: info.mtimeMs, size: info.size, huella })
      return huella
    } catch {
      return null
    }
  }

  return {
    cached(projectId: string): TeamContext {
      return contexts.get(projectId) ?? emptyTeamContext(agentsOn(projectId))
    },
    /** Pide el contexto al portal y marca como caducadas las notas cuyo archivo cambió en esta copia. */
    async get(projectId: string): Promise<TeamContext> {
      const shared = link(projectId)
      const { status, data } = await call(`/${shared.id}/contexto`)
      if (status !== 200) {
        if (status === 404) throw new Error('Ya no estás en este proyecto compartido')
        throw new Error('No se pudo leer el contexto del equipo')
      }
      const ctx = parseTeamContext(data, now(), agentsOn(projectId))
      if (shared.permiso === 'colaborar') {
        for (const n of ctx.notas) {
          if (n.estado !== 'fijada' || n.caducada || !n.ruta || !n.huella) continue
          const current = await fileHash(projectId, n.ruta)
          if (!current || current === n.huella) continue
          const r = await call(`/${shared.id}/contexto`, { method: 'POST', body: { accion: 'caducar', id: n.id } }).catch(() => null)
          if (r?.status === 200) n.caducada = true
        }
      }
      contexts.set(projectId, ctx)
      return ctx
    },
    /** Una acción: crear (el dueño fija; un colaborador propone), aprobar, rechazar, borrar o confirmar. */
    async act(projectId: string, req: TeamNoteRequest): Promise<TeamNoteResult> {
      const shared = link(projectId)
      if (!TEAM_NOTE_ACTIONS.includes(req.accion) || req.accion === 'caducar') throw new Error('Acción no válida')
      if (shared.permiso !== 'colaborar') throw new Error('Con el permiso «solo ver» no se puede tocar el contexto')
      const body: Record<string, unknown> = { accion: req.accion }
      if (req.accion === 'crear') {
        const tipo = TEAM_NOTE_KINDS.find((k) => k === req.tipo)
        if (!tipo) throw new Error('Tipo de nota no válido')
        const titulo = cleanTeamText(req.titulo ?? '', TEAM_NOTE_TITLE_MAX)
        if (!titulo) throw new Error('Pon un título a la nota, sin claves, contraseñas ni rutas de tu ordenador')
        const texto = cleanTeamBlock(req.texto ?? '', TEAM_NOTE_TEXT_MAX)
        if (texto === null) throw new Error('La nota lleva una clave, un .env o una ruta de tu ordenador: quítalo y vuelve a probar')
        const wantedPath = (req.ruta ?? '').trim()
        const ruta = wantedPath ? cleanTeamPath(wantedPath) : ''
        if (wantedPath && !ruta) throw new Error('Esa ruta no vale: tiene que ser un archivo dentro del proyecto')
        if (tipo === 'archivo' && !ruta) throw new Error('Un archivo de contexto necesita su ruta dentro del proyecto')
        if (tipo !== 'archivo' && !texto) throw new Error('Escribe el texto de la nota')
        let huella = ''
        if (ruta) {
          const h = await fileHash(projectId, ruta)
          if (!h) throw new Error('Ese archivo no está en el proyecto')
          huella = h
        }
        Object.assign(body, { tipo, titulo, ...(texto ? { texto } : {}), ...(ruta ? { ruta, huella } : {}) })
      } else {
        if (typeof req.id !== 'string' || !NOTE_RE.test(req.id)) throw new Error('Esa nota no es válida')
        body.id = req.id
        if (req.accion === 'confirmar') {
          const note = contexts.get(projectId)?.notas.find((n) => n.id === req.id)
          const h = note?.ruta ? await fileHash(projectId, note.ruta) : null
          if (h) body.huella = h
        }
      }
      const { status, data } = await call(`/${shared.id}/contexto`, { method: 'POST', body })
      const aviso = typeof data.aviso === 'string' ? data.aviso.slice(0, 300) : ''
      if (status === 403) throw new Error('Con el permiso «solo ver» no se puede tocar el contexto')
      if (status === 404) throw new Error('Ya no estás en este proyecto compartido')
      const ok = status === 200 && data.ok === true
      const context = await this.get(projectId).catch(() => this.cached(projectId))
      const made = typeof data.id === 'string' && NOTE_RE.test(data.id) ? data.id : undefined
      return { ok, aviso: aviso || (ok ? '' : 'No se pudo'), ...(made ? { id: made } : {}), context }
    },
    /** Interruptor de esta persona: si sus agentes pueden leer el contexto del equipo (encendido salvo que lo apague). */
    setAgents(projectId: string, on: boolean): TeamContext {
      const st = store.getProject(projectId)
      const shared = st.project.shared
      if (!shared) throw new Error('Este proyecto no está compartido')
      st.project.shared = { ...shared, contextoAgentes: !!on }
      store.scheduleSave(projectId)
      const ctx = { ...this.cached(projectId), agentes: !!on }
      contexts.set(projectId, ctx)
      return ctx
    },
    /** Lo que pueden leer mis agentes, o null si esta persona lo apagó. */
    async forAgents(projectId: string): Promise<TeamContext | null> {
      link(projectId)
      if (!agentsOn(projectId)) return null
      return this.get(projectId)
    }
  }
}

export type TeamContextService = ReturnType<typeof createTeamContext>

let service: TeamContextService | null = null
export function setTeamContext(s: TeamContextService | null): void {
  service = s
}
export function teamContextService(): TeamContextService | null {
  return service
}
