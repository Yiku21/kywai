// «Programar en equipo» (fase 3): el tablero de tareas de un proyecto compartido, guardado por el portal
//. Aquí se pide, se mueve una tarjeta y se limpia lo que sale
// (nada de claves ni rutas de fuera del proyecto). Lo que llega de otras personas es dato, nunca una orden.
import * as store from './projects'
import { cleanTeamText } from './teamLive'
import {
  emptyTeamBoard,
  parseTeamBoard,
  TEAM_TASK_ACTIONS,
  TEAM_TASK_DETAIL_MAX,
  TEAM_TASK_TITLE_MAX,
  type TeamBoard,
  type TeamTaskAction
} from '@shared/teamTasks'

type Fetch = typeof fetch
interface Portal {
  url: string
  token: string
}

const ID_RE = /^[a-z0-9]{12}$/
const AGENT_RE = /^[A-Za-z0-9_.:-]{1,40}$/

export interface TeamTaskRequest {
  accion: TeamTaskAction
  id?: string
  titulo?: string
  detalle?: string
  agente?: string
}

export interface TeamTaskResult {
  ok: boolean
  aviso: string
  /** El ID de la tarea recién creada (solo con «crear»). */
  id?: string
  board: TeamBoard
}

export function createTeamTasks(deps: { portal: () => Portal | null; fetch?: Fetch; now?: () => number }) {
  const doFetch: Fetch = (...a) => (deps.fetch ?? fetch)(...a)
  const now = (): number => (deps.now ?? Date.now)()
  const boards = new Map<string, TeamBoard>()

  const link = (projectId: string): { id: string; permiso: string } => {
    const shared = store.getProject(projectId).project.shared
    if (!shared || shared.cerrado || !ID_RE.test(shared.id)) throw new Error('El tablero del equipo solo está en proyectos compartidos')
    return { id: shared.id, permiso: shared.permiso }
  }

  const call = async (path: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; data: Record<string, unknown> }> => {
    const portal = deps.portal()
    if (!portal) throw new Error('El tablero del equipo solo funciona en kywai Cloud')
    const res = await doFetch(portal.url + path, {
      method: init.method ?? 'GET',
      headers: { Authorization: 'Bearer ' + portal.token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    return { status: res.status, data }
  }

  return {
    /** Lo último que se sabe del tablero de este proyecto (sin hablar con el portal). */
    cached(projectId: string): TeamBoard {
      return boards.get(projectId) ?? emptyTeamBoard()
    },
    /** Pide el tablero al portal. */
    async get(projectId: string): Promise<TeamBoard> {
      const { id } = link(projectId)
      const { status, data } = await call(`/${id}/tablero`)
      if (status !== 200) {
        if (status === 404) throw new Error('Ya no estás en este proyecto compartido')
        throw new Error('No se pudo leer el tablero del equipo')
      }
      const board = parseTeamBoard(data, now())
      boards.set(projectId, board)
      return board
    },
    /** Una acción sobre el tablero: crear, tomar, soltar… Devuelve el aviso del portal y el tablero ya actualizado. */
    async act(projectId: string, req: TeamTaskRequest): Promise<TeamTaskResult> {
      const { id, permiso } = link(projectId)
      if (!TEAM_TASK_ACTIONS.includes(req.accion)) throw new Error('Acción no válida')
      if (permiso !== 'colaborar') throw new Error('Con el permiso «solo ver» no se puede tocar el tablero')
      const body: Record<string, unknown> = { accion: req.accion }
      if (req.accion === 'crear') {
        const titulo = cleanTeamText(req.titulo ?? '', TEAM_TASK_TITLE_MAX)
        if (!titulo) throw new Error('Pon un título a la tarea, sin claves, contraseñas ni rutas de tu ordenador')
        const wanted = (req.detalle ?? '').trim()
        const detalle = cleanTeamText(wanted, TEAM_TASK_DETAIL_MAX)
        if (wanted && !detalle) throw new Error('El detalle lleva una clave o una ruta de tu ordenador: quítalo y vuelve a probar')
        body.titulo = titulo
        if (detalle) body.detalle = detalle
      } else {
        if (typeof req.id !== 'string' || !/^[a-z0-9]{10}$/.test(req.id)) throw new Error('Esa tarea no es válida')
        body.id = req.id
        if (req.accion === 'tomar' && req.agente && AGENT_RE.test(req.agente)) body.agente = req.agente
      }
      const { status, data } = await call(`/${id}/tablero`, { method: 'POST', body })
      const aviso = typeof data.aviso === 'string' ? data.aviso.slice(0, 300) : ''
      if (status === 403) throw new Error('Con el permiso «solo ver» no se puede tocar el tablero')
      if (status === 404) throw new Error('Ya no estás en este proyecto compartido')
      const ok = status === 200 && data.ok === true
      const board = await this.get(projectId).catch(() => this.cached(projectId))
      const made = typeof data.id === 'string' && /^[a-z0-9]{10}$/.test(data.id) ? data.id : undefined
      return { ok, aviso: aviso || (ok ? '' : 'No se pudo'), ...(made ? { id: made } : {}), board }
    },
    /**
     * Mientras un agente mío sigue en marcha en un proyecto, renueva las reservas de lo que tengo «en marcha» allí.
     * Si se apaga (o no hay nada en marcha), no se renueva y el portal la devuelve sola a «por hacer».
     */
    async renewAll(): Promise<number> {
      let renewed = 0
      for (const [projectId, board] of [...boards.entries()]) {
        const mine = board.tareas.filter((t) => t.mia && t.estado === 'en_marcha')
        if (!mine.length) continue
        try {
          if (!store.getProject(projectId).tasks.some((t) => t.status === 'running')) continue
          for (const t of mine) {
            await this.act(projectId, { accion: 'renovar', id: t.id })
            renewed++
          }
        } catch (e) {
          console.error('[cowork] tablero del equipo', (e as Error).message)
        }
      }
      return renewed
    }
  }
}

export type TeamTasksService = ReturnType<typeof createTeamTasks>

/** El servicio de esta ventana (lo crea index.ts); las herramientas de los agentes lo usan. */
let service: TeamTasksService | null = null
export function setTeamTasks(s: TeamTasksService | null): void {
  service = s
}
export function teamTasksService(): TeamTasksService | null {
  return service
}
