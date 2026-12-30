import { promises as fsp } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import type { CoworkEvent, MemoryKind, MemoryStatus, MobileOnlyEvent, RoutineInput } from '@shared/types'
import type { MobileEventEnvelope } from '@shared/mobile'
import { TEAM_TASK_ACTIONS, type TeamTaskAction } from '@shared/teamTasks'
import { TEAM_NOTE_ACTIONS, TEAM_NOTE_KINDS, type TeamNoteAction, type TeamNoteKind } from '@shared/teamContext'
import { HARDWARE_ID, type DeviceKind, type DeviceRegistry } from './devices'
import { MobileAuth } from './mobileAuth'
import type { PocketBackend } from './pocketBackend'
import { POCKET_ROUTES, PocketApi } from './pocketApi'
import { VOICE_TYPES, body, fields, query, string } from './mobileHttp'
import { MobileError, mobileErrorBody, mobileJson } from './mobileErrors'
import { receiveUpload, sendFile, uploadName } from './mobileFiles'
import { MobileWebSocket, rejectUpgrade } from './mobileWebSocket'
import { orbitaRelease } from './orbitaRelease'
import { UI_THEME_RE } from './config'
import { AguiTranslator, parseAguiInput, sseLine, type AguiEvent } from './agui'
import { deviceBridge, parseEngineReports, type BridgeReply } from './deviceBridge'
import { parseHardware } from '@shared/modelAdvisor'
import { SELF_TOOLS } from '@shared/liveVoice'
import { parsePrograms } from '@shared/programCatalog'

export const MOBILE_PREFIX = '/api/mobile/v1'
/** AG-UI manda todo el historial en cada petición. */
const MAX_AGUI_BODY = 4 * 1024 * 1024
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
const PROJECT_ID = /^[a-z0-9][a-z0-9-]{0,80}$/
const MEMORY_KINDS: readonly string[] = ['decision', 'fact', 'preference', 'pending', 'ruled_out']
const MEMORY_STATUSES: readonly string[] = ['confirmed', 'provisional', 'superseded']

/** Ruta relativa → nombre y métodos admitidos; los parámetros son los grupos de la expresión. */
const ROUTES: Array<[RegExp, string, string[]]> = [
  [/^\/pair$/, 'pair', ['POST']],
  [/^\/device$/, 'device', ['GET']],
  [/^\/device\/revoke$/, 'deviceRevoke', ['POST']],
  [/^\/bridge\/poll$/, 'bridgePoll', ['POST']],
  [/^\/bridge\/reply\/([A-Za-z0-9_-]{6,32})$/, 'bridgeReply', ['POST']],
  [/^\/snapshot$/, 'snapshot', ['GET']],
  [/^\/events$/, 'events', ['GET']],
  [/^\/chat\/messages$/, 'chat', ['POST']],
  [/^\/agui$/, 'agui', ['POST']],
  [/^\/conversations$/, 'conversations', ['POST']],
  [/^\/chats$/, 'chats', ['GET', 'POST']],
  [/^\/chats\/pinned$/, 'pinnedChats', ['GET']],
  [/^\/chats\/all$/, 'allChats', ['GET']],
  [/^\/chats\/([^/]+)\/(open|rename|delete|pin|fork|move)$/, 'chatAction', ['POST']],
  [/^\/search$/, 'search', ['GET']],
  [/^\/music\/search$/, 'musicSearch', ['GET']],
  [/^\/requests\/([^/]+)\/(stop|resume|discard)$/, 'control', ['POST']],
  [/^\/plans\/([^/]+)\/(approve|reject)$/, 'plan', ['POST']],
  [/^\/projects$/, 'projects', ['GET']],
  [/^\/projects\/cards$/, 'projectCards', ['GET']],
  [/^\/team$/, 'teamLive', ['GET']],
  [/^\/team\/board$/, 'teamBoard', ['GET', 'POST']],
  [/^\/team\/context$/, 'teamContext', ['GET', 'POST']],
  [/^\/projects\/([^/]+)\/(rename|pin|delete)$/, 'projectAction', ['POST']],
  [/^\/tasks\/([^/]+)\/trace$/, 'trace', ['GET']],
  [/^\/memory$/, 'memoryAdd', ['POST']],
  [/^\/memory\/([^/]+)$/, 'memoryUpdate', ['POST']],
  [/^\/memory\/([^/]+)\/delete$/, 'memoryDelete', ['POST']],
  [/^\/memory\/([^/]+)\/answer$/, 'memoryAnswer', ['POST']],
  [/^\/instructions$/, 'instructions', ['POST']],
  [/^\/routines$/, 'routines', ['GET', 'POST']],
  [/^\/routines\/([^/]+)\/run$/, 'routineRun', ['POST']],
  [/^\/templates$/, 'templates', ['GET', 'POST']],
  [/^\/templates\/restore$/, 'templatesRestore', ['POST']],
  [/^\/templates\/([^/]+)\/delete$/, 'templateDelete', ['POST']],
  [/^\/templates\/([^/]+)$/, 'templateUpdate', ['POST']],
  [/^\/routines\/([^/]+)\/delete$/, 'routineDelete', ['POST']],
  [/^\/routines\/([^/]+)$/, 'routineUpdate', ['POST']],
  [/^\/messages\/([^/]+)\/routine-proposal\/(create|dismiss)$/, 'routineProposal', ['POST']],
  [/^\/messages\/([^/]+)\/version$/, 'messageVersion', ['POST']],
  [/^\/artifacts\/([^/]+)\/raw$/, 'artifactRaw', ['GET']],
  [/^\/artifacts\/([^/]+)\/delete$/, 'artifactDelete', ['POST']],
  [/^\/attachments\/([^/]+)\/delete$/, 'attachmentDelete', ['POST']],
  [/^\/files$/, 'files', ['GET', 'POST']],
  [/^\/files\/raw$/, 'fileRaw', ['GET']],
  [/^\/settings\/agent-access$/, 'agentAccess', ['POST']],
  [/^\/settings\/plan-approval$/, 'planApproval', ['POST']],
  [/^\/settings\/restate$/, 'restate', ['POST']],
  [/^\/settings\/server-name$/, 'serverName', ['POST']],
  [/^\/settings\/theme$/, 'theme', ['POST']],
  [/^\/usage\/refresh$/, 'usageRefresh', ['POST']],
  [/^\/quality$/, 'quality', ['GET']],
  [/^\/usage\/cost$/, 'usageCost', ['GET']],
  [/^\/inbox$/, 'inbox', ['GET']],
  [/^\/calendar$/, 'calendar', ['GET']],
  [/^\/mods\/panels$/, 'modPanels', ['GET']],
  [/^\/mods\/panel$/, 'modPanel', ['GET']],
  [/^\/inbox\/([^/]+)\/([a-z][a-z0-9-]{0,39})$/, 'inboxAction', ['POST']],
  [/^\/tasks\/([^/]+)\/changes$/, 'taskChanges', ['GET']],
  [/^\/tasks\/([^/]+)\/undo$/, 'taskUndo', ['POST']],
  [/^\/voice\/transcribe$/, 'voice', ['POST']],
  [/^\/voice\/live$/, 'liveVoice', ['GET']],
  [/^\/voice\/live\/ticket$/, 'liveVoiceTicket', ['POST']],
  [/^\/voice\/live\/usage$/, 'liveVoiceUsage', ['POST']],
  [/^\/voice\/live\/transcript$/, 'liveTranscript', ['POST']],
  [/^\/voice\/live\/sample$/, 'liveVoiceSample', ['POST']],
  [/^\/voice\/live\/read$/, 'liveRead', ['POST']],
  [/^\/voice\/live\/tool$/, 'liveVoiceTool', ['POST']],
  [/^\/voice\/read$/, 'readAloud', ['POST']],
  [/^\/app\/android$/, 'orbitaRelease', ['GET']],
  [/^\/app\/android\/apk$/, 'orbitaApk', ['GET']],
  [/^\/hermes\/models$/, 'hermesModels', ['GET']],
  [/^\/hermes\/model$/, 'hermesModel', ['POST']],
  [/^\/agents\/([^/]+)\/reset$/, 'agentReset', ['POST']],
  [/^\/agents\/([^/]+)\/thinking$/, 'agentThinking', ['POST']],
  [/^\/server\/update$/, 'serverUpdate', ['GET', 'POST']],
  [/^\/server\/news$/, 'serverNews', ['GET']],
  ...POCKET_ROUTES
]

/** Lo que se le pasa a Hermes con --provider y -m (como valida el escritorio). */
const HERMES_PROVIDER = /^[\w.\-:]{1,120}$/
const HERMES_MODEL = /^[\w.:\-/@]{1,200}$/

function route(path: string): { name: string; methods: string[]; params: string[] } | null {
  for (const [pattern, name, methods] of ROUTES) {
    const match = pattern.exec(path)
    if (match) return { name, methods, params: match.slice(1) }
  }
  return null
}

/** answers de POST /chat/messages: el mensaje con la tarjeta y una respuesta por pregunta (elegida, escrita u omitida). */
function questionAnswers(input: unknown): { messageId: string; answers: { choice?: number; choices?: number[]; text?: string; skipped?: boolean }[] } {
  const o = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : null
  if (!o || !Array.isArray(o.answers) || o.answers.length > 8) throw new MobileError(400, 'INVALID_INPUT', 'answers debe ser { messageId, answers: [hasta 8 respuestas] }')
  const answers = o.answers.map((a) => {
    const r = a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>) : {}
    const text = typeof r.text === 'string' && r.text.trim() ? r.text.slice(0, 2000) : ''
    // Pregunta de varias: las marcadas (y, si quiere, algo escrito además).
    const choices = Array.isArray(r.choices) ? r.choices.filter((c): c is number => typeof c === 'number' && Number.isInteger(c) && c >= 0 && c < 8).slice(0, 8) : []
    if (choices.length) return { choices, ...(text ? { text } : {}) }
    if (text) return { text }
    if (typeof r.choice === 'number' && Number.isInteger(r.choice) && r.choice >= 0 && r.choice < 8) return { choice: r.choice }
    return { skipped: true }
  })
  return { messageId: id(String(o.messageId ?? ''), 'answers.messageId'), answers }
}

function conversationId(input: unknown): string | null {
  if (input === null) return null
  if (typeof input !== 'string' || !PROJECT_ID.test(input)) throw new MobileError(400, 'INVALID_INPUT', 'conversationId no válido')
  return input
}

/** conversationId obligatorio (no admite null). */
function projectId(input: unknown): string {
  if (input === null) throw new MobileError(400, 'INVALID_INPUT', 'conversationId no válido')
  return conversationId(input)!
}

/** Id de un chat de un proyecto (el mismo formato que admite conversations.ts). */
function chatId(input: string): string {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(input)) throw new MobileError(400, 'INVALID_INPUT', 'chatId no válido')
  return input
}

function id(input: string, name: string): string {
  if (!ID.test(input)) throw new MobileError(400, 'INVALID_INPUT', `${name} no válido`)
  return input
}

const TEMPLATE_OPTIONAL = ['icon', 'command', 'projectId', 'agentId', 'askPlan', 'autoSteps', 'pinned']

/** Los campos de una plantilla con su tipo (el motor comprueba el resto: largos, orden, proyecto…). */
function templateInput(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of ['name', 'prompt', 'icon', 'command'] as const) {
    if (input[k] === undefined) continue
    if (typeof input[k] !== 'string') throw new MobileError(400, 'INVALID_INPUT', `${k} debe ser texto`)
    out[k] = input[k]
  }
  for (const k of ['projectId', 'agentId'] as const) {
    if (input[k] === undefined) continue
    if (input[k] !== null && typeof input[k] !== 'string') throw new MobileError(400, 'INVALID_INPUT', `${k} debe ser texto o null`)
    out[k] = input[k]
  }
  for (const k of ['askPlan', 'autoSteps', 'pinned'] as const) {
    if (input[k] === undefined) continue
    if (typeof input[k] !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', `${k} debe ser true o false`)
    out[k] = input[k]
  }
  return out
}

/** Campos de una rutina tal como llegan (el motor los valida igual que en el escritorio: hora, días, carpeta…). */
function routineInput(input: Record<string, unknown>): Partial<RoutineInput> {
  const out: Partial<RoutineInput> = {}
  if (input.name !== undefined) out.name = string(input.name, 'name', 200)
  if (input.request !== undefined) out.request = string(input.request, 'request', 9000)
  if (input.trigger !== undefined) {
    if (!input.trigger || typeof input.trigger !== 'object' || Array.isArray(input.trigger)) throw new MobileError(400, 'INVALID_INPUT', 'trigger debe ser un objeto')
    out.trigger = input.trigger as RoutineInput['trigger']
  }
  for (const key of ['enabled', 'askApproval', 'allowMain'] as const) {
    if (input[key] === undefined) continue
    if (typeof input[key] !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', `${key} debe ser true o false`)
    out[key] = input[key] as boolean
  }
  return out
}

/** El almacén une espacios, descarta lo que queda con menos de 3 caracteres y recorta a 400. */
function memoryText(input: unknown): string {
  const text = string(input, 'text', 2000)
  if (text.replace(/\s+/g, ' ').trim().length < 3) throw new MobileError(400, 'INVALID_INPUT', 'text debe tener al menos 3 caracteres')
  return text
}

function memoryKind(input: unknown): MemoryKind {
  if (typeof input !== 'string' || !MEMORY_KINDS.includes(input)) throw new MobileError(400, 'INVALID_INPUT', 'kind debe ser decision, fact, preference, pending o ruled_out')
  return input as MemoryKind
}

/** Lo único que puede pedir la llave de una extensión del navegador. */
const BROWSER_ROUTES: ReadonlySet<string> = new Set(['bridgePoll', 'bridgeReply', 'device', 'deviceRevoke'])

/** La instancia comparte listeners HTTP/HTTPS, secuencias y bus del motor, sin copiar el estado de dominio. */
export class MobileApi {
  private readonly auth: MobileAuth
  private sequence = 0
  private readonly clients = new Set<MobileWebSocket>()
  /** Móviles, relojes y kywai pocket conectados ahora mismo. */
  get conectados(): number {
    return this.clients.size + this.pocket.conectados
  }
  /** Dispositivo de cada conexión abierta, para cerrarlas al revocarlo. */
  private readonly clientDevice = new Map<MobileWebSocket, string>()
  private readonly pairingFailures = new Map<string, { count: number; until: number }>()
  /** Las rutas de kywai pocket (pocketApi.ts). */
  private readonly pocket: PocketApi
  private behindProxy = false
  /** Ejecuciones AG-UI abiertas (POST /agui): reciben los eventos del motor tal cual. */
  private readonly aguiListeners = new Set<(event: CoworkEvent) => void>()
  /** threadId de AG-UI que no es una conversación de kywai → la conversación que se creó para él (hasta reiniciar). */
  private readonly aguiThreads = new Map<string, string>()

  constructor(code: string, private readonly serverName: string, private readonly bootId: string, private readonly backend: PocketBackend, signingKey?: Buffer, private readonly devices?: DeviceRegistry) {
    this.auth = new MobileAuth(code, Date.now, signingKey, devices)
    this.pocket = new PocketApi({ backend, auth: this.auth, devices, nube: () => this.behindProxy })
  }

  async handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'http://cowork')
    if (url.pathname !== MOBILE_PREFIX && !url.pathname.startsWith(`${MOBILE_PREFIX}/`)) return false
    try {
      const path = url.pathname.slice(MOBILE_PREFIX.length)
      const caller = path !== '/pair' ? this.auth.authenticate(req) : undefined
      const target = route(path)
      if (!target) throw new MobileError(404, 'NOT_FOUND', 'Endpoint móvil no encontrado')
      if (!target.methods.includes(req.method ?? '')) { res.setHeader('Allow', target.methods.join(', ')); throw new MobileError(405, 'METHOD_NOT_ALLOWED', `Usa ${target.methods.join(' o ')}`) }
      const [param, action] = target.params
      // La llave de la extensión del navegador solo sirve para el puente del navegador y para ver o quitar su propio dispositivo.
      if (caller?.deviceId && this.devices?.get(caller.deviceId)?.kind === 'browser' && !BROWSER_ROUTES.has(target.name)) throw new MobileError(403, 'FORBIDDEN', 'La llave de la extensión del navegador solo sirve para el puente del navegador')
      if (await this.pocket.atiende(target.name, target.params, req, res, url, caller?.deviceId ?? undefined)) return true
      switch (target.name) {
        case 'pair': {
          this.checkPairingRate(req)
          const input = await body(req)
          fields(input, ['deviceName'], ['code', 'pass', 'kind', 'platform', 'hardwareId'])
          const pass = input.pass === undefined ? undefined : string(input.pass, 'pass', 256)
          const code = pass ? '' : string(input.code, 'code', 256)
          const deviceName = string(input.deviceName, 'deviceName', 120).trim()
          const kind = input.kind === undefined ? 'mobile' : input.kind
          if (kind !== 'mobile' && kind !== 'client' && kind !== 'browser') throw new MobileError(400, 'INVALID_INPUT', 'kind debe ser mobile, client o browser')
          const platform = input.platform === undefined ? undefined : string(input.platform, 'platform', 40).trim()
          const hardwareId = input.hardwareId === undefined ? undefined : string(input.hardwareId, 'hardwareId', 64).trim()
          if (hardwareId !== undefined && !HARDWARE_ID.test(hardwareId)) throw new MobileError(400, 'INVALID_INPUT', 'hardwareId no válido')
          let token
          try { token = this.auth.pair(code, deviceName, { kind: kind as DeviceKind, platform, ...(hardwareId ? { hardwareId } : {}), ip: this.address(req), ...(pass ? { pass } : {}) }) } catch (e) { this.recordPairingFailure(req); throw e }
          this.pairingFailures.delete(this.address(req))
          this.pocket.vinculado(platform)
          mobileJson(res, 200, { ...token, serverName: this.serverName })
          break
        }
        case 'device': {
          const device = caller?.deviceId ? this.devices?.get(caller.deviceId) : undefined
          mobileJson(res, 200, { device: device ? { id: device.id, name: device.name, kind: device.kind, ...(device.platform ? { platform: device.platform } : {}), createdAt: device.createdAt, lastSeenAt: device.lastSeenAt } : null,
            // De quién es la cuenta: el Pocket lo enseña en «Cuenta», antes de «Quitar cuenta».
            ...await this.backend.account().then((account) => account ? { account } : {}) })
          break
        }
        case 'deviceRevoke': {
          const input = await body(req)
          fields(input, [])
          if (!caller?.deviceId || !this.devices) throw new MobileError(409, 'LEGACY_DEVICE', 'Este emparejamiento es anterior a la lista de dispositivos: se quita generando un código de acceso nuevo en kywai')
          this.revokeDevice(caller.deviceId)
          mobileJson(res, 200, { revoked: true })
          break
        }
        // Puente con los modelos de un equipo (deviceBridge.ts): solo la app de escritorio, con su llave de dispositivo.
        case 'bridgePoll': {
          const device = caller?.deviceId ? this.devices?.get(caller.deviceId) : undefined
          if (!device || (device.kind !== 'client' && device.kind !== 'browser')) throw new MobileError(403, 'FORBIDDEN', 'Solo la app de escritorio conectada con su llave puede prestar sus modelos')
          const input = await body(req)
          if (device.kind === 'browser') {
            // La extensión del navegador (remoteBrowser.ts): solo dice si deja usar el navegador. No presta modelos.
            // «oauth»: sabe recoger la vuelta de un inicio de sesión de OmniRoute en este navegador (sin la app de escritorio).
            fields(input, [], ['browser', 'engines', 'oauth'])
            const poll = deviceBridge.pollBrowser(device.id, device.name, input.browser === true)
            deviceBridge.setOAuth(device.id, input.oauth === true)
            res.once('close', () => { if (!res.writableEnded) poll.cancel() })
            const job = await poll.job
            if (!res.destroyed) mobileJson(res, 200, { job })
            break
          }
          // «hardware» (lo que tiene el equipo, para recomendar modelo) es opcional: las apps antiguas no lo mandan.
          // «studio» lo mandan las apps de antes del 15 dic 2026 (el estudio de vídeo, ya quitado): se acepta y se ignora.
          // «idleSec» (segundos sin tocar el equipo) decide cuál se usa si prestan varios: el que tienes delante.
          // «programs» (los programas del catálogo que tiene instalados, programCatalog.ts) también es opcional.
          // «computer» (deja que la nube use su ratón y teclado, «Tu ordenador») también es opcional.
          // «oauth» (sabe recoger la vuelta de un inicio de sesión de OmniRoute, oauthCatcher.ts) también.
          fields(input, ['engines'], ['hardware', 'studio', 'idleSec', 'programs', 'computer', 'oauth'])
          const idleSec = typeof input.idleSec === 'number' && Number.isFinite(input.idleSec) && input.idleSec >= 0 ? input.idleSec : undefined
          const poll = deviceBridge.poll(device.id, device.name, parseEngineReports(input.engines), undefined, parseHardware(input.hardware), idleSec)
          deviceBridge.setPrograms(device.id, parsePrograms(input.programs))
          deviceBridge.setComputer(device.id, input.computer === true)
          deviceBridge.setOAuth(device.id, input.oauth === true)
          res.once('close', () => { if (!res.writableEnded) poll.cancel() })
          const job = await poll.job
          if (!res.destroyed) mobileJson(res, 200, { job })
          break
        }
        case 'bridgeReply': {
          if (!caller?.deviceId) throw new MobileError(403, 'FORBIDDEN', 'Se necesita la llave de este dispositivo')
          const input = await body(req, 1024 * 1024)
          fields(input, [], ['status', 'chunk', 'done', 'error', 'alive'])
          const part: BridgeReply = {}
          if (input.status !== undefined) { if (!Number.isInteger(input.status)) throw new MobileError(400, 'INVALID_INPUT', 'status debe ser un número'); part.status = input.status as number }
          if (input.chunk !== undefined) { if (typeof input.chunk !== 'string' || input.chunk.length > 1024 * 1024) throw new MobileError(400, 'INVALID_INPUT', 'chunk debe ser texto'); part.chunk = input.chunk }
          if (input.error !== undefined) part.error = string(input.error, 'error', 2000)
          for (const k of ['done', 'alive'] as const) {
            if (input[k] === undefined) continue
            if (typeof input[k] !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', `${k} debe ser true o false`)
            part[k] = input[k] as boolean
          }
          if (!deviceBridge.reply(caller.deviceId, param, part)) throw new MobileError(410, 'GONE', 'Esa petición ya no existe')
          mobileJson(res, 200, { ok: true })
          break
        }
        case 'snapshot':
          if ([...url.searchParams.keys()].some((key) => key !== 'conversationId') || url.searchParams.getAll('conversationId').length > 1) throw new MobileError(400, 'INVALID_INPUT', 'Consulta no válida')
          mobileJson(res, 200, await this.backend.snapshot(conversationId(url.searchParams.get('conversationId')), this.bootId, () => this.sequence))
          break
        case 'agui':
          await this.agui(req, res)
          break
        case 'events':
          throw new MobileError(426, 'WEBSOCKET_REQUIRED', 'Abre este endpoint con WebSocket y Authorization: Bearer')
        case 'chat': {
          const input = await body(req)
          fields(input, ['conversationId', 'clientMessageId'], ['text', 'attachmentIds', 'artifactIds', 'templateId', 'replyTo', 'editOf', 'answers'])
          const clientMessageId = string(input.clientMessageId, 'clientMessageId', 128)
          if (!ID.test(clientMessageId)) throw new MobileError(400, 'INVALID_INPUT', 'clientMessageId no válido')
          const attachmentIds = input.attachmentIds ?? []
          if (!Array.isArray(attachmentIds) || attachmentIds.length > 20 || attachmentIds.some((a) => typeof a !== 'string' || !ID.test(a))) throw new MobileError(400, 'INVALID_INPUT', 'attachmentIds debe ser una lista de hasta 20 identificadores de adjunto')
          const artifactIds = input.artifactIds ?? []
          if (!Array.isArray(artifactIds) || artifactIds.length > 20 || artifactIds.some((a) => typeof a !== 'string' || !ID.test(a))) throw new MobileError(400, 'INVALID_INPUT', 'artifactIds debe ser una lista de hasta 20 identificadores de resultado')
          const templateId = input.templateId === undefined || input.templateId === null ? undefined : id(String(input.templateId), 'templateId')
          const replyTo = input.replyTo === undefined || input.replyTo === null ? undefined : id(String(input.replyTo), 'replyTo')
          const editOf = input.editOf === undefined || input.editOf === null ? undefined : id(String(input.editOf), 'editOf')
          // Respuestas a la tarjeta de preguntas de un agente: el servidor arma el texto (el que llegue se ignora).
          const answers = input.answers === undefined || input.answers === null ? undefined : questionAnswers(input.answers)
          const text = answers ? (typeof input.text === 'string' ? input.text.slice(0, 50_000) : '') : string(input.text, 'text', 50_000)
          mobileJson(res, 202, await this.backend.send(conversationId(input.conversationId), text, clientMessageId, attachmentIds as string[], templateId, replyTo, artifactIds as string[], editOf, answers))
          break
        }
        case 'conversations': {
          const input = await body(req)
          fields(input, [], ['name'])
          const name = input.name === undefined ? undefined : string(input.name, 'name', 120).trim()
          mobileJson(res, 201, { conversation: await this.backend.createConversation(name) })
          break
        }
        // Chats de un proyecto (las conversaciones retomables de la barra lateral); conversationId es el proyecto.
        case 'chats': {
          if (req.method === 'GET') {
            mobileJson(res, 200, await this.backend.chats(projectId(query(url, ['conversationId'], ['conversationId']).conversationId)))
          } else {
            const input = await body(req)
            fields(input, ['conversationId'])
            mobileJson(res, 200, { conversation: await this.backend.newChat(projectId(input.conversationId)) })
          }
          break
        }
        case 'chatAction': {
          const chat = chatId(param)
          const input = await body(req)
          if (action === 'rename') {
            fields(input, ['conversationId', 'title'])
            mobileJson(res, 200, await this.backend.renameChat(projectId(input.conversationId), chat, string(input.title, 'title', 80)))
          } else if (action === 'pin') {
            fields(input, ['conversationId', 'pinned'])
            if (typeof input.pinned !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'pinned debe ser true o false')
            mobileJson(res, 200, await this.backend.pinChat(projectId(input.conversationId), chat, input.pinned))
          } else if (action === 'move') {
            fields(input, ['conversationId', 'toConversationId'])
            mobileJson(res, 200, await this.backend.moveChat(projectId(input.conversationId), chat, projectId(input.toConversationId)))
          } else if (action === 'fork') {
            // Con messageId, la copia llega hasta ese mensaje; con before, hasta justo antes («Editar y reenviar»).
            fields(input, ['conversationId'], ['messageId', 'before'])
            if (input.before !== undefined && typeof input.before !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'before debe ser true o false')
            const from = input.messageId === undefined ? undefined : { messageId: id(String(input.messageId), 'messageId'), before: input.before === true }
            mobileJson(res, 200, await this.backend.forkChat(projectId(input.conversationId), chat, from))
          } else {
            fields(input, ['conversationId'])
            const project = projectId(input.conversationId)
            if (action === 'open') mobileJson(res, 200, { conversation: await this.backend.openChat(project, chat) })
            else if (action === 'fork') mobileJson(res, 200, await this.backend.forkChat(project, chat))
            else mobileJson(res, 200, await this.backend.deleteChat(project, chat))
          }
          break
        }
        // Fijadas de todos los proyectos (la sección «Fijados» de la barra lateral).
        case 'pinnedChats':
          query(url, [])
          mobileJson(res, 200, await this.backend.pinnedChats())
          break
        // Historial: todos los chats de todos los proyectos (la ventana «Historial»).
        case 'allChats':
          query(url, [])
          mobileJson(res, 200, await this.backend.allChats())
          break
        case 'search': {
          const params = query(url, ['q', 'conversationId', 'since', 'author', 'limit'], ['q'])
          const q = params.q!.trim()
          if (!q || q.length > 200) throw new MobileError(400, 'INVALID_INPUT', 'q debe ser texto de hasta 200 caracteres')
          if (params.since !== undefined && !/^[0-9]{1,15}$/.test(params.since)) throw new MobileError(400, 'INVALID_INPUT', 'since debe ser una fecha en milisegundos')
          if (params.author !== undefined && !/^[a-z0-9][a-z0-9_-]{0,60}$/.test(params.author)) throw new MobileError(400, 'INVALID_INPUT', 'author no es válido')
          if (params.limit !== undefined && !/^[0-9]{1,3}$/.test(params.limit)) throw new MobileError(400, 'INVALID_INPUT', 'limit debe ser un número hasta 400')
          mobileJson(
            res,
            200,
            await this.backend.search(q, params.conversationId === undefined ? undefined : projectId(params.conversationId), {
              since: params.since === undefined ? undefined : Number(params.since),
              author: params.author,
              limit: params.limit === undefined ? undefined : Number(params.limit)
            })
          )
          break
        }
        case 'musicSearch': {
          const params = query(url, ['kind', 'q'], ['kind'])
          // «audius» lo piden los Órbita de antes de la 1.33.0: contesta sin canciones (Audius ya no está en kywai).
          if (params.kind !== 'radio' && params.kind !== 'audius') throw new MobileError(400, 'INVALID_INPUT', 'kind debe ser radio')
          const q = (params.q ?? '').trim()
          if (q.length > 200) throw new MobileError(400, 'INVALID_INPUT', 'q debe tener hasta 200 caracteres')
          mobileJson(res, 200, await this.backend.musicSearch(params.kind, q))
          break
        }
        case 'control':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.control(id(param, 'requestId'), action as 'stop' | 'resume' | 'discard'))
          break
        case 'plan': {
          const messageId = id(param, 'messageId')
          const input = await body(req)
          fields(input, ['conversationId'])
          mobileJson(res, 200, await this.backend.plan(projectId(input.conversationId), messageId, action as 'approve' | 'reject'))
          break
        }
        case 'projects':
          query(url, [])
          mobileJson(res, 200, { projects: await this.backend.projects() })
          break
        // Menú de un proyecto en la barra lateral: renombrar, fijar o eliminar (va a la Papelera del ordenador).
        case 'projectAction': {
          const project = projectId(param)
          const input = await body(req)
          if (action === 'rename') {
            fields(input, ['name'])
            mobileJson(res, 200, { projects: await this.backend.renameProject(project, string(input.name, 'name', 80).trim()) })
          } else if (action === 'pin') {
            fields(input, ['pinned'])
            if (typeof input.pinned !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'pinned debe ser true o false')
            mobileJson(res, 200, { projects: await this.backend.pinProject(project, input.pinned) })
          } else {
            fields(input, [])
            mobileJson(res, 200, { projects: await this.backend.deleteProject(project) })
          }
          break
        }
        case 'trace':
          query(url, [])
          mobileJson(res, 200, await this.backend.trace(id(param, 'taskId')))
          break
        case 'taskChanges':
          query(url, [])
          mobileJson(res, 200, await this.backend.taskChanges(id(param, 'taskId')))
          break
        case 'taskUndo':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.undoTask(id(param, 'taskId')))
          break
        case 'teamLive':
          query(url, [])
          mobileJson(res, 200, await this.backend.teamLive())
          break
        case 'teamBoard': {
          if (req.method === 'GET') {
            const q = query(url, ['project'], ['project'])
            mobileJson(res, 200, await this.backend.teamBoard(id(string(q.project, 'project', 80), 'project')))
          } else {
            const input = await body(req)
            fields(input, ['project', 'accion'], ['id', 'titulo', 'detalle'])
            const accion = string(input.accion, 'accion', 12)
            if (!TEAM_TASK_ACTIONS.includes(accion as TeamTaskAction)) throw new MobileError(400, 'INVALID_INPUT', 'accion no válida')
            const optional = (value: unknown, name: string, max: number): string | undefined => (value === undefined ? undefined : string(value, name, max))
            mobileJson(res, 200, await this.backend.teamBoardAct(id(string(input.project, 'project', 80), 'project'), { accion: accion as TeamTaskAction, id: optional(input.id, 'id', 10), titulo: optional(input.titulo, 'titulo', 120), detalle: optional(input.detalle, 'detalle', 1000) }))
          }
          break
        }
        case 'teamContext': {
          if (req.method === 'GET') {
            const q = query(url, ['project'], ['project'])
            mobileJson(res, 200, await this.backend.teamContext(id(string(q.project, 'project', 80), 'project')))
          } else {
            const input = await body(req)
            fields(input, ['project', 'accion'], ['id', 'tipo', 'titulo', 'texto', 'ruta', 'on'])
            const project = id(string(input.project, 'project', 80), 'project')
            const accion = string(input.accion, 'accion', 12)
            if (accion === 'agentes') {
              if (typeof input.on !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'on debe ser true o false')
              mobileJson(res, 200, { ok: true, aviso: '', context: await this.backend.teamContextSetAgents(project, input.on) })
              break
            }
            if (!TEAM_NOTE_ACTIONS.includes(accion as TeamNoteAction) || accion === 'caducar') throw new MobileError(400, 'INVALID_INPUT', 'accion no válida')
            const optional = (value: unknown, name: string, max: number): string | undefined => (value === undefined ? undefined : string(value, name, max))
            const tipo = optional(input.tipo, 'tipo', 10)
            if (tipo !== undefined && !TEAM_NOTE_KINDS.includes(tipo as TeamNoteKind)) throw new MobileError(400, 'INVALID_INPUT', 'tipo no válido')
            mobileJson(
              res,
              200,
              await this.backend.teamContextAct(project, {
                accion: accion as Exclude<TeamNoteAction, 'caducar'>,
                id: optional(input.id, 'id', 10),
                tipo: tipo as TeamNoteKind | undefined,
                titulo: optional(input.titulo, 'titulo', 120),
                texto: optional(input.texto, 'texto', 4000),
                ruta: optional(input.ruta, 'ruta', 200)
              })
            )
          }
          break
        }
        case 'projectCards':
          query(url, [])
          mobileJson(res, 200, await this.backend.projectCards())
          break
        case 'modPanels':
          query(url, [])
          mobileJson(res, 200, await this.backend.modPanels())
          break
        case 'modPanel': {
          const q = query(url, ['mod', 'id'], ['mod', 'id'])
          mobileJson(res, 200, await this.backend.modPanel(string(q.mod, 'mod', 80), string(q.id, 'id', 80)))
          break
        }
        case 'calendar':
          query(url, [])
          mobileJson(res, 200, await this.backend.calendar())
          break
        case 'inbox':
          query(url, [])
          mobileJson(res, 200, await this.backend.inbox())
          break
        case 'inboxAction':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.inboxAction(id(param, 'id'), action))
          break
        case 'memoryAdd': {
          const input = await body(req)
          fields(input, ['conversationId', 'kind', 'text'])
          const project = projectId(input.conversationId)
          const kind = memoryKind(input.kind)
          mobileJson(res, 201, { entry: await this.backend.addMemory(project, kind, memoryText(input.text)) })
          break
        }
        case 'memoryUpdate': {
          const memoryId = id(param, 'memoryId')
          const input = await body(req)
          fields(input, ['conversationId'], ['text', 'kind', 'status'])
          const project = projectId(input.conversationId)
          if (input.text === undefined && input.kind === undefined && input.status === undefined) throw new MobileError(400, 'INVALID_INPUT', 'Indica text, kind o status')
          const patch: { text?: string; kind?: MemoryKind; status?: MemoryStatus } = {}
          if (input.text !== undefined) patch.text = memoryText(input.text)
          if (input.kind !== undefined) patch.kind = memoryKind(input.kind)
          if (input.status !== undefined) {
            if (typeof input.status !== 'string' || !MEMORY_STATUSES.includes(input.status)) throw new MobileError(400, 'INVALID_INPUT', 'status debe ser confirmed, provisional o superseded')
            patch.status = input.status as MemoryStatus
          }
          mobileJson(res, 200, { entry: await this.backend.updateMemory(project, memoryId, patch) })
          break
        }
        case 'memoryDelete': {
          const memoryId = id(param, 'memoryId')
          const input = await body(req)
          fields(input, ['conversationId'])
          mobileJson(res, 200, await this.backend.deleteMemory(projectId(input.conversationId), memoryId))
          break
        }
        case 'memoryAnswer': {
          const memoryId = id(param, 'memoryId')
          const input = await body(req)
          fields(input, ['conversationId', 'text'])
          mobileJson(res, 200, await this.backend.answerMemory(projectId(input.conversationId), memoryId, string(input.text, 'text', 20_000)))
          break
        }
        case 'instructions': {
          const input = await body(req)
          fields(input, ['conversationId', 'text'])
          const project = projectId(input.conversationId)
          // Puede quedar vacío: así se borran.
          if (typeof input.text !== 'string' || input.text.length > 8000 || input.text.includes('\0')) throw new MobileError(400, 'INVALID_INPUT', 'text debe ser texto de hasta 8000 caracteres')
          mobileJson(res, 200, await this.backend.setInstructions(project, input.text))
          break
        }
        case 'routines': {
          if (req.method === 'GET') {
            mobileJson(res, 200, await this.backend.routines(projectId(query(url, ['conversationId'], ['conversationId']).conversationId)))
            break
          }
          const input = await body(req)
          fields(input, ['conversationId', 'name', 'request', 'trigger'], ['enabled', 'askApproval', 'allowMain'])
          mobileJson(res, 201, await this.backend.createRoutine(projectId(input.conversationId), routineInput(input) as RoutineInput))
          break
        }
        case 'routineUpdate': {
          const routineId = id(param, 'routineId')
          const input = await body(req)
          fields(input, ['conversationId'], ['name', 'request', 'trigger', 'enabled', 'askApproval', 'allowMain'])
          const patch = routineInput(input)
          if (!Object.keys(patch).length) throw new MobileError(400, 'INVALID_INPUT', 'Indica name, request, trigger, enabled, askApproval o allowMain')
          mobileJson(res, 200, await this.backend.updateRoutine(projectId(input.conversationId), routineId, patch))
          break
        }
        case 'routineDelete': {
          const routineId = id(param, 'routineId')
          const input = await body(req)
          fields(input, ['conversationId'])
          mobileJson(res, 200, await this.backend.deleteRoutine(projectId(input.conversationId), routineId))
          break
        }
        case 'routineProposal': {
          const messageId = id(param, 'messageId')
          const input = await body(req)
          fields(input, ['conversationId'])
          mobileJson(res, 200, await this.backend.routineProposal(projectId(input.conversationId), messageId, action as 'create' | 'dismiss'))
          break
        }
        // Flechas ‹ › de un mensaje tuyo editado (capabilities.editInPlace).
        case 'messageVersion': {
          const messageId = id(param, 'messageId')
          const input = await body(req)
          fields(input, ['conversationId', 'version'])
          if (!Number.isInteger(input.version) || (input.version as number) < 0) throw new MobileError(400, 'INVALID_INPUT', 'version debe ser un número entero desde 0')
          mobileJson(res, 200, await this.backend.switchVersion(projectId(input.conversationId), messageId, input.version as number))
          break
        }
        case 'routineRun': {
          const routineId = id(param, 'routineId')
          const input = await body(req)
          fields(input, ['conversationId'])
          mobileJson(res, 200, await this.backend.runRoutine(projectId(input.conversationId), routineId))
          break
        }
        // Plantillas de tareas (de todos los proyectos; projectId null = general). Los cambios llegan por templates.updated.
        case 'templates':
          if (req.method === 'GET') {
            query(url, [])
            mobileJson(res, 200, await this.backend.templates())
          } else {
            const input = await body(req)
            fields(input, ['name', 'prompt'], TEMPLATE_OPTIONAL)
            mobileJson(res, 201, await this.backend.createTemplate(templateInput(input)))
          }
          break
        case 'templatesRestore':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.restoreTemplates())
          break
        case 'templateUpdate': {
          const templateId = id(param, 'templateId')
          const input = await body(req)
          fields(input, [], ['name', 'prompt', ...TEMPLATE_OPTIONAL])
          mobileJson(res, 200, await this.backend.updateTemplate(templateId, templateInput(input)))
          break
        }
        case 'templateDelete': {
          const templateId = id(param, 'templateId')
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.deleteTemplate(templateId))
          break
        }
        case 'artifactRaw': {
          const artifactId = id(param, 'artifactId')
          const project = projectId(query(url, ['conversationId'], ['conversationId']).conversationId)
          await sendFile(res, await this.backend.artifactPath(project, artifactId), new MobileError(404, 'ARTIFACT_NOT_FOUND', 'No se encontró el resultado'), req)
          break
        }
        // Mantener pulsado → Eliminar en Resultados o Archivos de Órbita: borra el archivo del disco del servidor.
        case 'artifactDelete':
        case 'attachmentDelete': {
          const fileId = id(param, target.name === 'artifactDelete' ? 'artifactId' : 'attachmentId')
          const input = await body(req)
          fields(input, ['conversationId'])
          const ref = target.name === 'artifactDelete' ? { artifactId: fileId } : { attachmentId: fileId }
          mobileJson(res, 200, await this.backend.deleteFile(projectId(input.conversationId), ref))
          break
        }
        case 'files':
          if (req.method === 'GET') {
            const params = query(url, ['conversationId', 'q'], ['conversationId'])
            const q = params.q ?? ''
            if (q.length > 200 || q.includes('\0')) throw new MobileError(400, 'INVALID_INPUT', 'q no válido')
            mobileJson(res, 200, await this.backend.files(projectId(params.conversationId), q.trim()))
          } else {
            await this.upload(req, res, url)
          }
          break
        case 'fileRaw': {
          const params = query(url, ['conversationId', 'source', 'path'], ['conversationId', 'source', 'path'])
          const project = projectId(params.conversationId)
          if (params.source !== 'attachment' && params.source !== 'folder' && params.source !== 'project') throw new MobileError(400, 'INVALID_INPUT', 'source debe ser attachment, folder o project')
          await sendFile(res, await this.backend.filePath(project, params.source, params.path!), new MobileError(404, 'FILE_NOT_FOUND', 'No se encontró el archivo'), req)
          break
        }
        case 'agentAccess': {
          const input = await body(req)
          fields(input, ['access'])
          if (input.access !== 'full' && input.access !== 'project' && input.access !== 'ask') throw new MobileError(400, 'INVALID_INPUT', 'access debe ser full, project o ask')
          mobileJson(res, 200, await this.backend.setAgentAccess(input.access))
          break
        }
        case 'serverName': {
          const input = await body(req)
          fields(input, ['name'])
          if (typeof input.name !== 'string' || input.name.length > 200) throw new MobileError(400, 'INVALID_INPUT', 'name debe ser un texto de hasta 200 caracteres')
          mobileJson(res, 200, await this.backend.setServerName(input.name))
          break
        }
        case 'theme': {
          const input = await body(req)
          fields(input, ['theme'])
          if (typeof input.theme !== 'string' || !UI_THEME_RE.test(input.theme)) throw new MobileError(400, 'INVALID_INPUT', 'theme debe ser un id de tema («mundo-bosque», «grafito»…)')
          mobileJson(res, 200, await this.backend.setTheme(input.theme))
          break
        }
        case 'planApproval': {
          const input = await body(req)
          fields(input, ['enabled'])
          if (typeof input.enabled !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'enabled debe ser true o false')
          mobileJson(res, 200, await this.backend.setPlanApproval(input.enabled))
          break
        }
        case 'restate': {
          const input = await body(req)
          fields(input, ['enabled'])
          if (typeof input.enabled !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'enabled debe ser true o false')
          mobileJson(res, 200, await this.backend.setRestate(input.enabled))
          break
        }
        case 'agentReset':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.resetAgent(id(param, 'agentId')))
          break
        case 'agentThinking': {
          const input = await body(req)
          fields(input, ['enabled'])
          if (typeof input.enabled !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'enabled debe ser true o false')
          mobileJson(res, 200, await this.backend.setAgentThinking(id(param, 'agentId'), input.enabled))
          break
        }
        case 'serverNews':
          query(url, [])
          mobileJson(res, 200, { news: await this.backend.serverNews() })
          break
        case 'serverUpdate':
          if (req.method === 'GET') {
            query(url, [])
            mobileJson(res, 200, await this.backend.serverUpdate())
          } else {
            const input = await body(req)
            fields(input, [], ['setAside'])
            if (input.setAside !== undefined && typeof input.setAside !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'setAside debe ser true o false')
            mobileJson(res, 200, await this.backend.startServerUpdate(input.setAside === true))
          }
          break
        case 'usageRefresh':
          fields(await body(req), [])
          mobileJson(res, 200, await this.backend.refreshUsage())
          break
        case 'quality': {
          const { days } = query(url, ['days'])
          if (days !== undefined && !/^(?:[1-9]\d{0,2})$/.test(days)) throw new MobileError(400, 'INVALID_INPUT', 'days debe ser un número de días entre 1 y 999')
          mobileJson(res, 200, await this.backend.quality(days === undefined ? 30 : Number(days)))
          break
        }
        case 'usageCost': {
          const { days } = query(url, ['days'])
          if (days !== undefined && !/^(?:[1-9]\d{0,2})$/.test(days)) throw new MobileError(400, 'INVALID_INPUT', 'days debe ser un número de días entre 1 y 999')
          mobileJson(res, 200, await this.backend.usageCost(days === undefined ? 30 : Number(days)))
          break
        }
        case 'voice':
          await this.voice(req, res, url)
          break
        case 'liveVoice':
          query(url, [])
          mobileJson(res, 200, await this.backend.liveVoiceStatus())
          break
        case 'liveVoiceTicket': {
          // Lo que Órbita sabe y el motor no: el idioma, la voz elegida, el proyecto abierto y lo último del chat.
          const input = await body(req)
          fields(input, ['lang'], ['voice', 'project', 'recent', 'tools'])
          const recent = input.recent
          // Órbita sabe hacer ella misma lo de buscar, el tiempo y la agenda (/voice/live/tool): las versiones de antes, no.
          if (input.tools !== undefined && typeof input.tools !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'tools debe ser true o false')
          if (typeof input.lang !== 'string' || !/^[a-z]{2}$/.test(input.lang)) throw new MobileError(400, 'INVALID_INPUT', 'lang debe ser un código de idioma de dos letras')
          if (input.voice !== undefined && (typeof input.voice !== 'string' || input.voice.length > 40)) throw new MobileError(400, 'INVALID_INPUT', 'voice no válida')
          if (input.project !== undefined && (typeof input.project !== 'string' || input.project.length > 200)) throw new MobileError(400, 'INVALID_INPUT', 'project no válido')
          if (recent !== undefined && (!Array.isArray(recent) || recent.length > 8 || recent.some((x) => typeof x !== 'string' || x.length > 400))) throw new MobileError(400, 'INVALID_INPUT', 'recent debe ser una lista de hasta 8 textos')
          try {
            mobileJson(res, 200, await this.backend.liveVoiceTicket({ lang: input.lang, voice: input.voice as string | undefined, project: input.project as string | undefined, recent: recent as string[] | undefined, tools: input.tools === true }))
          } catch (e) {
            if (e instanceof MobileError) throw e
            throw new MobileError(503, 'LIVE_VOICE_UNAVAILABLE', (e as Error)?.message || 'La voz en directo no está lista', true)
          }
          break
        }
        case 'liveVoiceUsage': {
          const input = await body(req)
          fields(input, ['seconds'])
          if (typeof input.seconds !== 'number' || !Number.isFinite(input.seconds) || input.seconds < 0 || input.seconds > 6 * 3600) throw new MobileError(400, 'INVALID_INPUT', 'seconds debe ser un número de 0 a 21600')
          mobileJson(res, 200, await this.backend.liveVoiceUsage(input.seconds))
          break
        }
        case 'liveTranscript': {
          // Lo que se dice en una conversación por voz de Órbita, escrito en el chat según se habla.
          const input = await body(req)
          fields(input, ['conversationId', 'id', 'lines', 'live'])
          const project = projectId(input.conversationId)
          if (typeof input.id !== 'string' || !/^[\w-]{8,80}$/.test(input.id)) throw new MobileError(400, 'INVALID_INPUT', 'id no válido')
          if (!Array.isArray(input.lines) || input.lines.length > 200) throw new MobileError(400, 'INVALID_INPUT', 'lines debe ser una lista de hasta 200 líneas')
          if (typeof input.live !== 'boolean') throw new MobileError(400, 'INVALID_INPUT', 'live debe ser true o false')
          mobileJson(res, 200, await this.backend.saveLiveTranscript({ projectId: project, id: input.id, lines: input.lines as never, live: input.live }))
          break
        }
        case 'liveVoiceTool': {
          // Lo que la voz de Órbita hace ella misma: buscar en internet, leer una web, el tiempo y la agenda.
          const input = await body(req)
          fields(input, ['name', 'args'], ['lang', 'offset'])
          if (typeof input.name !== 'string' || !SELF_TOOLS.includes(input.name)) throw new MobileError(400, 'INVALID_INPUT', 'name no es una herramienta de la voz')
          if (!input.args || typeof input.args !== 'object' || Array.isArray(input.args) || JSON.stringify(input.args).length > 4000) throw new MobileError(400, 'INVALID_INPUT', 'args debe ser un objeto pequeño')
          if (input.lang !== undefined && (typeof input.lang !== 'string' || !/^[a-z]{2}$/.test(input.lang))) throw new MobileError(400, 'INVALID_INPUT', 'lang debe ser un código de idioma de dos letras')
          if (input.offset !== undefined && (typeof input.offset !== 'number' || !Number.isFinite(input.offset) || Math.abs(input.offset) > 14 * 3600)) throw new MobileError(400, 'INVALID_INPUT', 'offset debe ser la diferencia con UTC en segundos')
          try {
            mobileJson(res, 200, await this.backend.liveVoiceTool({ name: input.name, args: input.args as Record<string, unknown>, lang: (input.lang as string | undefined) ?? 'es', offset: input.offset as number | undefined }))
          } catch (e) {
            if (e instanceof MobileError) throw e
            // Un fallo de la herramienta (sin red, web que no abre…) se le cuenta a la voz, que lo dice.
            throw new MobileError(502, 'TOOL_FAILED', (e as Error)?.message || 'No se pudo', true)
          }
          break
        }
        case 'liveRead': {
          // La voz de Órbita abre entero un mensaje o un archivo del chat para leerlo de verdad.
          const input = await body(req)
          fields(input, ['conversationId', 'que'], ['buscar', 'desde'])
          const project = projectId(input.conversationId)
          if (typeof input.que !== 'string' || input.que.length > 300) throw new MobileError(400, 'INVALID_INPUT', 'que debe ser un texto de hasta 300 letras')
          const buscar = typeof input.buscar === 'string' && input.buscar.trim() ? input.buscar.slice(0, 120) : undefined
          const desde = typeof input.desde === 'number' && Number.isInteger(input.desde) && input.desde > 0 ? input.desde : undefined
          try {
            mobileJson(res, 200, await this.backend.liveRead({ projectId: project, que: input.que, ...(buscar ? { buscar } : {}), ...(desde ? { desde } : {}) }))
          } catch (e) {
            if (e instanceof MobileError) throw e
            throw new MobileError(404, 'NOT_FOUND', (e as Error)?.message || 'No hay nada que leer')
          }
          break
        }
        case 'liveVoiceSample': {
          const input = await body(req)
          fields(input, ['voice', 'lang'])
          if (typeof input.voice !== 'string' || typeof input.lang !== 'string') throw new MobileError(400, 'INVALID_INPUT', 'voice y lang deben ser textos')
          try {
            mobileJson(res, 200, await this.backend.liveVoiceSample(input.voice, input.lang))
          } catch (e) {
            if (e instanceof MobileError) throw e
            throw new MobileError(503, 'LIVE_VOICE_UNAVAILABLE', (e as Error)?.message || 'No se pudo escuchar la voz', true)
          }
          break
        }
        case 'readAloud': {
          // «Escuchar» bajo un mensaje: el trozo `part` del texto leído con la voz de leer el chat (o la que se pida).
          const input = await body(req)
          fields(input, ['text'], ['part', 'voice'])
          const text = string(input.text, 'text', 60_000)
          const part = input.part === undefined ? 0 : input.part
          if (typeof part !== 'number' || !Number.isInteger(part) || part < 0 || part > 200) throw new MobileError(400, 'INVALID_INPUT', 'part debe ser un número entero entre 0 y 200')
          if (input.voice !== undefined && input.voice !== null && (typeof input.voice !== 'string' || input.voice.length > 120)) throw new MobileError(400, 'INVALID_INPUT', 'voice debe ser un texto corto')
          mobileJson(res, 200, await this.backend.readAloud(text, part, (input.voice as string | null | undefined) ?? null))
          break
        }
        case 'hermesModels':
          query(url, [])
          mobileJson(res, 200, await this.backend.hermesModels())
          break
        case 'hermesModel': {
          // {provider, model} elige uno; {reset: true} vuelve al de la configuración de Hermes.
          const input = await body(req)
          fields(input, [], ['provider', 'model', 'reset'])
          if (input.reset === true && input.provider === undefined && input.model === undefined) {
            mobileJson(res, 200, await this.backend.setHermesModel(null))
            break
          }
          if (input.reset !== undefined || typeof input.provider !== 'string' || typeof input.model !== 'string' || !HERMES_PROVIDER.test(input.provider) || !HERMES_MODEL.test(input.model)) {
            throw new MobileError(400, 'INVALID_INPUT', 'Indica provider y model válidos, o reset: true')
          }
          mobileJson(res, 200, await this.backend.setHermesModel({ provider: input.provider, model: input.model }))
          break
        }
        case 'orbitaRelease':
        case 'orbitaApk': {
          query(url, [])
          const release = await orbitaRelease()
          if (!release) {
            throw new MobileError(404, 'NO_ORBITA_RELEASE', process.env.KYWAI_CLOUD === '1'
              ? 'Tu espacio de kywai Cloud no pudo traer la última Órbita de GitHub. Vuelve a probar en un rato.'
              : 'El ordenador aún no tiene ninguna versión de Órbita para descargar: actualiza kywai en él (⚙ → «Buscar actualizaciones…»).')
          }
          if (target.name === 'orbitaRelease') mobileJson(res, 200, release.info)
          else await sendFile(res, release.apk, new MobileError(404, 'NO_ORBITA_RELEASE', 'La APK de Órbita ya no está en el ordenador'))
          break
        }
      }
    } catch (e) {
      // Un fallo con el archivo ya a medio enviar solo puede cortar la conexión.
      if (res.headersSent) res.destroy()
      else mobileJson(res, e instanceof MobileError ? e.status : 500, mobileErrorBody(e))
    }
    return true
  }

  /** Cuerpo sin JSON (cualquier tipo, hasta 25 MB) → adjunto del proyecto, sin enviar ningún mensaje. */
  private async upload(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const params = query(url, ['conversationId', 'name'], ['conversationId', 'name'])
    const project = projectId(params.conversationId)
    const name = uploadName(params.name!)
    // Antes de recibir el archivo: una conversación que no existe no obliga a subirlo entero.
    await this.backend.ensureConversation(project)
    const upload = await receiveUpload(req, name)
    try {
      mobileJson(res, 201, { attachment: await this.backend.addAttachment(project, upload.file) })
    } finally {
      await fsp.rm(upload.dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
    }
  }

  /** Nota de voz (WAV, M4A, OGG, WebM o MP3, hasta 25 MB) → texto con el dictado del propio equipo. */
  private async voice(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const language = query(url, ['language']).language ?? 'es'
    if (!/^[a-z]{2}$/.test(language)) throw new MobileError(400, 'INVALID_INPUT', 'language debe ser un código de dos letras')
    const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    const ext = VOICE_TYPES[type]
    if (!ext) {
      req.resume()
      throw new MobileError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envía la nota como audio/wav, audio/mp4, audio/ogg, audio/webm o audio/mpeg')
    }
    const upload = await receiveUpload(req, `nota-de-voz.${ext}`)
    try {
      if (upload.size === 0) throw new MobileError(400, 'INVALID_INPUT', 'La nota de voz está vacía')
      const audio = new Uint8Array(await fsp.readFile(upload.file))
      mobileJson(res, 200, await this.backend.transcribe(audio, ext, language))
    } finally {
      await fsp.rm(upload.dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
    }
  }

  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    try {
      const url = new URL(req.url ?? '/', 'http://cowork')
      const { expires, deviceId } = this.auth.authenticate(req)
      // La llave de la extensión del navegador no recibe los eventos del espacio (chats, tareas…): solo hace de puente.
      if (deviceId && this.devices?.get(deviceId)?.kind === 'browser') throw new MobileError(403, 'FORBIDDEN', 'La llave de la extensión del navegador solo sirve para el puente del navegador')
      if (this.pocket.conecta(url.pathname.slice(MOBILE_PREFIX.length), url, req, socket, head, expires, deviceId ?? undefined)) return
      if (url.pathname !== `${MOBILE_PREFIX}/events`) throw new MobileError(404, 'NOT_FOUND', 'WebSocket móvil no encontrado')
      if (url.search) throw new MobileError(400, 'INVALID_INPUT', 'El token WebSocket se envía únicamente en Authorization: Bearer')
      let client: MobileWebSocket | undefined
      client = MobileWebSocket.accept(req, socket, head, expires, () => { if (client) { this.clients.delete(client); this.clientDevice.delete(client) } })
      // head puede contener un close: no conservar una conexión ya cerrada.
      if (socket.writableEnded) return
      this.clients.add(client)
      if (deviceId) this.clientDevice.set(client, deviceId)
      client.send({ type: 'hello', sequence: this.sequence, payload: { bootId: this.bootId, snapshotRequired: true, heartbeatMs: 20_000 } })
    } catch (e) {
      rejectUpgrade(socket, e instanceof MobileError ? e : new MobileError(500, 'INTERNAL_ERROR', 'No se pudo abrir el WebSocket', true))
    }
  }

  broadcast(event: CoworkEvent | MobileOnlyEvent): void {
    if (this.aguiListeners.size) for (const listen of this.aguiListeners) try { listen(event as CoworkEvent) } catch { /* una conexión rota no frena las demás */ }
    // Mensajes de conversaciones en segundo plano (los ve el chat de al lado del escritorio): Órbita no los enseña.
    if (event.kind === 'conversation.message') return
    const { kind, ...data } = event
    const payload: Record<string, unknown> = { ...data }
    if (event.kind === 'message.upsert') {
      // En Órbita cada proyecto es un chat: su conversationId es el del proyecto, no el de la conversación del escritorio.
      delete payload.conversationId
      payload.message = { ...event.message, conversationId: event.message.projectId }
    }
    if (event.kind === 'attachments.updated') payload.conversationId = event.projectId
    if (event.kind === 'usage.run') payload.usage = this.backend.currentUsage()
    if (event.kind === 'config.updated') {
      const { token: _token, ...access } = event.config.webAccess
      payload.config = { ...event.config, webAccess: access }
    }
    const envelope: MobileEventEnvelope = { type: kind === 'usage.run' ? 'usage.updated' : kind, sequence: ++this.sequence, payload }
    for (const client of this.clients) client.send(envelope)
  }

  /**
   * El token de un cliente de escritorio emparejado (va en la cookie de su interfaz): le da la misma interfaz web y API
   * que el enlace de acceso, pero revocable por separado. Los móviles no entran por aquí: solo usan la API móvil.
   */
  acceptsClient(token: string, ip?: string): boolean {
    return !!this.clientDeviceFor(token, ip)
  }

  /** El cliente de escritorio dueño de ese token, o null (token no válido, revocado o de un móvil). */
  clientDeviceFor(token: string, ip?: string): { id: string; name: string } | null {
    try {
      const { deviceId } = this.auth.verify(token, ip)
      const device = deviceId ? this.devices?.get(deviceId) : undefined
      return device && device.kind === 'client' ? { id: device.id, name: device.name } : null
    } catch {
      return null
    }
  }

  /** Revoca un dispositivo y corta sus conexiones abiertas; devuelve false si no existe. */
  revokeDevice(id: string): boolean {
    if (!this.devices?.revoke(id)) return false
    deviceBridge.forget(id)
    this.pocket.revoca(id)
    for (const [client, deviceId] of this.clientDevice) {
      if (deviceId !== id) continue
      client.close()
      this.clients.delete(client)
      this.clientDevice.delete(client)
    }
    return true
  }

  /** Código de 6 cifras para emparejar un móvil (10 minutos, un solo uso). */
  newPin(): { pin: string; expiresAt: number } {
    return this.auth.newPin()
  }

  /**
   * AG-UI (agui.ts): manda el último mensaje del usuario a la conversación (threadId) y devuelve la respuesta como
   * eventos AG-UI por SSE hasta que la petición termina o espera tu visto bueno. runId hace de clientMessageId: un
   * reintento con el mismo runId no repite la petición.
   */
  private async agui(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let input
    try { input = parseAguiInput(await body(req, MAX_AGUI_BODY)) } catch (e) { throw e instanceof MobileError ? e : new MobileError(400, 'INVALID_INPUT', (e as Error).message) }
    const known = input.threadId && PROJECT_ID.test(input.threadId) ? await this.backend.chats(input.threadId).then(() => input.threadId!, () => undefined) : undefined
    let projectId = known ?? (input.threadId ? this.aguiThreads.get(input.threadId) : undefined)
    if (!projectId) {
      const created = await this.backend.createConversation('AG-UI')
      if (!created.id) throw new MobileError(500, 'INTERNAL_ERROR', 'No se pudo crear la conversación', true)
      projectId = created.id
      if (input.threadId) {
        if (this.aguiThreads.size >= 500) this.aguiThreads.delete(this.aguiThreads.keys().next().value!)
        this.aguiThreads.set(input.threadId, projectId)
      }
    }
    const threadId = input.threadId ?? projectId
    // Se escucha antes de mandar: los primeros eventos pueden llegar antes de que vuelva send().
    const early: CoworkEvent[] = []
    let translator: AguiTranslator | null = null
    let finish = (): void => {}
    const write = (events: AguiEvent[]): void => {
      for (const e of events) res.write(sseLine(e))
      if (translator?.done) finish()
    }
    const listen = (e: CoworkEvent): void => {
      if (!translator) early.push(e)
      else write(translator.feed(e))
    }
    this.aguiListeners.add(listen)
    let receipt
    const sentAt = Date.now()
    try {
      receipt = await this.backend.send(projectId, input.text, input.runId)
    } catch (e) {
      // Sin cerrar la respuesta: el error lo contesta handle() con su código y su JSON.
      this.aguiListeners.delete(listen)
      throw e
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'X-Kywai-Conversation': projectId })
    // El latido empieza con las cabeceras ya mandadas (antes daría por buena la respuesta con un 200 vacío).
    const heartbeat = setInterval(() => res.write(': sigue\n\n'), 20_000)
    const ended = new Promise<void>((ok) => {
      finish = () => {
        clearInterval(heartbeat)
        this.aguiListeners.delete(listen)
        if (!res.writableEnded) res.end()
        ok()
      }
      res.once('close', finish)
    })
    translator = new AguiTranslator(threadId, input.runId, projectId, receipt.requestId)
    write(translator.start())
    for (const e of early.splice(0)) write(translator.feed(e))
    // Reintento de una petición que ya terminó: no llegará nada más; la respuesta está en la conversación.
    if (!translator.done && receipt.message.createdAt < sentAt) {
      const running = (await this.backend.projects()).some((p) => p.id === projectId && p.running)
      if (!running) write(translator.feed({ kind: 'run.finished', runId: receipt.requestId, projectId, ok: true } as CoworkEvent))
    }
    await ended
  }

  close(): void {
    for (const client of this.clients) client.close()
    this.clients.clear()
    this.pocket.cierra()
    this.clientDevice.clear()
    this.pairingFailures.clear()
  }

  /** kywai Cloud: todo llega desde Caddy, así que los intentos se cuentan por la dirección real que manda Caddy. */
  private address(req: IncomingMessage): string {
    if (this.behindProxy) {
      const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim()).filter(Boolean)
      if (forwarded.length) return forwarded[forwarded.length - 1].slice(0, 64)
    }
    return req.socket.remoteAddress ?? ''
  }

  /** kywai Cloud: solo pases del portal y los intentos contados por la dirección real. */
  cloudMode(): void {
    this.behindProxy = true
    this.auth.onlyPasses()
  }

  /** kywai Cloud: pase de un solo uso para conectar un equipo (lo pide el portal). */
  newPass(): { pass: string; expiresAt: number } {
    return this.auth.newPass()
  }

  private checkPairingRate(req: IncomingMessage): void {
    const now = Date.now()
    for (const [key, entry] of this.pairingFailures) if (entry.until <= now) this.pairingFailures.delete(key)
    const failure = this.pairingFailures.get(this.address(req))
    if (failure && failure.count >= 10) throw new MobileError(429, 'PAIRING_RATE_LIMITED', 'Demasiados códigos incorrectos; espera un minuto', true)
  }

  private recordPairingFailure(req: IncomingMessage): void {
    const address = this.address(req)
    const previous = this.pairingFailures.get(address)
    if (!previous && this.pairingFailures.size >= 1024) this.pairingFailures.delete(this.pairingFailures.keys().next().value!)
    this.pairingFailures.set(address, { count: (previous?.count ?? 0) + 1, until: previous?.until ?? Date.now() + 60_000 })
  }
}
