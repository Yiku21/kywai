import type { NotaCalendario } from '@shared/calendario'
import { MODS_CHANGED, requestModPanel } from '@/ui/left/modsOpen'
import { create } from 'zustand'
import type { HiloInfo } from '@shared/hilos'
import { createContext, useContext } from 'react'
import type {
  DeviceUpdateInfo,
  PendingUpdate,
  InboxItem,
  AgentConfig,
  AgentId,
  AgentRuntime,
  AppConfig,
  Artifact,
  Attachment,
  ChatMessage,
  CoworkEvent,
  LocalPullState,
  BridgeDeviceChange,
  MemoryEntry,
  ProjectState,
  ProjectSummary,
  QuotaInfo,
  Routine,
  SetupToolId,
  Task,
  TaskTemplate,
  TraceEntry,
  Transfer,
  UsageRun
} from '@shared/types'
import type { EquipoInstalando } from '@/lib/instalarEquipo'
import type { Board } from '@shared/board'
import { localizeInbox } from '@shared/inbox'
import { DEFAULT_CONFIG } from '@shared/defaults'
import { upsertChatMessage } from '@shared/chatOrder'
import { sceneBus } from '@/lib/bus'
import { api } from '@/lib/api'
import { fromArtifact, type PreviewItem, type PreviewState } from '@/lib/preview'
import { playSfx, playVoice, voiceProfile } from '@/lib/audio'
import { createEventAudio } from '@/lib/audioEvents'
import { settleReveals } from '@/lib/reveal'
import { canReadAloud, readArrived, readFinalAnswer, useReadAloud } from '@/lib/readAloud'
import { liveActive, liveArrived, liveFinished } from '@/lib/liveVoice'
import { lang, t } from '@/lib/i18n'
import { readSpaceHidden, saveSpaceHidden } from '@/ui/left/chatWidth'
import type { BrowserState } from '@shared/browser'
import { boundChat, readSplitChat, saveSplitChat, type ChatRef } from '@/lib/chatPane'

export type Mode = 'live' | 'demo'

/** Conjunto de datos que pinta la interfaz. Hay uno para datos reales y otro para la demo. */
export interface DataSlice {
  agents: Record<AgentId, AgentConfig>
  agentOrder: AgentId[]
  runtimes: Record<AgentId, AgentRuntime>
  tasks: Record<string, Task>
  messages: ChatMessage[]
  artifacts: Record<string, Artifact>
  attachments: Attachment[]
  /** Transferencias recientes (las más nuevas al final). */
  transfers: Transfer[]
  quotas: QuotaInfo[]
  /** La petición en marcha más reciente (null si no hay ninguna). */
  activeRunId: string | null
  /** Todas las peticiones en marcha del proyecto, de la más antigua a la más reciente. */
  activeRunIds: string[]
  /** Memoria del proyecto (decisiones, hechos, preferencias y pendientes). */
  memory: MemoryEntry[]
  /** Instrucciones del usuario para todos los agentes del proyecto. */
  instructions: string
  /** «Código escueto (Ponytail)» encendido en el proyecto. */
  leanCode: boolean
  /** «Respuestas para TDAH» (encendido de fábrica). */
  adhdMode: boolean
  /** «Repetir lo que entendí» (encendido de fábrica). */
  restateMode: boolean
  privateNotes: boolean
  /** Rutinas del proyecto (sin el secreto de los webhooks). En la demo, siempre vacío. */
  routines: Routine[]
  /** Notas y recordatorios del calendario (de la persona y de los agentes). */
  calendario: NotaCalendario[]
  project: ProjectSummary | null
  /** Conversación abierta del proyecto (id y título; null en la demo o en proyectos que aún no la tienen). */
  conversation: { id: string; title: string; createdAt: number; hilo?: HiloInfo } | null
}

export type Selection =
  | { type: 'agent'; id: AgentId }
  | { type: 'transfer'; id: string }
  | { type: 'station'; id: string }
  | null

export type CameraCommand =
  | { type: 'overview'; nonce: number }
  | { type: 'zoom'; dir: 1 | -1; nonce: number }
  | { type: 'focus'; x: number; z: number; nonce: number }

/** Pestañas de la ventana de Ajustes. */
/** 'menu' = Ajustes recién abierta: solo la barra con las secciones (1 dic 2026); el resto abre su panel al lado. */
export type SettingsTab = 'menu' | 'general' | 'look' | 'sound' | 'pc' | 'agents' | 'connectors' | 'extensions' | 'connection' | 'advanced' | 'about'

export type LeftTab = 'chat' | 'files' | 'tasks' | 'board' | 'results' | 'memory' | 'team' | 'routines' | 'secrets' | 'mods'

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
export type CameraInput = DistributiveOmit<CameraCommand, 'nonce'>

interface CoworkState {
  mode: Mode
  hasBackend: boolean
  config: AppConfig
  live: DataSlice
  demo: DataSlice
  projects: ProjectSummary[]
  /** Descarga de modelo local en curso (o la última terminada). */
  localPull: LocalPullState | null
  /** kywai cloud: cambió el equipo que presta sus modelos (aviso «Ahora usas tu MacBook»). */
  deviceSwitch: BridgeDeviceChange | null
  /** Bandeja «Te necesita»: avisos abiertos (de todos los proyectos), del más reciente al más antiguo. */
  inbox: InboxItem[]
  /** Plantillas de tareas (de todos los proyectos): la fila de botones de encima del chat. Llegan por templates.updated. */
  templates: TaskTemplate[]
  /** Tableros de tareas por proyecto (la pestaña Tablero los pide al abrirse; los cambios llegan por board.updated). */
  boards: Record<string, Board>
  /** Ya llegó la configuración real del motor (antes solo hay valores por defecto). */
  configLoaded: boolean
  /** Asistente de configuración abierto a mano (en el primer arranque se abre solo). */
  setupOpen: boolean
  /** Salida de las instalaciones del asistente (últimas líneas). */
  setupLog: { toolId: SetupToolId; line: string }[]
  /** Salida de la actualización en curso (últimas líneas). */
  updateLog: string[]
  /** Actualización esperando en el equipo del motor (el botón ⚙ brilla en amarillo). */
  updatePending: PendingUpdate | null
  /** Cliente de escritorio: versión nueva de la app de este equipo, si la hay (también hace brillar ⚙). */
  deviceUpdate: string | null
  /** Cliente de escritorio con kywai Cloud: lo último que se supo de la app de este equipo (null = aún sin mirar). */
  deviceInfo: DeviceUpdateInfo | null
  /** Cliente con kywai Cloud: la versión que tiene el espacio ahora (null = aún sin mirar). */
  cloudVersion: string | null
  /** Tu espacio dentro de la app 2.0: cómo va la descarga e instalación de la app de este equipo (null = no hay ninguna). */
  equipoInstalando: EquipoInstalando | null
  /** El diálogo de Actualizaciones está abierto: el aviso de la esquina no sale a la vez. */
  dialogoActualizar: boolean
  /** Se pidió reiniciar la app: se muestra «Reiniciando…» hasta que vuelva. */
  restarting: boolean
  /** Registro de consumo por petición (runId → uso), para el panel de consumo y el resumen de cada plan. */
  usageRuns: Record<string, UsageRun>
  /** «Uso y modelos»: qué parte está abierta; null = cerrada. */
  modelosOpen: 'uso' | 'coste' | 'peticiones' | 'locales' | 'proveedores' | 'claves' | null
  /** Si se abrió desde el contador de una petición del chat: «Peticiones» enseña solo esa petición (runId). */
  usageRunId: string | null
  /** La lista de tareas que fallaron: las de hoy (barra de abajo) o todas (Inicio); null = cerrada. */
  fallidasOpen: 'hoy' | 'todas' | null
  /** Panel ⚙ → Cómo rinde cada agente (calidad por agente y dificultad). */
  qualityOpen: boolean
  /** Ventana «Qué sabe cada agente» (fuentes de cada agente y su nota). */
  knowledgeOpen: boolean
  /** Galería de resultados (todo lo que hicieron los agentes, en grande). */
  galleryOpen: boolean
  /** La tienda de habilidades, extensiones, plugins y mods. */
  storeOpen: boolean
  /** Ventana de Ajustes (⚙ → «Ajustes…» o Ctrl+,) abierta en esa pestaña. */
  settingsTab: SettingsTab | null
  /** Ventana del modelo de Hermes («/model» en el chat o su panel en el espacio). */
  hermesModelOpen: boolean
  /** Ventana con lo que hace el agente en una tarea (paso a paso, en directo). */
  trace: TraceView | null
  /** Los últimos pasos de cada tarea en marcha (para la «pantalla en vivo» de la derecha), por id de tarea. */
  liveTrace: Record<string, TraceEntry[]>
  /** Sube cada vez que cambian las conversaciones o los proyectos (la barra lateral vuelve a pedir sus listas). */
  conversationsTick: number
  /** De qué conversación es cada petición en marcha (para que «Detener» de un chat no salga en otro). */
  runConversations: Record<string, string>
  /** Sube cuando una tarea cambia de estado (empieza, acaba, falla): los hilos vuelven a mirar quién trabaja ahora. */
  taskStatusTick: number
  /** Buscador (Ctrl+K) abierto. */
  searchOpen: boolean
  /** Ventana «Historial» (todas las conversaciones) abierta. */
  historyOpen: boolean
  /** Ventana «Amigos» (kywai Cloud) abierta. */
  friendsOpen: boolean
  /** Pestaña «Pizarras» (kywai Cloud) del panel del espacio abierta. */
  pizarrasOpen: boolean
  /** «En vivo» (la pantalla de lo que hace cada agente del chat) abierta en el panel del espacio, junto a 3D, 2D y la música. */
  liveOpen: boolean
  /** Pizarra abierta dentro de esa pestaña (id); null: la lista. */
  pizarraActiva: string | null
  /** Pizarra con el diálogo «Compartir» abierto (también desde el lienzo). */
  pizarraCompartirId: string | null
  /** Hay Pizarras (kywai Cloud): se puede ver la pestaña. */
  pizarrasAvailable: boolean
  /** Ventana «Soporte» (administradores de kywai Cloud) abierta. */
  supportOpen: boolean
  /** Hay Amigos (kywai Cloud): se puede compartir proyectos. */
  friendsAvailable: boolean
  /** Proyecto con la ventana «Compartir con un amigo» abierta. */
  shareProjectId: string | null
  /** Proyecto con «Ajustes del proyecto» abierto. */
  ajustesProyectoId: string | null
  /** Proyecto cuyo panel «Colaboradores en vivo» está abierto. */
  teamLiveProjectId: string | null
  /** Ventana «Importar de otras apps» (⚙, asistente o barra lateral vacía). */
  importOpen: boolean
  /** «Reportar un problema» abierto (ui/settings/ProblemReportDialog.tsx). */
  problemOpen: boolean
  /** La ventana «Ayuda y guía» (HelpDialog). */
  helpOpen: boolean
  /** Texto con el que se abre el buscador (desde el Historial: «Buscar … dentro de los mensajes»). */
  searchSeed: string
  /** Mensaje al que el chat tiene que bajar y resaltar (lo pide el buscador al abrir un resultado). */
  focusMessage: { id: string; terms: string[]; nonce: number } | null
  /** Ventana estrecha: la barra lateral abierta por encima del chat (en ventanas anchas siempre está). */
  drawerOpen: boolean

  // Interfaz
  selection: Selection
  leftTab: LeftTab
  /** Panel de vista previa de archivos (a la derecha del chat), o null si está cerrado. */
  preview: PreviewState | null
  /** El panel ocupa toda la ventana (botón «Ampliar»). */
  previewMaximized: boolean
  reducedEffects: boolean
  spaceExpanded: boolean
  /** Espacio 3D cerrado del todo: el chat ocupa todo y la escena se para (se recuerda en este equipo). */
  spaceHidden: boolean
  /** En pantallas pequeñas: qué vista ocupa la pantalla. */
  mobileView: 'chat' | 'space'
  camera: CameraCommand | null
  /** Chat de al lado: otro chat abierto a la derecha, en lugar del espacio 3D (se recuerda en este equipo). */
  splitChat: ChatRef | null
  /** Pestaña «Navegador» abierta a la derecha, en lugar del espacio 3D (y del chat de al lado). */
  browserOpen: boolean
  /** Lo último que contó el navegador de kywai (página, carga, agente que lo usa). */
  browser: BrowserState | null

  applyEvent(e: CoworkEvent): void
  setMode(mode: Mode): void
  resetDemoSlice(): void
  hydrateLive(config: AppConfig, runtimes: AgentRuntime[], quotas: QuotaInfo[]): void
  loadProjectState(state: ProjectState): void
  /**
   * Vuelve a pedir al motor la conversación abierta (mensajes, tareas, entregables). Para cuando un evento no llegó:
   * la conexión de eventos se cortó sin avisar o lo enviado no apareció en el chat (ver Composer y lib/api.ts).
   */
  resyncChat(): Promise<void>
  setProjects(p: ProjectSummary[]): void
  select(s: Selection): void
  setLeftTab(t: LeftTab): void
  /** Abre un entregable en el panel de vista previa (null lo cierra). */
  openViewer(artifactId: string | null): void
  /** Abre archivos en el panel: `items` son los que se recorren con ‹ ›, empezando por `index`. */
  openPreview(items: PreviewItem[], index?: number): void
  closePreview(): void
  setReducedEffects(v: boolean): void
  setSpaceExpanded(v: boolean): void
  setSpaceHidden(v: boolean): void
  setMobileView(v: 'chat' | 'space'): void
  /** Abre otro chat al lado (null lo cierra y vuelve el espacio 3D). */
  setSplitChat(ref: ChatRef | null): void
  setBrowserOpen(open: boolean): void
  cameraCommand(c: CameraInput): void
  openSetup(open: boolean): void
  /** Abre (o cierra con null) la ventana de lo que hace el agente en una tarea. */
  openTrace(taskId: string | null): void
  /** Pone al día lo reciente de una tarea con su registro guardado (lo que llegó por eventos antes manda). */
  seedLiveTrace(taskId: string, list: TraceEntry[]): void
}

export interface TraceView {
  taskId: string
  entries: TraceEntry[]
  loading: boolean
}

const MAX_TRACE = 800

/** Añade o actualiza (mismo id) un paso del registro. */
function mergeTrace(entries: TraceEntry[], e: TraceEntry): TraceEntry[] {
  const i = entries.findIndex((x) => x.id === e.id)
  if (i !== -1) return entries.map((x, j) => (j === i ? e : x))
  const next = [...entries, e]
  return next.length > MAX_TRACE ? next.slice(-MAX_TRACE) : next
}

/** Pasos que se guardan por tarea para la pantalla en vivo, y tareas que se recuerdan a la vez. */
const LIVE_STEPS = 30
const LIVE_TASKS = 12

/** Añade un paso (o actualiza el del mismo id) a lo reciente de su tarea; las tareas más viejas se sueltan. */
export function pushLiveTrace(all: Record<string, TraceEntry[]>, taskId: string, e: TraceEntry): Record<string, TraceEntry[]> {
  const list = mergeTrace(all[taskId] ?? [], e)
  const next = { ...all, [taskId]: list.length > LIVE_STEPS ? list.slice(-LIVE_STEPS) : list }
  const ids = Object.keys(next)
  if (ids.length > LIVE_TASKS) {
    const last = (id: string): number => next[id]!.at(-1)?.ts ?? 0
    ids.sort((a, b) => last(a) - last(b))
    for (const id of ids.slice(0, ids.length - LIVE_TASKS)) delete next[id]
  }
  return next
}

export function emptySlice(config: AppConfig, offlineReason?: string): DataSlice {
  const agents: Record<AgentId, AgentConfig> = {}
  const runtimes: Record<AgentId, AgentRuntime> = {}
  for (const a of config.agents) {
    if (!a.enabled) continue
    agents[a.id] = a
    runtimes[a.id] = offlineReason
      ? { agentId: a.id, activity: 'offline', reason: offlineReason, location: 'station' }
      : { agentId: a.id, activity: 'idle', location: 'station' }
  }
  return {
    agents,
    agentOrder: Object.keys(agents),
    runtimes,
    tasks: {},
    messages: [],
    artifacts: {},
    attachments: [],
    transfers: [],
    quotas: [],
    activeRunId: null,
    activeRunIds: [],
    memory: [],
    instructions: '',
    leanCode: false,
    adhdMode: true,
    restateMode: true,
    privateNotes: false,
    routines: [],
    calendario: [],
    project: null,
    conversation: null
  }
}

const MAX_TRANSFERS = 40
// Con el altavoz del chat activado (kywai lee las respuestas con una voz de verdad), los agentes no balbucean.
const eventAudio = createEventAudio(playSfx, (who, text, error) =>
  useReadAloud.getState().on && canReadAloud() ? null : playVoice(who.id, voiceProfile(who.provider, who.becario), text, { error })
)
const seen = new Set<string>()
const seenOrder: string[] = []

function markSeen(id: string): boolean {
  if (seen.has(id)) return false
  seen.add(id)
  seenOrder.push(id)
  if (seenOrder.length > 5000) seen.delete(seenOrder.shift()!)
  return true
}

/** Aplica un evento a un slice y devuelve el slice nuevo (inmutable). */
function reduce(d: DataSlice, e: CoworkEvent): DataSlice {
  switch (e.kind) {
    case 'agent.runtime':
      return { ...d, runtimes: { ...d.runtimes, [e.runtime.agentId]: e.runtime } }
    case 'agent.spawned': {
      const order = d.agentOrder.includes(e.agent.id) ? d.agentOrder : [...d.agentOrder, e.agent.id]
      return {
        ...d,
        agents: { ...d.agents, [e.agent.id]: e.agent },
        agentOrder: order,
        runtimes: {
          ...d.runtimes,
          [e.agent.id]: d.runtimes[e.agent.id] ?? { agentId: e.agent.id, activity: 'idle', location: 'station' }
        }
      }
    }
    case 'agent.removed': {
      const agents = { ...d.agents }
      const runtimes = { ...d.runtimes }
      delete agents[e.agentId]
      delete runtimes[e.agentId]
      return { ...d, agents, runtimes, agentOrder: d.agentOrder.filter((id) => id !== e.agentId) }
    }
    case 'agent.moved': {
      const rt = d.runtimes[e.agentId]
      if (!rt) return d
      return { ...d, runtimes: { ...d.runtimes, [e.agentId]: { ...rt, location: e.to } } }
    }
    case 'task.upsert':
      return { ...d, tasks: { ...d.tasks, [e.task.id]: e.task } }
    case 'task.completed':
      return d
    case 'transfer.started': {
      const transfers = [...d.transfers, e.transfer]
      if (transfers.length > MAX_TRANSFERS) transfers.splice(0, transfers.length - MAX_TRANSFERS)
      return { ...d, transfers }
    }
    case 'message.upsert':
    case 'conversation.message': {
      return { ...d, messages: upsertChatMessage(d.messages, e.message) }
    }
    case 'message.delta': {
      const messages = d.messages.map((m) => (m.id === e.messageId ? { ...m, text: m.text + e.text } : m))
      return { ...d, messages }
    }
    case 'artifact.created':
      return { ...d, artifacts: { ...d.artifacts, [e.artifact.id]: e.artifact } }
    case 'files.deleted': {
      // Clic derecho → Eliminar: fuera de Archivos y Resultados (un adjunto, también de su mensaje).
      const artifacts = { ...d.artifacts }
      for (const id of e.artifactIds) delete artifacts[id]
      if (!e.attachmentIds.length) return { ...d, artifacts }
      const gone = (a: { id: string }): boolean => e.attachmentIds.includes(a.id)
      const attachments = d.attachments.filter((a) => !gone(a))
      const messages = d.messages.map((m) => (m.attachments?.some(gone) ? { ...m, attachments: m.attachments.filter((a) => !gone(a)) } : m))
      return { ...d, artifacts, attachments, messages }
    }
    case 'quota.update':
      return { ...d, quotas: e.quotas }
    case 'run.started': {
      const activeRunIds = d.activeRunIds.includes(e.runId) ? d.activeRunIds : [...d.activeRunIds, e.runId]
      return { ...d, activeRunId: e.runId, activeRunIds }
    }
    case 'run.finished': {
      // Si sigue otra petición en marcha, «Detener» sigue a la vista para ella.
      const activeRunIds = d.activeRunIds.filter((id) => id !== e.runId)
      return { ...d, activeRunIds, activeRunId: activeRunIds[activeRunIds.length - 1] ?? null }
    }
    case 'memory.updated':
      return { ...d, memory: e.memory, instructions: e.instructions, leanCode: e.leanCode === true, adhdMode: e.adhdMode !== false, restateMode: e.restateMode !== false, privateNotes: e.privateNotes === true }
    case 'routines.updated':
      return { ...d, routines: e.routines }
    case 'calendario.updated':
      return { ...d, calendario: e.notas }
    case 'messages.replaced': {
      // Editaste un mensaje tuyo o cambiaste de versión (‹ ›): fuera esa parte del chat y, si la hay, entra la otra.
      if (e.conversationId && d.conversation && e.conversationId !== d.conversation.id) return d
      const gone = new Set(e.messageIds)
      const tasks = { ...d.tasks }
      for (const id of e.taskIds) delete tasks[id]
      for (const t of e.tasks ?? []) tasks[t.id] = t
      return { ...d, messages: [...d.messages.filter((m) => !gone.has(m.id)), ...(e.messages ?? [])], tasks }
    }
    case 'chat.cleared': {
      // Conversación nueva: fuera los mensajes y las tareas terminadas (las pendientes se quedan).
      const tasks: Record<string, Task> = {}
      for (const t of Object.values(d.tasks)) if (t.status !== 'done' && t.status !== 'failed' && t.status !== 'cancelled') tasks[t.id] = t
      return { ...d, messages: [], tasks }
    }
    case 'local.pull':
    case 'bridge.device':
    case 'setup.log':
    case 'update.log':
    case 'update.pending':
    case 'config.updated':
    case 'usage.run':
    case 'task.trace':
    case 'project.deleted':
    case 'projects.updated':
    case 'inbox.updated':
    case 'conversations.updated':
    case 'templates.updated':
    case 'board.updated':
    case 'browser.state':
    case 'mod.created':
    case 'googleCalendario.updated':
    case 'grabaciones.updated':
    case 'voces.updated':
    case 'nia.updated':
    case 'aFondo.updated':
    case 'prs.updated':
      return d
  }
}

/** Proyecto al que pertenece un evento (los de agentes y cuotas son de todo el equipo). */
function eventProject(e: CoworkEvent): string | undefined {
  switch (e.kind) {
    case 'message.upsert':
      return e.message.projectId
    case 'task.upsert':
      return e.task.projectId
    case 'artifact.created':
      return e.artifact.projectId
    case 'conversation.message':
    case 'run.started':
    case 'run.finished':
    case 'files.deleted':
    case 'messages.replaced':
    case 'chat.cleared':
    case 'memory.updated':
    case 'routines.updated':
    case 'calendario.updated':
      return e.projectId
    default:
      return undefined
  }
}

const LAST_PROJECT_KEY = 'aicowork.lastProject'

/** Último proyecto abierto (para volver a él al arrancar). */
export function lastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY)
  } catch {
    return null
  }
}

function rememberProject(id: string): void {
  try {
    localStorage.setItem(LAST_PROJECT_KEY, id)
  } catch {
    // Sin almacenamiento: se abrirá el más reciente.
  }
}

const prefersReduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const REDUCED_KEY = 'aicowork.reducedEffects'

/** «Reducir efectos ambientales»: lo que elegiste en Ajustes; si nunca lo tocaste, lo que pida el sistema. */
function readReducedEffects(): boolean {
  try {
    const v = localStorage.getItem(REDUCED_KEY)
    if (v === '1' || v === '0') return v === '1'
  } catch {
    // Sin almacenamiento: como el sistema.
  }
  return !!prefersReduced
}

function saveReducedEffects(on: boolean): void {
  try {
    localStorage.setItem(REDUCED_KEY, on ? '1' : '0')
  } catch {
    // Sigue en memoria.
  }
}

/** Último estado visto de cada tarea (para subir `taskStatusTick` solo cuando cambia, no con cada paso). */
const taskStatusSeen = new Map<string, string>()

export const useCowork = create<CoworkState>((set, get) => ({
  mode: api ? 'live' : 'demo',
  hasBackend: !!api,
  config: DEFAULT_CONFIG,
  live: emptySlice(DEFAULT_CONFIG, api ? undefined : t('Sin motor de agentes')),
  demo: emptySlice(DEFAULT_CONFIG),
  projects: [],
  localPull: null,
  deviceSwitch: null,
  inbox: [],
  templates: [],
  boards: {},
  configLoaded: false,
  setupOpen: false,
  setupLog: [],
  updateLog: [],
  updatePending: null,
  deviceUpdate: null,
  deviceInfo: null,
  cloudVersion: null,
  equipoInstalando: null,
  dialogoActualizar: false,
  restarting: false,
  usageRuns: {},
  modelosOpen: null,
  usageRunId: null,
  fallidasOpen: null,
  qualityOpen: false,
  knowledgeOpen: false,
  galleryOpen: false,
  storeOpen: false,
  settingsTab: null,
  hermesModelOpen: false,
  trace: null,
  liveTrace: {},
  conversationsTick: 0,
  runConversations: {},
  taskStatusTick: 0,
  searchOpen: false,
  historyOpen: false,
  friendsOpen: false,
  pizarrasOpen: false,
  liveOpen: false,
  pizarraActiva: null,
  pizarraCompartirId: null,
  pizarrasAvailable: false,
  supportOpen: false,
  friendsAvailable: false,
  shareProjectId: null,
  ajustesProyectoId: null,
  teamLiveProjectId: null,
  importOpen: false,
  problemOpen: false,
  helpOpen: false,
  searchSeed: '',
  focusMessage: null,
  drawerOpen: false,

  selection: null,
  leftTab: 'chat',
  preview: null,
  previewMaximized: false,
  reducedEffects: readReducedEffects(),
  spaceExpanded: false,
  spaceHidden: readSpaceHidden(),
  mobileView: 'chat',
  camera: null,
  splitChat: boundChat ? null : readSplitChat(),
  browserOpen: false,
  browser: null,

  applyEvent(e) {
    if (!markSeen(e.id)) return
    if (e.kind === 'task.upsert' && taskStatusSeen.get(e.task.id) !== e.task.status) {
      taskStatusSeen.set(e.task.id, e.task.status)
      if (taskStatusSeen.size > 2000) taskStatusSeen.delete(taskStatusSeen.keys().next().value!)
      set((s) => ({ taskStatusTick: s.taskStatusTick + 1 }))
    }
    if (e.kind === 'local.pull') {
      set({ localPull: e.pull })
      return
    }
    if (e.kind === 'bridge.device') {
      set({ deviceSwitch: e.change })
      return
    }
    if (e.kind === 'inbox.updated') {
      set({ inbox: e.items.map((i) => localizeInbox(i, lang())) })
      return
    }
    if (e.kind === 'mod.created') {
      // «/extension»: el mod recién hecho se abre en la pestaña «Mods» del proyecto en el que se pidió.
      if (get().live.project?.id === e.projectId) {
        requestModPanel(e.name, e.panel)
        if (e.panel) set({ leftTab: 'mods' })
      } else if (typeof window !== 'undefined') {
        // En otro proyecto o en otro dispositivo: sin abrir nada, pero sus sonidos y temas ya valen.
        window.dispatchEvent(new Event(MODS_CHANGED))
      }
      return
    }
    if (e.kind === 'projects.updated') {
      // Llegó la copia de un proyecto compartido, o cambió cómo se comparte uno: se vuelve a pedir la lista.
      const a = api
      if (a && !e.demo) {
        void a.listProjects().then((list) => {
          set({ projects: list })
          const open = get().live.project
          const fresh = open && list.find((p) => p.id === open.id)
          if (fresh) set((st) => ({ live: { ...st.live, project: fresh } }))
        }, () => undefined)
      }
      return
    }
    if (e.kind === 'project.deleted') {
      set((s) => ({ projects: s.projects.filter((p) => p.id !== e.projectId) }))
      // Era el proyecto abierto (aquí o desde otro dispositivo): se pasa al más reciente que quede.
      const a = api
      if (get().live.project?.id === e.projectId && a) {
        set({ trace: null, selection: null })
        void (async () => {
          const list = await a.listProjects()
          set({ projects: list })
          if (list[0]) get().loadProjectState(await a.loadProject(list[0].id))
        })().catch((err) => console.error('[cowork] no se pudo abrir otro proyecto', err))
      }
      return
    }
    if (e.kind === 'browser.state') {
      // Un agente empieza a usarlo: se abre la pestaña para que veas lo que hace (no en el chat de al lado).
      const { reveal, ...state } = e.state
      set(reveal && !boundChat ? { browser: state, browserOpen: true, splitChat: null, spaceExpanded: false } : { browser: state })
      return
    }
    if (e.kind === 'conversations.updated') {
      set((s) => ({ conversationsTick: s.conversationsTick + 1 }))
      return
    }
    // Chat de al lado o ventana suelta: enseña siempre su conversación, aunque el chat principal cambie de una a otra.
    if (boundChat && e.kind === 'chat.cleared') {
      const a = api
      const cur = get().live
      if (a && !e.demo && cur.project?.id === e.projectId && cur.conversation) {
        void a.getConversation(e.projectId, cur.conversation.id).then((st) => get().live.project?.id === e.projectId && get().loadProjectState(st), () => undefined)
      }
      set((s) => ({ conversationsTick: s.conversationsTick + 1 }))
      return
    }
    if (e.kind === 'chat.cleared' && !e.demo && e.conversationId) {
      // Se cambió de conversación (aquí o en otro dispositivo): si es el proyecto abierto, se carga la que quedó abierta.
      const a = api
      const cur = get().live
      if (a && cur.project?.id === e.projectId && cur.conversation?.id !== e.conversationId) {
        // Si mientras llegaba elegiste otro proyecto, no te saca de él.
        void a.loadProject(e.projectId).then((st) => get().live.project?.id === e.projectId && get().loadProjectState(st), () => undefined)
      }
      set((s) => ({ conversationsTick: s.conversationsTick + 1 }))
      return
    }
    if (e.kind === 'task.trace') {
      set((st) => ({ liveTrace: pushLiveTrace(st.liveTrace, e.taskId, e.entry) }))
      const tr = get().trace
      if (tr && tr.taskId === e.taskId) set({ trace: { ...tr, entries: mergeTrace(tr.entries, e.entry) } })
      return
    }
    if (e.kind === 'usage.run') {
      set((s) => ({ usageRuns: { ...s.usageRuns, [e.run.runId]: e.run } }))
      return
    }
    if (e.kind === 'update.log') {
      set((s) => ({ updateLog: [...s.updateLog, e.line].slice(-300) }))
      return
    }
    if (e.kind === 'update.pending') {
      set({ updatePending: e.update })
      return
    }
    if (e.kind === 'setup.log') {
      set((s) => ({ setupLog: [...s.setupLog, { toolId: e.toolId, line: e.line }].slice(-400) }))
      return
    }
    if (e.kind === 'board.updated') {
      if (!e.demo) set((st) => ({ boards: { ...st.boards, [e.board.projectId]: e.board } }))
      return
    }
    if (e.kind === 'templates.updated') {
      if (!e.demo) set({ templates: e.templates })
      return
    }
    if (e.kind === 'config.updated') {
      // Nueva configuración (modelo local cambiado, agentes activados o desactivados…).
      set((s) => {
        const agents: Record<AgentId, AgentConfig> = {}
        const runtimes = { ...s.live.runtimes }
        for (const a of e.config.agents) {
          if (!a.enabled) continue
          agents[a.id] = a
          runtimes[a.id] ??= { agentId: a.id, activity: 'idle', location: 'station' }
        }
        for (const a of Object.values(s.live.agents)) if (a.isSubagent) agents[a.id] = a
        const kept = s.live.agentOrder.filter((id) => agents[id])
        const agentOrder = [...kept, ...Object.keys(agents).filter((id) => !kept.includes(id))]
        return { config: e.config, live: { ...s.live, agents, runtimes, agentOrder } }
      })
      return
    }
    // La barra lateral marca qué proyectos están trabajando: se refresca al empezar y acabar cada petición.
    if ((e.kind === 'run.started' || e.kind === 'run.finished') && !e.demo) set((s) => ({ conversationsTick: s.conversationsTick + 1 }))
    // Se apunta de qué conversación es cada petición, sea o no la que tienes abierta (27 dic 2026: con un hilo
    // trabajando, «Detener» salía también en el chat principal).
    if (e.kind === 'run.started' && !e.demo && e.conversationId) {
      const cid = e.conversationId
      set((s) => ({ runConversations: { ...s.runConversations, [e.runId]: cid } }))
    }
    if (e.kind === 'run.finished' && !e.demo) {
      const id = e.runId
      set((s) => {
        if (!(id in s.runConversations)) return {}
        const { [id]: _gone, ...rest } = s.runConversations
        return { runConversations: rest }
      })
    }
    // Con varios proyectos, lo que pasa en otro (que puede seguir trabajando) no entra en el que estás viendo.
    const open = get().live.project?.id
    const pid = eventProject(e)
    if (!e.demo && open && pid && pid !== open) return
    // Una petición de otra conversación de este proyecto (sigue en segundo plano): su «Detener» no va en esta.
    const conv = get().live.conversation?.id
    if (e.kind === 'run.started' && !e.demo && e.conversationId && conv && e.conversationId !== conv) return
    // Mensajes de otra conversación del proyecto: los ve el chat (de al lado o en otra ventana) que la tiene abierta.
    if ((e.kind === 'message.upsert' || e.kind === 'conversation.message') && !e.demo && e.conversationId && conv && e.conversationId !== conv) return
    if (e.kind === 'conversation.message' && (e.demo || !conv)) return
    const target = e.demo ? 'demo' : 'live'
    const previous = get()[target]
    set((s) => ({ [target]: reduce(s[target], e) }) as Partial<CoworkState>)
    if ((get().mode === 'demo') === !!e.demo) {
      // El chat de al lado y las ventanas sueltas solo ponen voz a los mensajes de su conversación: los sonidos del
      // equipo (tareas, agentes) ya suenan en la ventana principal y no se oyen dos veces.
      if (!boundChat) eventAudio.handle(e, previous)
      else if (e.kind === 'message.upsert' || e.kind === 'conversation.message') eventAudio.handle({ ...e, kind: 'message.upsert' }, previous)
      // El altavoz del chat: se lee lo que te dice el coordinador al llegar y, al terminar una petición, el resultado
      // con el que acaba (solo lo del chat de esta ventana; los pasos de las tareas, no).
      // En una conversación por voz («Hablar con kywai»), no lee el altavoz: lo lee la llamada.
      if (liveActive()) {
        if (e.kind === 'message.upsert' || e.kind === 'conversation.message') liveArrived(e.message, previous.messages)
        else if (e.kind === 'run.finished') liveFinished(get()[target].messages, e.runId)
      } else if (e.kind === 'message.upsert' || e.kind === 'conversation.message') readArrived(e.message, previous.messages)
      else if (e.kind === 'run.finished') readFinalAnswer(get()[target].messages, e.runId)
      sceneBus.emit(e)
    }
  },

  setMode(mode) {
    if (mode === get().mode) return
    set({ mode, selection: null, preview: null, previewMaximized: false })
  },

  resetDemoSlice() {
    eventAudio.resetDemo()
    set((s) => ({ demo: emptySlice(s.config), selection: null }))
  },

  hydrateLive(config, runtimes, quotas) {
    const slice = emptySlice(config)
    for (const r of runtimes) if (slice.agents[r.agentId]) slice.runtimes[r.agentId] = r
    slice.quotas = quotas
    set((s) => ({
      config,
      configLoaded: true,
      live: { ...slice, messages: s.live.messages, tasks: s.live.tasks, artifacts: s.live.artifacts, project: s.live.project },
      demo: emptySlice(config)
    }))
  },

  loadProjectState(state) {
    const previousProjectId = get().live.project?.id
    if (previousProjectId !== state.project.id || get().live.conversation?.id !== state.conversation?.id) settleReveals()
    const tasks: Record<string, Task> = {}
    for (const t of state.tasks) tasks[t.id] = t
    const artifacts: Record<string, Artifact> = {}
    for (const a of state.artifacts) artifacts[a.id] = a
    const loadedRuns = state.activeRunIds ?? (state.activeRunId ? [state.activeRunId] : [])
    const loadedConv = state.conversation?.id
    set((s) => ({
      // Las peticiones que trae una conversación son suyas (kywai solo manda las de la conversación que abre).
      ...(loadedConv && loadedRuns.some((id) => !s.runConversations[id]) ? { runConversations: { ...Object.fromEntries(loadedRuns.map((id) => [id, loadedConv])), ...s.runConversations } } : {}),
      live: {
        ...s.live,
        project: state.project,
        messages: state.messages,
        tasks,
        artifacts,
        attachments: state.attachments,
        transfers: [],
        activeRunId: state.activeRunId ?? null,
        activeRunIds: loadedRuns,
        memory: state.memory ?? [],
        instructions: state.instructions ?? '',
        leanCode: state.leanCode === true,
        adhdMode: state.adhdMode !== false,
        restateMode: state.restateMode !== false,
        privateNotes: state.privateNotes === true,
        routines: state.routines ?? [],
        calendario: state.calendario ?? [],
        conversation: state.conversation ?? null
      },
      conversationsTick: s.conversationsTick + 1,
      // Otro proyecto: el archivo que se estaba viendo ya no es de este.
      ...(s.preview && s.preview.items[s.preview.index]?.projectId !== state.project.id ? { preview: null, previewMaximized: false } : {})
    }))
    // Un chat suelto o el de al lado no cambia el proyecto con el que arranca la ventana principal.
    if (!boundChat) rememberProject(state.project.id)
    // La zona horaria de quien usa la app: con ella el chat y los agentes entienden «el jueves a las 10» (calendario).
    if (get().mode === 'live') {
      try {
        const zona = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (zona && state.calendarioZona !== zona) void api?.guardarZonaCalendario?.(state.project.id, zona)?.catch?.(() => undefined)
      } catch {
        /* sin Intl */
      }
    }
    if (get().mode === 'live' && previousProjectId && previousProjectId !== state.project.id) playSfx('click')
  },

  async resyncChat() {
    const a = api
    const cur = get().live
    if (!a || !cur.project) return
    const pid = cur.project.id
    try {
      // El chat de al lado o una ventana suelta siguen con su conversación; el principal, con la abierta en el motor
      // (allí fue lo que enviaste, aunque esta ventana se hubiera quedado mirando otra).
      const state = boundChat && cur.conversation ? await a.getConversation(pid, cur.conversation.id) : await a.loadProject(pid)
      // Mientras tanto se cambió de proyecto: no se pisa el que se está viendo ahora.
      if (get().live.project?.id !== pid) return
      get().loadProjectState(state)
    } catch {
      // Sin conexión ahora: la próxima reconexión vuelve a intentarlo.
    }
  },

  setProjects(projects) {
    set({ projects })
  },
  openSetup(setupOpen) {
    set({ setupOpen })
  },
  select(selection) {
    set({ selection })
  },
  setLeftTab(leftTab) {
    set({ leftTab })
  },
  openViewer(artifactId) {
    const a = artifactId ? get()[get().mode].artifacts[artifactId] : undefined
    if (!a) return set({ preview: null, previewMaximized: false })
    const busy = !boundChat && (!!get().splitChat || get().browserOpen)
    set({ preview: { items: [fromArtifact(a)], index: 0 }, ...(busy ? { previewMaximized: true } : {}) })
  },
  openPreview(items, index = 0) {
    if (items.length === 0) return
    // Sale en la columna del espacio 3D; si esa columna la ocupa otro chat o el navegador, en grande y delante.
    const busy = !boundChat && (!!get().splitChat || get().browserOpen)
    set({ preview: { items, index: Math.max(0, Math.min(index, items.length - 1)) }, ...(busy ? { previewMaximized: true } : {}) })
  },
  closePreview() {
    set({ preview: null, previewMaximized: false })
  },
  setReducedEffects(reducedEffects) {
    saveReducedEffects(reducedEffects)
    set({ reducedEffects })
  },
  setSpaceExpanded(spaceExpanded) {
    // Ampliar el 3D lo vuelve a mostrar si estaba cerrado.
    if (spaceExpanded && get().spaceHidden) saveSpaceHidden(false)
    set(spaceExpanded ? { spaceExpanded, spaceHidden: false } : { spaceExpanded })
  },
  setSpaceHidden(spaceHidden) {
    saveSpaceHidden(spaceHidden)
    set(spaceHidden ? { spaceHidden, spaceExpanded: false } : { spaceHidden })
  },
  setMobileView(mobileView) {
    set({ mobileView })
  },
  setSplitChat(splitChat) {
    saveSplitChat(splitChat)
    // Al abrir uno al lado, el 3D cerrado o ampliado deja sitio: el chat de al lado ocupa su lugar.
    set(splitChat ? { splitChat, spaceExpanded: false, browserOpen: false } : { splitChat })
  },
  setBrowserOpen(browserOpen) {
    if (browserOpen) saveSplitChat(null)
    set(browserOpen ? { browserOpen, splitChat: null, spaceExpanded: false } : { browserOpen })
  },
  cameraCommand(c) {
    set({ camera: { ...c, nonce: performance.now() } as CameraCommand })
  },
  seedLiveTrace(taskId, list) {
    set((st) => {
      let entries = list.slice(-LIVE_STEPS)
      for (const e of st.liveTrace[taskId] ?? []) entries = mergeTrace(entries, e)
      return { liveTrace: { ...st.liveTrace, [taskId]: entries.slice(-LIVE_STEPS) } }
    })
  },
  openTrace(taskId) {
    if (!taskId) {
      set({ trace: null })
      return
    }
    const live = !!api && get().mode === 'live'
    set({ trace: { taskId, entries: [], loading: live } })
    if (!live || !api) return
    api.getTaskTrace(taskId).then(
      (list) =>
        set((st) => {
          if (st.trace?.taskId !== taskId) return {}
          // Lo que llegó por eventos mientras tanto es igual o más reciente.
          let entries = list
          for (const e of st.trace.entries) entries = mergeTrace(entries, e)
          return { trace: { taskId, entries, loading: false } }
        }),
      () => set((st) => (st.trace?.taskId === taskId ? { trace: { ...st.trace, loading: false } } : {}))
    )
  }
}))

const conversationOnlyCache = new WeakMap<DataSlice, DataSlice>()
const boardConversationOnlyCache = new WeakMap<DataSlice, WeakMap<Board, Board>>()

/** Solo las vistas dentro del proveedor filtran; la oficina y el chat conservan todo el proyecto. */
export const ConversationScope = createContext<boolean>(false)

export function conversationOnly(d: DataSlice): DataSlice {
  const cached = conversationOnlyCache.get(d)
  if (cached) return cached
  const runIds = new Set<string>()
  const taskIds = new Set<string>()
  const artifactIds = new Set<string>()
  for (const m of d.messages) {
    if (m.runId) runIds.add(m.runId)
    for (const tid of (m.taskIds ?? [])) taskIds.add(tid)
    for (const aid of m.artifactIds ?? []) artifactIds.add(aid)
  }
  const tasks: Record<string, Task> = {}
  for (const [id, t] of Object.entries(d.tasks)) {
    if (runIds.has(t.runId) || taskIds.has(t.id)) tasks[id] = t
  }
  const artifacts: Record<string, Artifact> = {}
  for (const [id, a] of Object.entries(d.artifacts)) {
    if ((a.taskId && Object.hasOwn(tasks, a.taskId)) || artifactIds.has(a.id)) artifacts[id] = a
  }
  const result = { ...d, tasks, artifacts }
  conversationOnlyCache.set(d, result)
  return result
}

/** Selector sobre el slice visible (real o demo). */
export function useData<T>(sel: (d: DataSlice) => T): T {
  const scope = useContext(ConversationScope)
  return useCowork((s) => sel(scope ? conversationOnly(s[s.mode]) : s[s.mode]))
}

function boardConversationOnly(board: Board, d: DataSlice): Board {
  let cache = boardConversationOnlyCache.get(d)
  if (!cache) {
    cache = new WeakMap<Board, Board>()
    boardConversationOnlyCache.set(d, cache)
  }
  const cached = cache.get(board)
  if (cached) return cached
  const runIds = new Set(d.messages.map((m) => m.runId).filter(Boolean))
  // Las del turno de noche se hacen en su propio hilo: se siguen viendo desde donde las dejaste.
  const result = { ...board, cards: board.cards.filter((c) => !c.runId || !!c.conversationId || runIds.has(c.runId)) }
  cache.set(board, result)
  return result
}

/** Tablero del proyecto en el ámbito de la vista; conserva las tarjetas que aún no tienen petición. */
export function useBoard(projectId: string): Board | undefined {
  const scope = useContext(ConversationScope)
  return useCowork((s) => {
    const board = projectId ? s.boards[projectId] : undefined
    return scope && board ? boardConversationOnly(board, s[s.mode]) : board
  })
}

/** Lectura puntual fuera de React (escena, demo). */
export function currentData(): DataSlice {
  const s = useCowork.getState()
  return s[s.mode]
}

/**
 * Mete en la app una configuración que acaba de devolver el servidor (al añadir un agente…), sin esperar a su aviso
 * «config.updated», que en kywai cloud puede tardar o perderse mientras el espacio se actualiza.
 */
export function applyConfig(config: AppConfig): void {
  const now = Date.now()
  useCowork.getState().applyEvent({ id: `local-config-${now}-${Math.random().toString(36).slice(2, 8)}`, ts: now, kind: 'config.updated', config })
}

// La conexión de eventos de la versión web (también la app de escritorio con kywai cloud) volvió tras cortarse: lo
// que pasó mientras tanto no llegó por eventos, así que el chat abierto se pone al día (lib/api.ts lo avisa).
if (typeof window !== 'undefined') window.addEventListener('cowork:resync', () => void useCowork.getState().resyncChat())

/** Las peticiones en marcha de esta conversación: fuera las que se sabe que son de otra (un hilo trabajando). */
export function runsOfConversation(ids: string[], owners: Record<string, string>, conversationId: string | undefined): string[] {
  if (!conversationId) return ids
  return ids.filter((id) => !owners[id] || owners[id] === conversationId)
}

