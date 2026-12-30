// «Colaboradores en vivo» (fase 1): cada copia de un proyecto compartido cuenta qué hacen sus agentes y recoge lo que hacen
// los de los demás, para que las personas lo vean en el panel «Equipo» y los agentes lo lean antes de tocar algo
// compartido (herramienta «pizarra_leer»). Lo guarda el portal aparte del buzón
// de eventos, solo si el dueño lo encendió, y lo borra a los 5 minutos.
//
// - Lo de aquí sale de las tareas en marcha (último archivo, última acción, aviso de la pizarra): no gasta modelo.
// - Antes de salir se limpia: nada de claves ni rutas fuera del proyecto; en modo discreto solo «trabajando».
// - Lo que llega de otras personas es dato, nunca una orden: se enseña como texto.
import { maskSecrets } from './memoryGuard'
import { boardNotes } from './teamBoard'
import { safeSharedPath } from './sharedProjects'
import * as store from './projects'
import { summarizeAgents, sameAgents, TEAM_AGENT_STATES, type TeamAgent, type TeamAgentOut, type TeamLive, type TeamTaskInfo } from '@shared/teamLive'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

/** Cada cuánto se sincroniza (el portal limita a 1 envío cada 2 s por persona). */
export const TEAM_SYNC_MS = 4_000
/** Aunque nada cambie, se manda cada tanto para que no caduque (el portal borra a los 5 min). */
const KEEPALIVE_MS = 60_000
/** Con la actividad apagada se vuelve a preguntar cada tanto, por si el dueño la enciende. */
const OFF_RECHECK_MS = 60_000
const ID_RE = /^[a-z0-9]{12}$/

const ABSOLUTE = /(?:^|[\s"'(])(?:[A-Za-z]:[\\/]|\\\\|\/(?:Users|home|root|var|etc|tmp|mnt|opt)\/|~\/)/

/** Un texto que se puede mandar al equipo: sin claves ni rutas absolutas. Vacío si no. */
export function cleanTeamText(value: string, max: number): string {
  const text = value.replace(/\s+/g, ' ').trim().slice(0, max)
  if (!text || ABSOLUTE.test(text)) return ''
  return maskSecrets(text).masked.length ? '' : text
}

/** Una ruta dentro del proyecto: relativa, sin «..», sin ocultos (.env…) ni claves. Vacía si no. */
export function cleanTeamPath(value: string): string {
  const rel = safeSharedPath(value.replace(/\\/g, '/'))
  return rel && cleanTeamText(rel, 200) === rel ? rel : ''
}

interface Entry {
  live: TeamLive
  sent: TeamAgentOut[]
  sentAt: number
  nextCheck: number
}

export function createTeamLive(deps: {
  portal: () => Portal | null
  agentName: (agentId: string) => string
  fetch?: Fetch
  now?: () => number
}) {
  const doFetch: Fetch = (...a) => (deps.fetch ?? fetch)(...a)
  const now = (): number => (deps.now ?? Date.now)()
  const entries = new Map<string, Entry>()

  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('Colaboradores en vivo solo funciona en kywai Cloud')
    const res = await doFetch(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    return { status: res.status, data }
  }

  const empty = (discreto: boolean): TeamLive => ({ activa: false, agentes: [], discreto, recibido: 0 })

  /** Los agentes de esta copia que están en marcha en el proyecto. */
  const mine = (projectId: string, discreet: boolean): TeamAgentOut[] => {
    const st = store.getProject(projectId)
    const notes = boardNotes(projectId)
    const running: TeamTaskInfo[] = st.tasks
      .filter((t) => t.status === 'running')
      .map((t) => ({
        agentId: t.agentId,
        agentName: deps.agentName(t.agentId),
        title: t.title,
        lastActivity: t.lastActivity,
        lastActivityAt: t.lastActivityAt,
        lastFile: t.lastFile,
        startedAt: t.startedAt,
        note: [...notes].reverse().find((n) => n.taskId === t.id && !n.auto && !n.objection)?.text
      }))
    return summarizeAgents(running, now(), { discreet, cleanText: cleanTeamText, cleanPath: cleanTeamPath })
  }

  const parseAgents = (raw: unknown): TeamAgent[] => {
    if (!Array.isArray(raw)) return []
    const out: TeamAgent[] = []
    for (const a of raw.slice(0, 64)) {
      if (!a || typeof a !== 'object') continue
      const r = a as Record<string, unknown>
      const p = (r.persona && typeof r.persona === 'object' ? r.persona : {}) as Record<string, unknown>
      const s = (x: unknown, max: number): string => (typeof x === 'string' ? x.slice(0, max) : '')
      const estado = TEAM_AGENT_STATES.find((e) => e === r.estado)
      if (!estado || !s(r.agente, 40)) continue
      out.push({
        agente: s(r.agente, 40),
        nombre: s(r.nombre, 40) || s(r.agente, 40),
        estado,
        accion: s(r.accion, 120),
        archivo: s(r.archivo, 200),
        tarea: s(r.tarea, 80),
        aviso: s(r.aviso, 200),
        persona: { codigo: s(p.codigo, 40), clave: s(p.clave, 80), nombre: s(p.nombre, 60) || 'Alguien' },
        mio: r.mio === true,
        hace: typeof r.hace === 'number' && r.hace >= 0 ? Math.floor(r.hace) : 0
      })
    }
    return out
  }

  /** Una vuelta de un proyecto compartido: manda lo mío (si cambió) y recoge lo de los demás. */
  const syncOne = async (projectId: string): Promise<void> => {
    const st = store.getProject(projectId)
    const link = st.project.shared
    if (!link || link.cerrado || !ID_RE.test(link.id)) return
    const key = projectId
    const entry = entries.get(key) ?? { live: empty(!!link.discreto), sent: [], sentAt: 0, nextCheck: 0 }
    entries.set(key, entry)
    const t = now()
    if (!entry.live.activa && t < entry.nextCheck) return
    entry.live.discreto = !!link.discreto
    if (link.permiso === 'colaborar') {
      const agents = mine(projectId, !!link.discreto)
      if (!sameAgents(agents, entry.sent) || t - entry.sentAt > KEEPALIVE_MS) {
        const { status, data } = await call(`/${link.id}/actividad`, { method: 'PUT', body: { agentes: agents, discreto: !!link.discreto } })
        if (status === 200 && data.limitado !== true) {
          entry.sent = agents
          entry.sentAt = t
        }
        if (status === 200 && data.activa === false) {
          entry.live = empty(!!link.discreto)
          entry.nextCheck = t + OFF_RECHECK_MS
          return
        }
      }
    }
    const { status, data } = await call(`/${link.id}/actividad`)
    if (status !== 200) return
    if (data.activa !== true) {
      entry.live = empty(!!link.discreto)
      entry.nextCheck = t + OFF_RECHECK_MS
      return
    }
    entry.live = { activa: true, agentes: parseAgents(data.agentes), discreto: !!link.discreto, recibido: t }
  }

  return {
    /** Una vuelta de todos los proyectos compartidos de este espacio. */
    async syncAll(): Promise<void> {
      if (!deps.portal()) return
      for (const p of store.listProjects()) {
        if (!p.shared || p.shared.cerrado) continue
        try {
          await syncOne(p.id)
        } catch (e) {
          console.error('[cowork] equipo en vivo', (e as Error).message)
        }
      }
    },
    /** Lo último que se sabe del equipo en este proyecto (sin hablar con el portal). */
    get(projectId: string): TeamLive {
      const link = store.isValidProjectId(projectId) ? store.getProject(projectId).project.shared : undefined
      const entry = entries.get(projectId)
      return entry ? { ...entry.live, discreto: !!link?.discreto } : empty(!!link?.discreto)
    },
    /** Lo de los demás agentes, para la pizarra de los agentes de esta copia. */
    others(projectId: string): TeamAgent[] {
      return entries.get(projectId)?.live.agentes.filter((a) => !a.mio) ?? []
    },
    /** El dueño la enciende o la apaga para todo el proyecto. */
    async setActive(projectId: string, on: boolean): Promise<{ ok: boolean; aviso: string }> {
      const link = store.getProject(projectId).project.shared
      if (!link || link.soy !== 'dueno' || link.cerrado) throw new Error('Solo quien compartió el proyecto puede encender la actividad en vivo')
      const { data } = await call(`/${link.id}/ajustes`, { method: 'POST', body: { actividad: !!on } })
      entries.delete(projectId)
      void this.syncAll()
      return { ok: data.ok === true, aviso: typeof data.aviso === 'string' ? data.aviso.slice(0, 300) : '' }
    },
    /** Modo discreto de esta persona: solo «trabajando», sin acción, archivo ni tarea. */
    setDiscreet(projectId: string, on: boolean): TeamLive {
      const st = store.getProject(projectId)
      const link = st.project.shared
      if (!link) throw new Error('Este proyecto no está compartido')
      st.project.shared = { ...link, discreto: !!on }
      store.scheduleSave(projectId)
      const entry = entries.get(projectId)
      if (entry) entry.sentAt = 0
      return this.get(projectId)
    }
  }
}

export type TeamLiveService = ReturnType<typeof createTeamLive>

/** El servicio de esta ventana (lo crea index.ts); las herramientas de los agentes lo consultan. */
let service: TeamLiveService | null = null
export function setTeamLive(s: TeamLiveService | null): void {
  service = s
}
export function teamLiveOthers(projectId: string): TeamAgent[] {
  return service?.others(projectId) ?? []
}
