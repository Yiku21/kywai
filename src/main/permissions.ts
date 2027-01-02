// Permisos que piden los agentes en el modo «Preguntarme antes» (⚙ → Ajustes → Permisos de los agentes).
//
// Lo que un agente no tiene permitido (un comando, instalar algo, usar internet…) no se deniega en silencio: se te
// pregunta en el chat y en «Te necesita» (y en Órbita, con notificación) con tres botones, igual que hace Claude Code
// en su terminal: Denegar, Permitir una vez y Permitir siempre en esta sesión. El agente espera la respuesta.
//
// «Esta sesión» es la de kywai: lo permitido así vale para ese agente en ese proyecto hasta que kywai se reinicie.
// «Permitir siempre en este proyecto» (idea de OpenWorker, 7 dic 2026) lo deja como regla fija: se recuerda tras
// reiniciar, se ve en Ajustes → Agentes y se quita allí. Los límites fijos (autoPermisos.ts) nunca se permiten así.
import { createHash } from 'node:crypto'
import type { PermissionAnswer, PermissionVia } from '@shared/types'
import { renderMsg, tl, tr, type Msg } from '@shared/i18n'
import { addInbox, onInboxAction, resolveInboxWhere } from './inbox'
import { addFixedPermission, allowComputerAlways, getConfig } from './config'
import { logPermission } from './autoPermisos'
import { confirmAgain, mustAskAgain } from './contenidoDeFuera'
import { traceNote } from './taskTrace'

export interface PermissionRequest {
  projectId: string
  runId: string
  taskId: string
  taskTitle: string
  /** Quien la pide (el agente de la tarea; si es un becario, su jefe). */
  agentId: string
  agentName: string
  /** Qué quiere hacer, en pocas palabras («ejecutar un comando»). */
  action: Msg | string
  /** El detalle tal cual (el comando, la web, el archivo, o lo que explicó el agente). */
  detail: string
  /** Lo que recuerda «Permitir siempre en esta sesión» (p. ej. «Bash:npm test» o «full»). */
  key: string
  /** Ofrece también «Permitir siempre», que se recuerda tras reiniciar (solo ver la pantalla y usar el ratón y el teclado). */
  always?: boolean
  /**
   * Límite fijo (autoPermisos.ts): el motivo. Siempre te lo pregunta (ni lo permitido en la sesión ni las reglas fijas
   * lo saltan) y solo ofrece Denegar y Permitir una vez.
   */
  floor?: string
  /**
   * Con qué clave se vuelve a confirmar si en este chat ya se leyó algo de fuera (contenidoDeFuera.ts). Sin poner, la
   * misma `key`; null si no puede hacer daño ni sacar datos, o si la lanza una rutina que aprobaste: lo recordado vale.
   */
  risk?: string | null
  /** Del turno de noche: nadie va a contestar. Lo que habría que confirmar otra vez se deja sin hacer, no se queda esperando. */
  away?: boolean
  /** Es para subir un parche que esperaba tu sí (parchePendiente.ts): un «súbelo» en el chat también lo contesta. */
  subir?: boolean
  /** Lo rellena askPermission: ya lo tenías permitido y se vuelve a preguntar por lo leído ahí (una web, una app…). */
  again?: string
}

interface Pending {
  req: PermissionRequest
  resolve: (a: PermissionAnswer) => void
}

const pending = new Map<string, Pending>()
const allowed = new Set<string>()
let seq = 0

type Listener = (req: PermissionRequest, inboxId: string, state: 'pending' | PermissionAnswer) => void
let listener: Listener | null = null

/** El motor se entera de cada petición y de cada respuesta (para el chat y el estado del agente). */
export function onPermissionChange(fn: Listener): void {
  listener = fn
}

const sessionKey = (projectId: string, agentId: string, key: string): string => `${projectId}|${agentId}|${key}`

/** ¿Ya se le permitió esto a este agente en este proyecto «siempre en esta sesión»? */
export function sessionAllows(projectId: string, agentId: string, key: string): boolean {
  return allowed.has(sessionKey(projectId, agentId, key))
}

/** La clave de una regla fija: el proyecto y lo permitido («Bash:npm test», «WebFetch»…). */
export const fixedKey = (projectId: string, key: string): string => `${projectId}|${key}`

/** ¿Es una regla fija de ese proyecto («Permitir siempre en este proyecto»)? */
export function fixedAllows(projectId: string, key: string): boolean {
  return !!getConfig().permisosFijos?.includes(fixedKey(projectId, key))
}

const isComputerKey = (key: string): boolean => key.startsWith('ordenador:')

/** Lo recordado que ya no vale en este chat por haber leído algo de fuera: de dónde, o null si sigue valiendo. */
function outsideSince(req: PermissionRequest): string | null {
  // Ver la pantalla no cambia nada.
  if (req.risk === null || req.key === 'ordenador:ver') return null
  return mustAskAgain(req.projectId, req.runId, req.agentId, req.risk ?? req.key)
}

/** Lo que recordaste de esto, valga o no todavía. */
function remembered(req: PermissionRequest): { answer: 'session' | 'always'; via?: PermissionVia } | null {
  if (req.floor) return null
  if (req.always && getConfig().computerAlways?.includes(req.key)) return { answer: 'always' }
  if (sessionAllows(req.projectId, req.agentId, req.key)) return { answer: 'session', via: 'sesion' }
  if (!isComputerKey(req.key) && req.key !== 'full' && fixedAllows(req.projectId, req.key)) return { answer: 'always', via: 'fija' }
  return null
}

/** ¿Pasa sin preguntarte por algo que ya permitiste, y que sigue valiendo tras lo leído en este chat? */
export const alreadyAllowed = (req: PermissionRequest): boolean => !!remembered(req) && !outsideSince(req)

/** Por qué se vuelve a preguntar algo que ya estaba permitido. */
export const againReason = (from: string): Msg =>
  tl('Ya lo tenías permitido, pero en este chat se ha leído contenido de fuera ({from}) y esto podría hacer daño o sacar datos. Te lo pregunto una vez más.', { from })

/** Apunta una decisión en el registro de permisos. */
export function logDecision(req: PermissionRequest, allowedNow: boolean, via: PermissionVia, extra: { answer?: string; reason?: string } = {}): void {
  const who: Record<PermissionVia, string> = {
    tu: 'lo decidiste tú',
    sesion: 'permitido antes en esta sesión',
    fija: 'regla fija del proyecto',
    lectura: 'comando de solo lectura',
    revisor: 'revisor automático',
    fin: 'la tarea terminó sin respuesta'
  }
  try {
    traceNote(req.taskId, `Permiso para ${renderMsg(req.action, 'es')}: ${allowedNow ? 'permitido' : 'denegado'} (${who[via]}${extra.reason ? `: ${extra.reason}` : ''})`)
  } catch {
    /* sin registro de tareas (pruebas) */
  }
  logPermission({
    at: Date.now(),
    projectId: req.projectId,
    taskId: req.taskId,
    taskTitle: req.taskTitle,
    agentName: req.agentName,
    action: renderMsg(req.action, 'es'),
    detail: req.detail,
    allowed: allowedNow,
    via,
    ...extra
  })
}

/**
 * Pregunta y espera la respuesta. Si ya estaba permitido en esta sesión, responde al momento sin preguntar. Si la
 * tarea termina o se detiene antes, la respuesta es «deny» (ver dropPermissions).
 */
/** ¿La tarjeta ofrece «Permitir siempre en este proyecto» (regla fija)? Un límite fijo solo se permite una vez. */
export const offersFixed = (req: PermissionRequest): boolean => !req.floor && !isComputerKey(req.key) && req.key !== 'full'

export function askPermission(req: PermissionRequest): Promise<PermissionAnswer> {
  const had = remembered(req)
  if (had) {
    const from = outsideSince(req)
    if (!from) {
      if (had.via) logDecision(req, true, had.via)
      return Promise.resolve(had.answer)
    }
    req.again = from
    if (req.away || getConfig().noEstoy === true) {
      logDecision(req, false, 'fin', { reason: tr('no estabas para confirmarlo otra vez y en este chat se había leído contenido de fuera ({from})', { from }) })
      return Promise.resolve('deny')
    }
  }
  const offerFixed = offersFixed(req)
  const item = addInbox({
    kind: 'permission',
    key: `perm:${req.taskId}:${++seq}`,
    title: tl('{name} pide permiso para {action}', { name: req.agentName, action: req.action }),
    detail: [
      req.detail,
      '',
      ...(req.floor ? [tl('Siempre te lo pregunto a ti: {why}.', { why: req.floor })] : []),
      ...(req.again ? [againReason(req.again)] : []),
      tl('Tarea: «{title}». Espera tu respuesta.', { title: req.taskTitle })
    ],
    projectId: req.projectId,
    runId: req.runId,
    taskId: req.taskId,
    agentId: req.agentId,
    actions: [
      { id: 'perm-deny', label: tl('Denegar') },
      { id: 'perm-once', label: tl('Permitir una vez') },
      ...(req.floor ? [] : [{ id: 'perm-session', label: tl('Permitir siempre en esta sesión') }]),
      ...(req.always && !req.floor ? [{ id: 'perm-always', label: tl('Permitir siempre') }] : []),
      ...(offerFixed ? [{ id: 'perm-always', label: tl('Permitir siempre en este proyecto') }] : [])
    ]
  })
  return new Promise((resolve) => {
    pending.set(item.id, { req, resolve })
    listener?.(req, item.id, 'pending')
  })
}

/** Contesta una petición (los botones del chat y de «Te necesita» acaban aquí). */
export function answerPermission(inboxId: string, answer: PermissionAnswer): string {
  const p = pending.get(inboxId)
  if (!p) throw new Error(tr('Esa petición de permiso ya no espera respuesta'))
  pending.delete(inboxId)
  // Un límite fijo solo se permite una vez.
  if (p.req.floor && answer !== 'deny') answer = 'once'
  const computer = isComputerKey(p.req.key)
  if (answer === 'always' && (computer ? !p.req.always : p.req.key === 'full')) answer = 'session'
  if (answer === 'session' || answer === 'always') confirmAgain(p.req.projectId, p.req.runId, p.req.agentId, p.req.risk ?? p.req.key)
  if (answer === 'session') allowed.add(sessionKey(p.req.projectId, p.req.agentId, p.req.key))
  if (answer === 'always') {
    if (computer) allowComputerAlways(p.req.key)
    else addFixedPermission(fixedKey(p.req.projectId, p.req.key))
  }
  logDecision(p.req, answer !== 'deny', 'tu', { answer, ...(p.req.floor ? { reason: p.req.floor } : {}) })
  p.resolve(answer)
  listener?.(p.req, inboxId, answer)
  return answer === 'deny'
    ? tr('Denegado: {name} sigue sin eso', { name: p.req.agentName })
    : answer === 'once'
      ? tr('Permitido una vez: {name} sigue', { name: p.req.agentName })
      : answer === 'always'
        ? computer
          ? tr('Permitido siempre: kywai no volverá a preguntarlo (se olvida al cambiar los permisos de los agentes)')
          : tr('Permitido siempre en este proyecto: queda como regla fija (se quita en Ajustes → Agentes)')
        : tr('Permitido en esta sesión: {name} no volverá a preguntarlo en este proyecto', { name: p.req.agentName })
}

/** Retira la tarjeta pendiente de una petición concreta (la herramienta que dejó de esperar). La respuesta será «deny». */
export function dropPermissionCard(req: PermissionRequest): void {
  for (const [id, p] of pending) {
    if (p.req !== req) continue
    pending.delete(id)
    resolveInboxWhere((i) => i.id === id, tr('Sin respuesta a tiempo'))
    logDecision(p.req, false, 'fin', { reason: tr('Sin respuesta a tiempo') })
    p.resolve('deny')
    listener?.(p.req, id, 'deny')
  }
}

/** ¿La tarea está parada esperando que contestes un permiso? (entonces su silencio no es un cuelgue). */
export function waitingPermission(taskId: string): boolean {
  for (const p of pending.values()) if (p.req.taskId === taskId) return true
  return false
}

/** El aviso con el que una tarea espera permiso para subir sus cambios, si lo hay. */
export function esperaSubir(taskId: string): string | undefined {
  for (const [id, p] of pending) if (p.req.taskId === taskId && p.req.subir) return id
  return undefined
}

/** La tarea terminó o se detuvo: lo que esperaba respuesta se deniega y su aviso se cierra. */
export function dropPermissions(taskId: string, resolution: string): void {
  for (const [id, p] of [...pending]) {
    if (p.req.taskId !== taskId) continue
    pending.delete(id)
    logDecision(p.req, false, 'fin', { reason: resolution })
    p.resolve('deny')
    listener?.(p.req, id, 'deny')
  }
  resolveInboxWhere((i) => i.kind === 'permission' && i.taskId === taskId, resolution)
}

/** Solo para las pruebas: olvida lo permitido en la sesión. */
export function __clearPermissionsForChecks(): void {
  allowed.clear()
}

onInboxAction('perm-deny', (i) => answerPermission(i.id, 'deny'))
onInboxAction('perm-once', (i) => answerPermission(i.id, 'once'))
onInboxAction('perm-session', (i) => answerPermission(i.id, 'session'))
onInboxAction('perm-always', (i) => answerPermission(i.id, 'always'))

/**
 * Lo que recuerda «Permitir siempre» de un comando: ese comando entero. Antes era solo su primer programa, y permitir
 * `npm test` dejaba pasar `npm test && otra-cosa` sin preguntar. Los largos o de varias líneas, por su huella.
 */
function commandKey(cmd: string): string {
  if (cmd.length <= 300 && !/[\r\n]/.test(cmd)) return cmd
  return `${cmd.slice(0, 80).replace(/\s+/g, ' ')}… (${createHash('sha256').update(cmd).digest('hex')})`
}

/** Lo que pide Claude con --permission-prompt-tool, dicho para una persona. */
export function describeToolRequest(toolName: string, input: Record<string, unknown>): { action: Msg; detail: string; key: string } {
  const s = (v: unknown): string => (typeof v === 'string' ? v : '')
  const cmd = s(input.command).trim()
  switch (toolName) {
    case 'Bash':
    case 'PowerShell': {
      return { action: tl('ejecutar un comando'), detail: clip(cmd || toolName, 1200), key: `${toolName}:${commandKey(cmd)}` }
    }
    case 'WebFetch':
      return { action: tl('abrir una web'), detail: clip(s(input.url), 600), key: 'WebFetch' }
    case 'WebSearch':
      return { action: tl('buscar en internet'), detail: clip(s(input.query), 600), key: 'WebSearch' }
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { action: tl('cambiar un archivo'), detail: clip(s(input.file_path) || s(input.notebook_path), 600), key: `${toolName}:${s(input.file_path) || s(input.notebook_path)}` }
    default: {
      let json = ''
      try {
        json = JSON.stringify(input)
      } catch {
        /* sin detalle */
      }
      return { action: tl('usar la herramienta {tool}', { tool: toolName }), detail: clip(json, 600), key: toolName }
    }
  }
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
