// «Tu ordenador»: herramientas para que los agentes usen el equipo del usuario como lo haría él (ver las ventanas,
// pulsar botones, escribir, teclas, desplazar, arrastrar, menús y abrir programas) en cualquier aplicación. Las da el
// servidor MCP de kywai (coworkMcp.ts) a Claude, Codex y Gemini en las tareas normales.
//
// Motor: Cua Driver (cuaDriver.ts, MIT), que lee los botones y campos de cada ventana por su nombre y en Mac trabaja en
// segundo plano. Los agentes lo usan con tres herramientas: «ordenador_usar» (una acción del driver), «ordenador_ayuda»
// (la explicación completa de una acción) y «ordenador_abrir». Si el driver no se puede preparar en este equipo, las
// mismas acciones básicas (ver la pantalla, clic por coordenadas, escribir, teclas, abrir) van por el modo sencillo de
// antes: Quartz y System Events en Mac, PowerShell en Windows y xdotool en Linux.
//
// Permisos: con «Acceso completo» actúan solos; con «Preguntarme antes» o «Solo la carpeta del proyecto», cada uso
// pide permiso. Lo que suena a borrar, pagar, comprar, publicar o enviar lo confirma siempre el usuario.
// Mac: la primera vez pide «Accesibilidad» (ratón y teclado) y «Grabación de pantalla» (ver) para kywai.
//
// En kywai cloud no hay pantalla: si el PC de la persona está conectado en «Este PC» con «Ratón y teclado» encendido,
// los permisos se piden aquí (en la nube) y cada acción viaja por el puente (deviceBridge.ts) a ese PC, que la hace con
// su motor.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { PermissionAnswer } from '@shared/types'
import { tl, tr, type Msg } from '@shared/i18n'
import { addInbox, onInboxAction, resolveInboxWhere } from './inbox'
import { computerStep, computerStopped, remoteStopped, STOPPED_MARK } from './computerOverlay'
import { nativeControls } from './manosAccesibles'
import { stopDexter } from './dexter'
import { agentPointerHere, isHandsFree, noteAgentPointer, pauseTakeover, watchTakeover } from './manosLibres'
import { DEXTER_TOOL_NAME, DexterError, dexterPointer, pointerOrder } from './dexter'
import { dexterPass } from './agents/kywai'
import { screenCursor, screenMark, screenSay, screenState, type MarkShape, type StatePhase } from './pantallaEncima'
import { macAccessibility, macScreenAccess, osCapture } from './pantallaSO'
import { app, clipboard, shell } from './sistema'
import { deviceBridge, matchComputer, platformName, type ComputerDeviceInfo } from './deviceBridge'
import { readJobLines } from './jobLines'
import { callCua, cuaStatus, cuaSupported, describeCua, isCuaReadTool, isCuaTool, CUA_TOOLS, type CuaResult, type CuaTool } from './cuaDriver'
import { adNotifySupported, adStatus, adSupported, isAdAction, isAdReadAction, AD_ACTIONS } from './agentDesktop'
import { NOTIFY_ACTIONS, NOTIFY_TOOL, NOTIFY_TOOL_NAME, isNotifyAction, notifyLabel, runNotifications } from './computerNotifications'
import { ELEMENTS_TOOL, ELEMENTS_TOOL_NAME, elementsLabel, runElements } from './computerElements'
import { psRun } from './powershellCaliente'

interface ToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface ComputerCaller {
  handsDevice?: string
  agentName: string
  access: 'full' | 'ask' | 'project'
  /** always: ofrecer también «Permitir siempre» (se recuerda tras reiniciar). */
  ask(action: Msg, detail: string, key: string, always?: boolean): Promise<PermissionAnswer>
  note(text: string): void
  /** La ejecución y la tarea (para el botón Parar). */
  runId?: string
  taskId?: string
  /** El proyecto (en kywai cloud: para saber desde qué equipo escribió la persona). */
  projectId?: string
}

/**
 * Ancho máximo de la captura que ve el agente (más grande gasta mucho contexto sin ver mejor). 1280 en vez de 1440
 * (18 dic 2026): ~20 % menos de imagen que leer en cada paso de «Manos libres»; lo pequeño se mira de cerca antes del clic.
 */
const SHOT_MAX_WIDTH = 1280

const MOTIVO = { type: 'string', description: 'Para qué, en una frase (lo ve el usuario).' }
const EQUIPO = {
  type: 'string',
  description: 'Solo en kywai cloud con varios equipos: en cuál hacerlo (su nombre, o «Windows», «Mac», «Linux»), cuando el usuario lo nombra. Sin esto, en el equipo desde el que te escribe.'
}

/** El modo sencillo (sin Cua Driver): captura de la pantalla principal y coordenadas. */
export const BASIC_TOOLS: ToolDef[] = [
  {
    name: 'ordenador_captura',
    description:
      'Captura de la pantalla del ordenador del usuario (la principal). Úsala para ver qué hay abierto antes de hacer clic. Las coordenadas para ordenador_clic van en la escala de esta imagen (píxeles desde arriba a la izquierda).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'ordenador_clic',
    description:
      'Hace clic en la pantalla del usuario, en x, y (en la escala de la última ordenador_captura). «boton»: izquierdo (de serie) o derecho; «doble»: true para doble clic. Haz antes una captura y otra después para comprobar.',
    inputSchema: {
      type: 'object',
      properties: { x: { type: 'number' }, y: { type: 'number' }, boton: { type: 'string', enum: ['izquierdo', 'derecho'] }, doble: { type: 'boolean' }, motivo: MOTIVO },
      required: ['x', 'y', 'motivo'],
      additionalProperties: false
    }
  },
  {
    name: 'ordenador_escribir',
    description: 'Escribe un texto donde esté el cursor en el ordenador del usuario (lo pega). Nunca contraseñas, códigos ni tarjetas: eso lo escribe el usuario.',
    inputSchema: { type: 'object', properties: { texto: { type: 'string' }, motivo: MOTIVO }, required: ['texto', 'motivo'], additionalProperties: false }
  },
  {
    name: 'ordenador_tecla',
    description:
      'Pulsa una tecla o atajo en el ordenador del usuario: enter, tab, escape, espacio, borrar, suprimir, arriba, abajo, izquierda, derecha, inicio, fin, repag, avpag, f1…f12, o un atajo con cmd, ctrl, alt o shift y una letra o tecla (cmd+c, ctrl+shift+t, alt+tab). En Windows y Linux, cmd es ctrl.',
    inputSchema: { type: 'object', properties: { tecla: { type: 'string' }, motivo: MOTIVO }, required: ['tecla', 'motivo'], additionalProperties: false }
  },
  {
    name: 'ordenador_abrir',
    description: 'Abre en el ordenador del usuario un programa (por su nombre: «Safari», «notepad», «Spotify»), un archivo o carpeta (ruta completa o empezando por ~) o una dirección web.',
    inputSchema: { type: 'object', properties: { que: { type: 'string' }, motivo: MOTIVO }, required: ['que', 'motivo'], additionalProperties: false }
  }
]


/** Qué hace cada acción del driver, en una línea (la explicación entera la da «ordenador_ayuda»). */
export const ACTION_SUMMARY: Record<CuaTool, string> = {
  list_apps: 'programas instalados y abiertos, con su pid',
  list_windows: 'ventanas abiertas: window_id, pid, título y posición',
  get_window_state: 'lee una ventana: sus botones, campos y menús numerados («[N] rol "nombre"») y una captura. El elemento N se usa como "<snapshot_id>:N". Con «query» pide solo lo que buscas',
  get_desktop_state: 'captura de la pantalla entera (para lo que no está en ninguna ventana)',
  zoom: 'amplía una zona de una ventana para leer lo pequeño',
  verify_state: 'comprueba si una ventana cumple algo (un texto, un botón activo…)',
  get_screen_size: 'tamaño de la pantalla',
  get_cursor_position: 'dónde está el ratón',
  check_permissions: 'qué permisos del sistema tiene el control del ordenador',
  launch_app: 'abre un programa (en segundo plano)',
  bring_to_front: 'trae una ventana al frente',
  click: 'pulsa un elemento (element_token) o un punto x,y de la captura de esa ventana; «button» y «count» para clic derecho o doble',
  double_click: 'doble clic en un elemento o punto',
  right_click: 'clic derecho en un elemento o punto',
  type_text: 'escribe un texto en la ventana (en el campo con el foco o en element_token)',
  press_key: 'pulsa una tecla (enter, tab, escape, flechas…)',
  hotkey: 'pulsa un atajo, por ejemplo ["cmd","s"]',
  scroll: 'desplaza el contenido de una ventana',
  drag: 'arrastra de un punto a otro',
  set_value: 'pone el valor de un campo, casilla o deslizador directamente',
  invoke_menu: 'usa un menú de la app por su ruta, por ejemplo ["Archivo","Guardar"]',
  move_cursor: 'mueve el cursor del agente (no el de la persona)',
  set_window_frame: 'mueve una ventana o cambia su tamaño',
  run_steps: 'varias acciones seguidas en UNA llamada, parando en el primer fallo; con «observe» te dice qué cambió (lo más rápido)'
}

/** Con Cua Driver: una herramienta para todas sus acciones, su ayuda y abrir archivos o webs. */
export const ADVANCED_TOOLS: ToolDef[] = [
  {
    name: 'ordenador_usar',
    description: [
      'Usa el ordenador del usuario como él, en cualquier programa: ver ventanas, pulsar botones, escribir, teclas, desplazar, arrastrar y menús. Indica la «accion» y sus «args».',
      'Cómo: 1) list_windows (o list_apps; launch_app para abrir uno). 2) get_window_state({pid, window_id, query:"lo que buscas"}): da los elementos «[N] rol "nombre"»; el de la fila N es "<snapshot_id>:N" (p. ej. "s0000002a:11"), nunca un número suelto. 3) Actúa con ese element_token en la misma ventana; mejor run_steps({steps:[{tool,args},…], observe:{}}) para hacer varias cosas y ver qué cambió en una llamada. 4) Comprueba con verify_state o un get_window_state con since:"latest". Usa x,y solo para lo que no sale en la lista, desde una captura reciente de esa misma ventana. Tras cada get_window_state los tokens anteriores caducan.',
      'Si no sabes los argumentos exactos de una acción, pide ordenador_ayuda. Para archivos, carpetas, instalar o ajustes del sistema, mejor la terminal. Nunca escribas contraseñas, códigos ni tarjetas: eso lo hace el usuario.',
      'Acciones: ' + CUA_TOOLS.map((t) => `${t} (${ACTION_SUMMARY[t as CuaTool]})`).join('; ') + '.'
    ].join('\n'),
    inputSchema: {
      type: 'object',
      properties: {
        accion: { type: 'string', enum: [...CUA_TOOLS] },
        args: { type: 'object', description: 'Los argumentos de esa acción (ver ordenador_ayuda).', additionalProperties: true },
        motivo: MOTIVO,
        equipo: EQUIPO
      },
      required: ['accion', 'motivo'],
      additionalProperties: false
    }
  },
  {
    name: 'ordenador_ayuda',
    description: 'La explicación completa y los argumentos exactos de una acción de ordenador_usar en este sistema.',
    inputSchema: { type: 'object', properties: { accion: { type: 'string', enum: [...CUA_TOOLS] } }, required: ['accion'], additionalProperties: false }
  },
  {
    ...BASIC_TOOLS.find((t) => t.name === 'ordenador_abrir')!,
    inputSchema: { type: 'object', properties: { que: { type: 'string' }, motivo: MOTIVO, equipo: EQUIPO }, required: ['que', 'motivo'], additionalProperties: false }
  }
]

/** Las herramientas que ve el agente: las del driver si se puede usar en este equipo; si no, las sencillas. */
export function computerTools(): ToolDef[] {
  // En la nube, las del driver: el PC conectado dice con «ordenador_ayuda» si allí va el modo sencillo.
  if (cloud()) return [...ADVANCED_TOOLS, ELEMENTS_TOOL, NOTIFY_TOOL]
  const base = cuaSupported() && cuaStatus().state !== 'broken' ? ADVANCED_TOOLS : BASIC_TOOLS
  // Windows y Linux: además, usar los programas sin mover el ratón de la persona (agent-desktop). Y en los tres, los avisos.
  return [...base, ...(useElements() ? [ELEMENTS_TOOL] : []), ...(useNotify() ? [NOTIFY_TOOL] : [])]
}

/**
 * «Manos libres»: las herramientas sencillas (captura, clic por coordenadas, escribir, teclas, abrir), que mueven el
 * ratón de verdad y a la vista, como Freefall. En la nube, las de siempre (lo hace el PC conectado).
 */
export function computerVisibleTools(): ToolDef[] {
  // También en la nube: el PC conectado hace cada acción sencilla con su ratón, a la vista.
  return [...BASIC_TOOLS, POINT_TOOL]
}

/** «Manos libres»: señalar encima de la pantalla dónde quiere que mire la persona (como Skydive). */
export const POINT_TOOL: ToolDef = {
  name: 'ordenador_senalar',
  description:
    'Dibuja una señal encima de la pantalla del usuario para enseñarle dónde mirar (no hace clic): un círculo, un recuadro, una flecha o un número de paso, con un texto corto. ' +
    'x, y son el centro, en la escala de la última ordenador_captura; ancho y alto, solo para el recuadro. Se borra sola a los pocos segundos y tú no la ves en tus capturas.',
  inputSchema: {
    type: 'object',
    properties: {
      forma: { type: 'string', enum: ['circulo', 'recuadro', 'flecha', 'paso'] },
      x: { type: 'number' },
      y: { type: 'number' },
      ancho: { type: 'number' },
      alto: { type: 'number' },
      texto: { type: 'string' },
      numero: { type: 'number' }
    },
    required: ['forma', 'x', 'y'],
    additionalProperties: false
  }
}

/** ¿Se pueden leer y contestar los avisos del sistema en este equipo? */
function useNotify(): boolean {
  return adNotifySupported() && adStatus().state !== 'broken'
}

/** ¿Se puede usar «ordenador_elementos» en este equipo? (Windows y Linux, si el motor no se rompió). */
function useElements(): boolean {
  return adSupported() && adStatus().state !== 'broken'
}

export const COMPUTER_TOOL_NAMES = [...new Set([...BASIC_TOOLS, ...ADVANCED_TOOLS, ELEMENTS_TOOL, NOTIFY_TOOL, POINT_TOOL].map((t) => t.name))]

/** ¿Puede kywai manejar la pantalla de este equipo? (no en kywai Cloud ni sin escritorio). */
export function computerAvailable(): boolean {
  if (cloud()) return deviceBridge.computerDevices().length > 0
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false
  return process.platform === 'darwin' || process.platform === 'win32' || process.platform === 'linux'
}

const cloud = (): boolean => process.env.KYWAI_CLOUD === '1'

/** Lo que vale «escribe desde este equipo» tras su último mensaje. */
const ORIGIN_MS = 12 * 3600_000
/** kywai cloud: desde qué equipo escribió la persona por última vez en cada proyecto (null: navegador o móvil). */
const origins = new Map<string, { deviceId: string | null; at: number }>()

/** Un mensaje llegó al chat de un proyecto desde la app de escritorio `deviceId` (o, sin él, desde un navegador o el móvil). */
export function noteMessageOrigin(projectId: string, deviceId: string | undefined): void {
  if (!cloud() || !projectId) return
  origins.set(projectId, { deviceId: deviceId ?? null, at: Date.now() })
}

/** El equipo desde el que escribe la persona en ese proyecto, si fue con la app de escritorio hace poco. */
export function messageOrigin(projectId?: string): string | undefined {
  const o = projectId ? origins.get(projectId) : undefined
  return o?.deviceId && Date.now() - o.at < ORIGIN_MS ? o.deviceId : undefined
}

/** «Windows · PC-Salon», o solo el nombre. */
const pcLabel = (d: ComputerDeviceInfo): string => (platformName(d.platform) && !d.name.toLowerCase().includes(platformName(d.platform).toLowerCase()) ? `${d.name} (${platformName(d.platform)})` : d.name)

/** kywai cloud: los equipos con «Ratón y teclado» encendido y, de ellos, desde el que escribe el usuario. */
export function computerSummary(projectId?: string): { list: string[]; here?: string } {
  const list = deviceBridge.computerDevices()
  const from = messageOrigin(projectId)
  const here = from ? list.find((d) => d.id === from) : undefined
  return { list: list.map(pcLabel), ...(here ? { here: pcLabel(here) } : {}) }
}

/**
 * kywai cloud: en qué equipo se hace la acción. El que nombra el agente (porque lo dijo el usuario); si no, aquel desde
 * el que escribe la persona; si escribe desde un navegador o el móvil, el que usó hace menos.
 */
export function pickComputer(projectId: string | undefined, equipo: string): ComputerDeviceInfo {
  const list = deviceBridge.computerDevices()
  const names = list.map(pcLabel).join(', ')
  if (!list.length) throw new Error('Ningún equipo tiene «Ratón y teclado» encendido (⚙ → Ajustes → Este PC, en la app de escritorio). Dile al usuario que lo encienda en el equipo que quiere usar, o usa comandos.')
  if (equipo) {
    const pc = matchComputer(list, equipo)
    if (!pc) throw new Error(`No encuentro «${equipo}» entre los equipos con «Ratón y teclado» encendido (${names}). Pregúntale al usuario en cuál lo hago.`)
    return pc
  }
  const from = messageOrigin(projectId)
  if (from) {
    const here = list.find((d) => d.id === from)
    if (here) return here
    throw new Error(`El usuario te escribe desde un equipo que no tiene «Ratón y teclado» encendido. Dile que lo encienda allí (⚙ → Ajustes → Este PC) o que diga en cuál lo haces: ${names}.`)
  }
  return list[0]
}

/** Lo que el usuario siempre confirma, aunque haya dado acceso completo. */
const RISKY = /\b(borr|elimin|papelera|formate|desinstal|pag[aoeu]|compr[ae]|transfer|publi[cq]|env[ií][ae]|mand[ae]|delete|remove|trash|uninstall|format|pay|buy|purchase|checkout|publish|send|post)\w*/i

export function isRisky(...texts: string[]): boolean {
  return texts.some((t) => RISKY.test(t) || /\b(?:contrase[ñn]a|password|passcode|otp|cvv|clave de acceso|c[oó]digo de verificaci[oó]n)\b/i.test(t))
}

/** «Manos libres»: la respuesta del agente escrita encima de la pantalla (no es una herramienta del agente). */
const SAY_NAME = 'ordenador_decir'
/** «Manos libres»: la píldora de estado encima de la pantalla (tampoco es una herramienta del agente). */
const STATE_NAME = 'ordenador_estado'
const STATE_PHASES: StatePhase[] = ['escucha', 'piensa', 'hace', 'hecho', 'error']

/** Pone (o quita, sin texto) la píldora de estado de «Manos libres»: aquí o, en kywai cloud, en el PC de la persona. */
export async function computerState(projectId: string, texto: string, fase: StatePhase, agentName: string): Promise<void> {
  try {
    if (!cloud()) {
      screenState(texto, fase)
      return
    }
    if (!deviceBridge.computerDevices().length) return
    const pc = pickComputer(projectId, '')
    await runOnPc(STATE_NAME, { texto: texto.slice(0, 120), fase }, { agentName, deviceId: pc.id, deviceName: pcLabel(pc) })
  } catch (e) {
    console.warn('[manos libres] no se pudo enseñar el estado', e)
  }
}

/**
 * Escribe la respuesta de «Manos libres» encima de la pantalla: aquí, o en kywai cloud en el PC desde el que escribe la
 * persona (por el puente, como una acción más). Si no hay pantalla, no pasa nada: la respuesta ya está en el chat.
 */
export async function computerSay(projectId: string, text: string, agentName: string): Promise<void> {
  const clean = text.trim()
  if (!clean) return
  try {
    if (!cloud()) {
      await screenSay(clean)
      return
    }
    if (!deviceBridge.computerDevices().length) return
    const pc = pickComputer(projectId, '')
    await runOnPc(SAY_NAME, { texto: clean.slice(0, 600) }, { agentName, deviceId: pc.id, deviceName: pcLabel(pc) })
  } catch (e) {
    console.warn('[manos libres] no se pudo escribir la respuesta en la pantalla', e)
  }
}

/** Escala de la última captura (píxeles del agente → puntos de la pantalla). */
let shotScale = 1

const run = (cmd: string, args: string[], env?: Record<string, string>): Promise<string> =>
  new Promise((ok, ko) => {
    execFile(cmd, args, { timeout: 15_000, windowsHide: true, ...(env ? { env: { ...process.env, ...env } } : {}) }, (err, stdout, stderr) => {
      if (err && (err as NodeJS.ErrnoException).code === 'ENOENT' && cmd === 'xdotool')
        ko(new Error('Falta xdotool en este Linux (sudo apt install xdotool). Con Wayland, el modo sencillo no puede usar el ratón: hace falta el control avanzado.'))
      else if (err) ko(new Error((stderr || err.message).toString().trim().slice(0, 400)))
      else ok(stdout.toString())
    })
  })

const ps = (script: string, env?: Record<string, string>): Promise<string> => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], env)

const KEY_ALIASES: Record<string, string> = {
  enter: 'enter', intro: 'enter', return: 'enter', tab: 'tab', tabulador: 'tab', escape: 'escape', esc: 'escape', espacio: 'space', space: 'space',
  borrar: 'backspace', backspace: 'backspace', suprimir: 'delete', delete: 'delete', supr: 'delete', arriba: 'up', up: 'up', abajo: 'down', down: 'down',
  izquierda: 'left', left: 'left', derecha: 'right', right: 'right', inicio: 'home', home: 'home', fin: 'end', end: 'end', repag: 'pageup', pageup: 'pageup',
  avpag: 'pagedown', pagedown: 'pagedown'
}
const MODS: Record<string, 'cmd' | 'ctrl' | 'alt' | 'shift'> = { cmd: 'cmd', command: 'cmd', meta: 'cmd', win: 'cmd', ctrl: 'ctrl', control: 'ctrl', alt: 'alt', option: 'alt', opcion: 'alt', shift: 'shift', mayus: 'shift', mayús: 'shift' }

export interface KeyCombo {
  mods: ('cmd' | 'ctrl' | 'alt' | 'shift')[]
  /** Tecla con nombre (enter, f5…) o un carácter (a-z, 0-9). */
  key: string
}

/** «cmd+shift+t» → { mods: ['cmd','shift'], key: 't' }. Error si no se entiende. */
export function parseKey(raw: string): KeyCombo {
  const parts = raw.toLowerCase().replace(/\s+/g, '').split('+').filter(Boolean)
  if (!parts.length || parts.length > 4) throw new Error('Tecla no válida')
  const mods: KeyCombo['mods'] = []
  for (const p of parts.slice(0, -1)) {
    const m = MODS[p]
    if (!m) throw new Error(`Modificador no válido: ${p} (usa cmd, ctrl, alt o shift)`)
    if (!mods.includes(m)) mods.push(m)
  }
  const last = parts[parts.length - 1]
  const key = KEY_ALIASES[last] ?? (/^f([1-9]|1[0-2])$/.test(last) ? last : /^[a-z0-9]$/.test(last) ? last : '')
  if (!key) throw new Error(`Tecla no válida: ${last}`)
  return { mods, key }
}

const MAC_CODES: Record<string, number> = {
  enter: 36, tab: 48, escape: 53, space: 49, backspace: 51, delete: 117, up: 126, down: 125, left: 123, right: 124, home: 115, end: 119, pageup: 116, pagedown: 121,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111
}
const WIN_NAMES: Record<string, string> = {
  enter: '{ENTER}', tab: '{TAB}', escape: '{ESC}', space: ' ', backspace: '{BACKSPACE}', delete: '{DELETE}', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}',
  home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}'
}

/** AppleScript de System Events para un atajo. */
export function macKeyScript(k: KeyCombo): string {
  const using = k.mods.length ? ` using {${k.mods.map((m) => `${m === 'cmd' ? 'command' : m === 'ctrl' ? 'control' : m === 'alt' ? 'option' : 'shift'} down`).join(', ')}}` : ''
  const code = MAC_CODES[k.key]
  return `tell application "System Events" to ${code !== undefined ? `key code ${code}` : `keystroke "${k.key}"`}${using}`
}

/** Texto de SendKeys (Windows) para un atajo. La tecla Windows no existe en SendKeys: cmd es ctrl. */
export function winSendKeys(k: KeyCombo): string {
  const prefix = [...new Set(k.mods.map((m) => (m === 'cmd' || m === 'ctrl' ? '^' : m === 'alt' ? '%' : '+')))].join('')
  const key = WIN_NAMES[k.key] ?? (/^f\d+$/.test(k.key) ? `{${k.key.toUpperCase()}}` : k.key)
  return prefix + key
}

/** Nombre de xdotool (Linux). */
export function xdoKey(k: KeyCombo): string {
  const names: Record<string, string> = { enter: 'Return', tab: 'Tab', escape: 'Escape', space: 'space', backspace: 'BackSpace', delete: 'Delete', up: 'Up', down: 'Down', left: 'Left', right: 'Right', home: 'Home', end: 'End', pageup: 'Prior', pagedown: 'Next' }
  const key = names[k.key] ?? (/^f\d+$/.test(k.key) ? k.key.toUpperCase() : k.key)
  return [...new Set<string>(k.mods.map((m) => (m === 'cmd' || m === 'ctrl' ? 'ctrl' : m))), key].join('+')
}

async function pressKey(k: KeyCombo): Promise<void> {
  if (process.platform === 'darwin') await run('osascript', ['-e', macKeyScript(k)])
  else if (process.platform === 'win32')
    await psRun('keys', { keys: winSendKeys(k) }).catch(() => ps(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait($env:KYWAI_KEYS)`, { KYWAI_KEYS: winSendKeys(k) }))
  else await run('xdotool', ['key', xdoKey(k)])
}

/** Pasos y pausa del deslizamiento del ratón hasta el clic (para que se vea llegar, como lo haría una persona). */
const GLIDE_STEPS = 14
const GLIDE_PAUSE_S = 0.018

async function click(x: number, y: number, right: boolean, double: boolean, hands=false): Promise<void> {
  const steps=hands?1:GLIDE_STEPS
  // En puntos de la pantalla (lo que mira el vigía de «Manos libres»): en Windows x,y aún no llevan la escala.
  noteAgentPointer(x, y, Date.now() + steps * GLIDE_PAUSE_S * 1000)
  if (process.platform === 'darwin') {
    // Quartz por JavaScript para Automatización (sin instalar nada): deslizar hasta allí, bajar y subir el botón.
    const down = right ? 3 : 1
    const up = right ? 4 : 2
    const btn = right ? 1 : 0
    const script = [
      "ObjC.import('CoreGraphics');",
      `var p = $.CGPointMake(${x}, ${y});`,
      'function ev(t, b, n) { var e = $.CGEventCreateMouseEvent(null, t, p, b); if (n) $.CGEventSetIntegerValueField(e, 1, n); $.CGEventPost(0, e); }',
      `var o = $.CGEventGetLocation($.CGEventCreate(null)); var tx = p.x, ty = p.y;`,
      `for (var k = 1; k < ${GLIDE_STEPS}; k++) { var f = k / ${GLIDE_STEPS}; f = f * f * (3 - 2 * f); p = $.CGPointMake(o.x + (tx - o.x) * f, o.y + (ty - o.y) * f); ev(5, 0, 0); delay(${GLIDE_PAUSE_S}); }`,
      'p = $.CGPointMake(tx, ty);',
      'ev(5, 0, 0); delay(0.05);',
      `for (var i = 1; i <= ${double ? 2 : 1}; i++) { ev(${down}, ${btn}, i); ev(${up}, ${btn}, i); delay(0.03); }`
    ].join('\n')
    await run('osascript', ['-l', 'JavaScript', '-e', script])
  } else if (process.platform === 'win32') {
    // Las coordenadas ya son píxeles físicos (pantallaSO.ts).
    const [d, u] = right ? [8, 16] : [2, 4]
    const times = double ? 2 : 1
    const fast = await psRun('click', { x: Math.round(x), y: Math.round(y), right, double, steps, pauseMs: Math.round(GLIDE_PAUSE_S * 1000) }).then(
      () => true,
      (e) => { if(hands) throw e;return false }
    )
    if (!fast) await ps(
      [
        "Add-Type -Namespace KywaiPc -Name U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetCursorPos(int x, int y); [DllImport(\"user32.dll\")] public static extern void mouse_event(int f, int x, int y, int d, int e); [DllImport(\"user32.dll\")] public static extern bool SetProcessDPIAware();'",
        '[KywaiPc.U]::SetProcessDPIAware() | Out-Null',
        'Add-Type -AssemblyName System.Windows.Forms',
        `$o = [System.Windows.Forms.Cursor]::Position; $tx = ${Math.round(x)}; $ty = ${Math.round(y)}`,
        `for ($k = 1; $k -lt ${GLIDE_STEPS}; $k++) { $f = $k / ${GLIDE_STEPS}; $f = $f * $f * (3 - 2 * $f); [KywaiPc.U]::SetCursorPos([int]($o.X + ($tx - $o.X) * $f), [int]($o.Y + ($ty - $o.Y) * $f)) | Out-Null; Start-Sleep -Milliseconds ${Math.round(GLIDE_PAUSE_S * 1000)} }`,
        '[KywaiPc.U]::SetCursorPos($tx, $ty) | Out-Null',
        `for ($i = 0; $i -lt ${times}; $i++) { [KywaiPc.U]::mouse_event(${d}, 0, 0, 0, 0); [KywaiPc.U]::mouse_event(${u}, 0, 0, 0, 0); Start-Sleep -Milliseconds 40 }`
      ].join('; ')
    )
  } else {
    await run('xdotool', ['mousemove', String(x), String(y), 'click', ...(double ? ['--repeat', '2'] : []), right ? '3' : '1'])
  }
}

/** Escribe pegando (sirve con acentos y emojis en los tres sistemas); luego deja el portapapeles como estaba. */
async function typeText(text: string): Promise<void> {
  const before = clipboard.readText()
  clipboard.writeText(text)
  try {
    await pressKey({ mods: [process.platform === 'darwin' ? 'cmd' : 'ctrl'], key: 'v' })
    await new Promise((r) => setTimeout(r, 300))
  } finally {
    clipboard.writeText(before)
  }
}

async function openThing(what: string): Promise<string> {
  if (/^https?:\/\//i.test(what)) {
    await shell.openExternal(what)
    return 'web'
  }
  const path = what.startsWith('~') ? join(homedir(), what.slice(1)) : what
  if (isAbsolute(path) && existsSync(path)) {
    const err = await shell.openPath(path)
    if (err) throw new Error(err)
    return 'ruta'
  }
  if (!/^[\p{L}\p{N} ._+&()-]{1,80}$/u.test(what)) throw new Error('No encuentro ese archivo y no parece el nombre de un programa')
  if (process.platform === 'darwin') await run('open', ['-a', what])
  else if (process.platform === 'win32') await psRun('open', { what }).catch(() => ps('Start-Process -FilePath $env:KYWAI_OPEN', { KYWAI_OPEN: what }))
  else await run('gtk-launch', [what]).catch(() => run(what, []).then(() => ''))
  return 'programa'
}

/** La pantalla, con las herramientas del propio sistema (pantallaSO.ts). */
async function capture(): Promise<{ png: Buffer; width: number; height: number }> {
  const shot = await osCapture(SHOT_MAX_WIDTH)
  shotScale = shot.scale
  return shot
}

export type ComputerOutput = string | { text: string; image: { data: string; mimeType: string } }

/** Los textos que lleva una acción (lo que escribe, el menú, las teclas…), para ver si suena a algo que se confirma. */
export function stringsOf(v: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 6 || out.length > 200) return out
  if (typeof v === 'string') out.push(v)
  else if (Array.isArray(v)) for (const x of v) stringsOf(x, out, depth + 1)
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!/token|session|snapshot|capture_id|cursor_id/.test(k)) stringsOf(x, out, depth + 1)
  return out
}

/** Las acciones que lleva un run_steps ({tool, args} o {click: {…}}). Lanza si alguna no está permitida. */
export function stepTools(args: Record<string, unknown>): string[] {
  const steps = args.steps
  if (!Array.isArray(steps) || !steps.length) throw new Error('run_steps necesita «steps»: una lista de {tool, args}')
  if (steps.length > 64) throw new Error('run_steps admite como mucho 64 pasos')
  return steps.map((raw, i) => {
    const st = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
    if (!st) throw new Error(`El paso ${i + 1} no es válido`)
    const name = typeof st.tool === 'string' ? st.tool : Object.keys(st).find((k) => !['wait_for', 'expect', 'timeout_ms', 'args'].includes(k))
    // Un paso que solo comprueba (wait_for / expect) no hace nada.
    if (!name) return 'check'
    if (name === 'run_steps' || !isCuaTool(name)) throw new Error(`El paso ${i + 1} usa «${name}», que kywai no permite aquí`)
    return name
  })
}

/** Cómo se le cuenta al usuario la acción (en el permiso y en la tarea). */
export function actionLabel(accion: string, args: Record<string, unknown>): string {
  const clip = (t: string, n: number): string => (t.length > n ? `${t.slice(0, n)}…` : t)
  const where = typeof args.element_token === 'string' ? `el elemento ${args.element_token}` : typeof args.name === 'string' ? `«${clip(args.name, 60)}»` : Number.isFinite(args.x) ? `(${Math.round(Number(args.x))}, ${Math.round(Number(args.y))})` : ''
  switch (accion) {
    case 'click':
      return `Clic${Number(args.count) === 2 ? ' doble' : args.button === 'right' ? ' derecho' : ''} en ${where || 'la ventana'}`
    case 'double_click':
      return `Doble clic en ${where || 'la ventana'}`
    case 'right_click':
      return `Clic derecho en ${where || 'la ventana'}`
    case 'type_text':
      return `Escribir «${clip(String(args.text ?? ''), 200)}»`
    case 'set_value':
      return `Poner «${clip(String(args.value ?? ''), 200)}» en ${where || 'un campo'}`
    case 'press_key':
      return `Pulsar ${String(args.key ?? '')}`
    case 'hotkey':
      return `Pulsar ${Array.isArray(args.keys) ? args.keys.join('+') : ''}`
    case 'scroll':
      return 'Desplazar la ventana'
    case 'drag':
      return 'Arrastrar'
    case 'launch_app':
      return `Abrir ${String(args.name ?? args.bundle_id ?? args.launch_path ?? 'un programa')}`
    case 'bring_to_front':
      return 'Traer una ventana al frente'
    case 'invoke_menu':
      return `Menú ${Array.isArray(args.path) ? args.path.join(' › ') : ''}`.trim()
    case 'set_window_frame':
      return 'Mover o cambiar el tamaño de una ventana'
    case 'move_cursor':
      return 'Mover el cursor del agente'
    case 'run_steps':
      return `${Array.isArray(args.steps) ? args.steps.length : 0} pasos seguidos`
    case 'get_desktop_state':
      return 'Ver la pantalla'
    default:
      return isCuaReadTool(accion) ? 'Mirar las ventanas' : accion
  }
}

/** Qué se le pide al usuario para una acción de entrada (el texto del permiso). */
function inputAsk(accion: string): Msg {
  if (['type_text', 'set_value'].includes(accion)) return tl('escribir en tu ordenador')
  if (['press_key', 'hotkey'].includes(accion)) return tl('pulsar teclas en tu ordenador')
  if (['launch_app', 'bring_to_front', 'invoke_menu', 'set_window_frame', 'run_steps'].includes(accion)) return tl('manejar los programas de tu ordenador')
  return tl('usar el ratón en tu ordenador')
}

/** Ejecuta una herramienta «ordenador_…»: primero los permisos de kywai, luego la acción en este equipo. */
export async function computerTool(caller: ComputerCaller, name: string, args: Record<string, unknown>): Promise<ComputerOutput> {
  if (!computerAvailable())
    throw new Error(
      cloud()
        ? 'Tu PC no está conectado con «Ratón y teclado» encendido (⚙ → Ajustes → Este PC, en la app de escritorio). Dile al usuario que lo encienda o usa comandos.'
        : 'Aquí no hay pantalla que manejar (un equipo sin escritorio). Usa comandos.'
    )
  const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
  const why = str(args.motivo, 300)
  // kywai cloud: el equipo donde se hace (se elige antes de pedir permiso, y el permiso lo nombra).
  const hands=isHandsFree(caller.runId)
  if(cloud() && hands && !caller.handsDevice && deviceBridge.computerDevices().length>1) throw new Error(tr('No he podido'))
  const pc = cloud() ? (hands && caller.handsDevice ? deviceBridge.computerDevices().find(d=>d.id===caller.handsDevice) : pickComputer(caller.projectId, hands ? '' : str(args.equipo, 80))) : null
  if(cloud() && !pc)throw new Error(tr('No he podido'))
  const where = (what: string): string => (pc ? `${what} · en ${pcLabel(pc)}` : what)
  const careful = caller.access !== 'full'
  const allow = async (action: Msg, what: string, risky: boolean, key: string): Promise<void> => {
    if (!careful && !risky) return
    // Lo que se confirma siempre (borrar, pagar, enviar…) no ofrece «Permitir siempre».
    const answer = await caller.ask(action, [where(what), why ? `Motivo: ${why}` : ''].filter(Boolean).join('\n'), risky ? `ordenador:confirmar:${Date.now()}` : key, !risky)
    if (answer === 'deny') throw new Error('El usuario lo ha denegado. No lo intentes de otra forma y dilo en tu respuesta.')
  }
  const meta: RunMeta = { agentName: caller.agentName, runId: caller.runId, taskId: caller.taskId, note: caller.note, ...(pc ? { deviceId: pc.id, deviceName: pcLabel(pc) } : {}) }
  switch (name) {
    case 'ordenador_accesible':
    case 'ordenador_cancelar':
      if (!isHandsFree(caller.runId)) throw new Error('Se necesita una sesión de Manos libres.')
      if (name === 'ordenador_accesible') await allow(tl('manejar los programas de tu ordenador'), why, isRisky(why), 'ordenador:usar')
      return runComputer(name, args, meta)
    case 'ordenador_senalar':
      // Solo pinta encima de la pantalla (no toca nada): sin permiso. En la nube, lo pinta el PC conectado.
      return runComputer('ordenador_senalar', args, meta)
    case 'ordenador_ayuda': {
      const accion = str(args.accion, 40)
      if (!isCuaTool(accion)) throw new Error('Esa acción no existe')
      return runComputer('ordenador_ayuda', { accion }, meta)
    }
    case 'ordenador_usar': {
      const accion = str(args.accion, 40)
      if (!isCuaTool(accion)) throw new Error(`Acción no válida: ${accion || '(vacía)'}. Usa una de: ${CUA_TOOLS.join(', ')}`)
      const raw = args.args
      if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) throw new Error('«args» debe ser un objeto con los argumentos de la acción')
      const params = { ...((raw as Record<string, unknown>) ?? {}) }
      if (accion === 'run_steps') stepTools(params)
      const label = actionLabel(accion, params)
      const reading = isCuaReadTool(accion)
      if (reading) await allow(tl('ver tu pantalla'), label, false, 'ordenador:ver')
      else await allow(inputAsk(accion), label, isRisky(why, ...stringsOf(params)), 'ordenador:usar')
      const out = await runComputer('ordenador_usar', { accion, args: params }, meta)
      caller.note(`${caller.agentName} · ${where(label)}${why && !reading ? ` · ${why}` : ''}`)
      return out
    }
    case ELEMENTS_TOOL_NAME: {
      const accion = str(args.accion, 40)
      if (!isAdAction(accion)) throw new Error(`Acción no válida: ${accion || '(vacía)'}. Usa una de: ${AD_ACTIONS.join(', ')}`)
      const raw = args.args
      if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) throw new Error('«args» debe ser un objeto con los argumentos de la acción')
      const params = { ...((raw as Record<string, unknown>) ?? {}) }
      const label = elementsLabel(accion, params)
      const reading = isAdReadAction(accion)
      if (reading) await allow(tl('ver tu pantalla'), label, false, 'ordenador:ver')
      else
        await allow(
          ['type', 'set_value', 'clear', 'select'].includes(accion) ? tl('escribir en tu ordenador') : accion === 'press' ? tl('pulsar teclas en tu ordenador') : tl('manejar los programas de tu ordenador'),
          label,
          isRisky(why, label, ...stringsOf(params)),
          'ordenador:usar'
        )
      const out = await runComputer(ELEMENTS_TOOL_NAME, { accion, args: params }, meta)
      caller.note(`${caller.agentName} · ${where(label)}${why && !reading ? ` · ${why}` : ''}`)
      return out
    }
    case NOTIFY_TOOL_NAME: {
      const accion = str(args.accion, 40)
      if (!isNotifyAction(accion)) throw new Error(`Acción no válida: ${accion || '(vacía)'}. Usa una de: ${NOTIFY_ACTIONS.join(', ')}`)
      const raw = args.args
      if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) throw new Error('«args» debe ser un objeto con los argumentos de la acción')
      const params = { ...((raw as Record<string, unknown>) ?? {}) }
      const label = notifyLabel(accion, params)
      const reading = accion === 'list_notifications'
      if (reading) await allow(tl('ver tu pantalla'), label, false, 'ordenador:ver')
      else await allow(tl('manejar los programas de tu ordenador'), label, isRisky(why, label, ...stringsOf(params)), 'ordenador:usar')
      const out = await runComputer(NOTIFY_TOOL_NAME, { accion, args: params }, meta)
      caller.note(`${caller.agentName} · ${where(label)}${why && !reading ? ` · ${why}` : ''}`)
      return out
    }
    case 'ordenador_captura': {
      await allow(tl('ver tu pantalla'), 'Captura de la pantalla', false, 'ordenador:ver')
      const out = await runComputer(name, {}, meta)
      caller.note(`${caller.agentName} · ${tr('ver tu pantalla')}`)
      return out
    }
    case 'ordenador_clic': {
      const x = Number(args.x)
      const y = Number(args.y)
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) throw new Error('x e y deben ser números positivos')
      const double = args.doble === true
      const right = args.boton === 'derecho'
      await allow(tl('usar el ratón en tu ordenador'), `${double ? 'Doble clic' : right ? 'Clic derecho' : 'Clic'} en (${Math.round(x)}, ${Math.round(y)})`, isRisky(why), 'ordenador:usar')
      const out = await runComputer(name, { x, y, boton: right ? 'derecho' : 'izquierdo', doble: double }, meta)
      caller.note(`${caller.agentName} · clic (${Math.round(x)}, ${Math.round(y)})${why ? ` · ${why}` : ''}`)
      return out
    }
    case DEXTER_TOOL_NAME: {
      // «Manos libres» con Dexter (dexter.ts): no lo ve el modelo; lo usa manosLibresVision.ts en lugar de las
      // coordenadas de ordenador_clic cuando sabe qué hay que pulsar.
      const target = str(args.objetivo, 200)
      if (!target) throw new DexterError('fallo', 'Falta qué pulsar')
      const double = args.doble === true
      const right = args.boton === 'derecho'
      const orden = pointerOrder(target, right ? 'derecho' : 'izquierdo', double)
      await allow(tl('usar el ratón en tu ordenador'), orden, isRisky(why, target), 'ordenador:usar')
      const pass = await dexterPass()
      if (!pass) throw new DexterError('sistema', 'El portal aún no tiene Dexter')
      const out = await runComputer(name, { orden, urls: pass.urls, pase: pass.pase, motivo: why }, meta)
      caller.note(`${caller.agentName} · ${orden}${why ? ` · ${why}` : ''}`)
      return out
    }
    case 'ordenador_escribir': {
      const text = typeof args.texto === 'string' ? args.texto.slice(0, 5000) : ''
      if (!text) throw new Error('Falta el texto')
      const shown = text.length > 200 ? `${text.slice(0, 200)}…` : text
      await allow(tl('escribir en tu ordenador'), `Escribir «${shown}»`, isRisky(why), 'ordenador:usar')
      const out = await runComputer(name, { texto: text }, meta)
      caller.note(`${caller.agentName} · «${shown.slice(0, 80)}»`)
      return out
    }
    case 'ordenador_tecla': {
      const combo = parseKey(str(args.tecla, 40))
      const label = [...combo.mods, combo.key].join('+')
      await allow(tl('pulsar teclas en tu ordenador'), `Pulsar ${label}`, isRisky(why), 'ordenador:usar')
      const out = await runComputer(name, { tecla: label }, meta)
      caller.note(`${caller.agentName} · ${label}${why ? ` · ${why}` : ''}`)
      return out
    }
    case 'ordenador_abrir': {
      const what = str(args.que, 500)
      if (!what) throw new Error('Falta qué abrir')
      await allow(tl('abrir algo en tu ordenador'), `Abrir ${what}`, isRisky(why), 'ordenador:usar')
      const out = await runComputer(name, { que: what }, meta)
      caller.note(`${caller.agentName} · ${where(what)}`)
      return out
    }
    default:
      throw new Error(`Herramienta desconocida: ${name}`)
  }
}

/** Quién pide la acción (para la tarea y el botón Parar). */
export interface RunMeta {
  agentName: string
  runId?: string
  taskId?: string
  note?: (text: string) => void
  /** Llega de kywai cloud por «Este PC». */
  remote?: boolean
  /** kywai cloud: el equipo donde se hace (pickComputer). */
  deviceId?: string
  deviceName?: string
  /** «Manos libres» desde kywai cloud: este PC vigila el ratón (si la persona lo coge, se para). */
  handsFree?: boolean
}

/** En Mac, lo que necesita cada acción: ratón y teclado (Accesibilidad), ver (Grabación de pantalla), las dos o nada. */
export function macNeeds(name: string, accion?: string): ('accessibility' | 'screen')[] {
  if (name === 'ordenador_ayuda' || name === 'ordenador_abrir' || name === 'ordenador_senalar' || name === SAY_NAME || name === STATE_NAME) return []
  if (name === ELEMENTS_TOOL_NAME) return process.platform === 'darwin' && adSupported() ? ['accessibility'] : []
  if (name === NOTIFY_TOOL_NAME) return ['accessibility']
  if (name === 'ordenador_captura') return ['screen']
  if (name !== 'ordenador_usar') return ['accessibility']
  if (!accion || ['list_apps', 'get_screen_size', 'get_cursor_position', 'check_permissions'].includes(accion)) return []
  if (accion === 'zoom' || accion === 'get_desktop_state') return ['screen']
  if (['get_window_state', 'verify_state', 'run_steps'].includes(accion)) return ['accessibility', 'screen']
  return ['accessibility']
}

type MacPerm = 'accessibility' | 'screen'

const MAC_PANE: Record<MacPerm, string> = {
  accessibility: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
}
const MAC_KEY = 'mac:kywai-ordenador'
/** Lo que espera la tarea a que actives el permiso (y sigue sola en cuanto lo hagas). */
const MAC_WAIT_MS = 3 * 60_000

/** Lo último que dijo el Mac de cada permiso (refreshMacGrants). */
const macGrants: Record<MacPerm, boolean> = { accessibility: false, screen: false }

async function refreshMacGrants(): Promise<void> {
  const [a, sc] = await Promise.all([macAccessibility(), macScreenAccess()])
  macGrants.accessibility = a
  macGrants.screen = sc
}

/** Abre el ajuste del Mac (con `open`: shell.openExternal solo deja webs). */
function openMacPane(k: MacPerm): void {
  execFile('open', [MAC_PANE[k]], () => {})
}

const macGranted = (k: MacPerm): boolean => macGrants[k]

let macWaiting: Promise<boolean> | null = null
let macMissing: MacPerm[] = []

/**
 * En Mac, si falta Accesibilidad o Grabación de pantalla: el Mac lo pide, sale una tarjeta en «Te necesita» con
 * «Abrir Ajustes» (y «Reabrir kywai» para la Grabación, que el Mac solo aplica al reabrir), y la tarea espera hasta 3
 * minutos: en cuanto lo actives, sigue sola. Si no, el agente lo explica y sigue con lo que pueda.
 */
async function macPermissions(needs: MacPerm[], meta: RunMeta): Promise<void> {
  if (process.platform !== 'darwin') return
  if (needs.length) await refreshMacGrants()
  const missing = needs.filter((k) => !macGranted(k))
  if (!missing.length) return
  if (!macWaiting) {
    macMissing = missing
    // Pedirlo hace que el Mac pregunte y añada kywai a la lista de cada permiso.
    if (missing.includes('accessibility')) await macAccessibility(true)
    if (missing.includes('screen')) await macScreenAccess(true)
    const both = missing.length > 1
    addInbox({
      kind: 'mac-permission',
      key: MAC_KEY,
      title: both
        ? tl('Activa kywai en «Accesibilidad» y «Grabación de pantalla» para que use tu ordenador')
        : missing[0] === 'accessibility'
          ? tl('Activa kywai en «Accesibilidad» para que use el ratón y el teclado')
          : tl('Activa kywai en «Grabación de pantalla» para que vea tus ventanas'),
      detail: tl('Ajustes del Sistema › Privacidad y seguridad: enciende kywai. La tarea espera y sigue sola en cuanto lo actives. La Grabación de pantalla pide reabrir kywai.'),
      ...(meta.taskId ? { taskId: meta.taskId } : {}),
      ...(meta.runId ? { runId: meta.runId } : {}),
      actions: [
        { id: 'cu-mac-open', label: tl('Abrir Ajustes') },
        ...(missing.includes('screen') ? [{ id: 'cu-mac-relaunch', label: tl('Reabrir kywai') }] : []),
        { id: 'dismiss', label: tl('Ahora no') }
      ]
    })
    // Desde kywai cloud la persona no ve «Te necesita» de esta app: se le abre ya el ajuste del Mac.
    if (meta.remote) openMacPane(missing[0])
    macWaiting = (async () => {
      const until = Date.now() + MAC_WAIT_MS
      while (Date.now() < until) {
        await refreshMacGrants()
        if (macMissing.every(macGranted)) return true
        await new Promise((r) => setTimeout(r, 1500))
      }
      return false
    })().finally(() => {
      macWaiting = null
    })
  }
  meta.note?.(`Esperando a que actives kywai en Privacidad y seguridad (${missing.map((k) => (k === 'accessibility' ? 'Accesibilidad' : 'Grabación de pantalla')).join(' y ')})`)
  const ok = await macWaiting
  if (ok && missing.every(macGranted)) {
    resolveInboxWhere((i) => i.key === MAC_KEY, tr('Permiso activado'))
    return
  }
  throw new Error(
    missing.includes('screen')
      ? 'El Mac aún no deja a kywai ver la pantalla. El usuario tiene que activar kywai en Ajustes del Sistema › Privacidad y seguridad › Grabación de pantalla y pulsar «Reabrir kywai» en el aviso de «Te necesita». Díselo en tu respuesta y sigue con lo que puedas.'
      : 'El Mac aún no deja a kywai usar el ratón y el teclado. El usuario tiene que activar kywai en Ajustes del Sistema › Privacidad y seguridad › Accesibilidad (el aviso está en «Te necesita»). Díselo en tu respuesta y sigue con lo que puedas.'
  )
}

onInboxAction('cu-mac-open', () => {
  const k = macMissing.find((m) => !macGranted(m)) ?? macMissing[0] ?? 'accessibility'
  openMacPane(k)
  return tr('Enciende kywai en la lista y vuelve: la tarea sigue sola')
})
onInboxAction('cu-mac-relaunch', () => {
  // Las tareas en marcha quedan como interrumpidas y se pueden reanudar.
  setTimeout(() => {
    app.relaunch()
    app.quit()
  }, 300)
  return tr('Reabriendo kywai…')
})

/**
 * Hace la acción en ESTE equipo (los permisos de kywai ya se pidieron). La usan las tareas de aquí y, con «Este PC»,
 * las de kywai cloud que llegan por el puente.
 */
export async function runComputer(name: string, args: Record<string, unknown>, meta: RunMeta): Promise<ComputerOutput> {
  if (cloud()) return runOnPc(name, args, meta)
  if (meta.runId && (meta.handsFree || isHandsFree(meta.runId))) {
    const id = meta.runId
    if (name === 'ordenador_cancelar') {
      cancelled.add(id)
      if (cancelled.size > 512) cancelled.delete(cancelled.values().next().value!)
      if (dexterRun === id) stopDexter()
      return 'ok'
    }
    const run = () => performComputer(name, args, {...meta,handsFree:true})
    if (name === 'ordenador_captura' || (name === 'ordenador_accesible' && args.op === 'leer')) return run()
    // El cerrojo vive en el equipo físico, incluso con varios proyectos o peticiones de la nube.
    const result = inputQueue.then(run)
    inputQueue = result.then(()=>{},()=>{})
    return result
  }
  return performComputer(name,args,meta)
}
let inputQueue = Promise.resolve()
let dexterRun: string | undefined
const cancelled = new Set<string>()
function checkActive(meta:RunMeta):void {
  if (meta.runId && (cancelled.has(meta.runId) || computerStopped(meta.runId,meta.agentName))) {
    throw new Error(STOPPED_MARK)
  }
}
async function performComputer(name:string,args:Record<string,unknown>,meta:RunMeta):Promise<ComputerOutput>{
  checkActive(meta)
  const accion = name === 'ordenador_usar' || name === 'ordenador_ayuda' || name === ELEMENTS_TOOL_NAME || name === NOTIFY_TOOL_NAME ? String(args.accion ?? '') : undefined
  const stoppedError = (): Error => new Error(`${STOPPED_MARK}: el usuario pulsó «Parar» y cortó el uso de su ordenador. No sigas usándolo, no lo intentes de otra forma y dilo en tu respuesta.`)
  if (computerStopped(meta.runId, meta.agentName)) throw stoppedError()
  // La lectura anticipada no cambia el turno vigilado ni enciende la ventana de acciones.
  const preview = name === 'ordenador_accesible' && args.op === 'leer'
  if (!preview && name !== 'ordenador_ayuda' && name !== 'ordenador_senalar' && name !== SAY_NAME && name !== STATE_NAME) computerStep({ agentName: meta.agentName, ...(meta.runId ? { runId: meta.runId } : {}), ...(meta.remote ? { remote: true } : {}) })
  // «Manos libres»: si la persona coge el ratón, se para todo (como el botón «Parar»).
  if (!preview && meta.runId && (meta.handsFree || isHandsFree(meta.runId))) watchTakeover(meta.runId)
  await macPermissions(macNeeds(name, accion), meta)
  checkActive(meta)
  if (name === 'ordenador_accesible' && meta.handsFree) {
    const check = () => checkActive(meta)
    if (args.op !== 'pulsar' && args.op !== 'escribir') return nativeControls(args, check)
    return nativeControls(args, check, pauseTakeover).finally(agentPointerHere)
  }
  const out = await runHere(name, accion, args, { ...meta, handsFree: !!meta.runId && (meta.handsFree === true || isHandsFree(meta.runId)) })
  if (computerStopped(meta.runId, meta.agentName)) throw stoppedError()
  return out
}

/** kywai cloud: la acción la hace el PC conectado en «Este PC» (bridgeClient.ts → runComputer con remote). */
async function runOnPc(name: string, args: Record<string, unknown>, meta: RunMeta): Promise<ComputerOutput> {
  const pc = deviceBridge.computerDevice(meta.deviceId)
  if (!pc || (meta.deviceId && pc.id !== meta.deviceId)) throw new Error(`${meta.deviceName ?? 'Tu PC'} se desconectó o apagó «Ratón y teclado». No sigas usando el ordenador y dilo en tu respuesta.`)
  const { equipo: _equipo, ...rest } = args
  void _equipo
  const res = await deviceBridge.computer(JSON.stringify({ name, args: rest, agentName: meta.agentName, ...(meta.runId ? { runId: meta.runId } : {}), ...(meta.runId && isHandsFree(meta.runId) ? { manos: true } : {}) }), pc.id)
  let out: ComputerOutput | null = null
  let failed = ''
  await readJobLines(res.body, (l) => {
    const line = l as unknown as { result?: unknown; error?: unknown }
    if (typeof line.error === 'string') failed = line.error
    const r = line.result
    if (typeof r === 'string') out = r
    else if (r && typeof r === 'object') {
      const o = r as { text?: unknown; image?: { data?: unknown; mimeType?: unknown } }
      const img = o.image
      out = img && typeof img.data === 'string' && typeof img.mimeType === 'string' ? { text: String(o.text ?? ''), image: { data: img.data, mimeType: img.mimeType } } : String(o.text ?? '')
    }
  })
  if (failed) {
    // La persona pulsó «Parar» en su PC: se para también la tarea aquí.
    if (failed.includes(STOPPED_MARK) && meta.runId) remoteStopped(meta.runId)
    throw new Error(failed)
  }
  if (out === null) throw new Error(`${pc.name} no contestó a tiempo. Mira la pantalla otra vez antes de seguir.`)
  return out
}

async function runHere(name: string, accion: string | undefined, args: Record<string, unknown>, meta: RunMeta): Promise<ComputerOutput> {
  switch (name) {
    case 'ordenador_senalar': {
      const num = (v: unknown): number | undefined => (Number.isFinite(Number(v)) ? Number(v) * shotScale : undefined)
      const text = typeof args.texto === 'string' ? args.texto.slice(0, 120) : ''
      await screenMark({
        forma: String(args.forma ?? '') as MarkShape,
        x: num(args.x) ?? 0,
        y: num(args.y) ?? 0,
        ...(num(args.ancho) !== undefined ? { ancho: num(args.ancho) } : {}),
        ...(num(args.alto) !== undefined ? { alto: num(args.alto) } : {}),
        ...(text ? { texto: text } : {}),
        ...(Number.isFinite(Number(args.numero)) ? { numero: Number(args.numero) } : {})
      })
      return 'Señalado en la pantalla del usuario.'
    }
    case SAY_NAME: {
      await screenSay(String(args.texto ?? ''))
      return 'Escrito encima de la pantalla.'
    }
    case STATE_NAME: {
      const fase = STATE_PHASES.find((f) => f === args.fase) ?? 'hace'
      screenState(String(args.texto ?? '').slice(0, 120), fase)
      return 'Hecho.'
    }
    case 'ordenador_ayuda': {
      if (!isCuaTool(accion)) throw new Error('Esa acción no existe')
      if (!useCua()) return `En este equipo va el modo sencillo: ${BASIC_HINT}`
      try {
        return await describeCua(accion)
      } catch (e) {
        return `${ACTION_SUMMARY[accion]}. (No se pudo leer la ayuda completa: ${(e as Error).message})`
      }
    }
    case 'ordenador_usar': {
      if (!isCuaTool(accion)) throw new Error('Esa acción no existe')
      const params = (args.args && typeof args.args === 'object' ? args.args : {}) as Record<string, unknown>
      if (useCua()) {
        try {
          const first = cuaStatus().state !== 'ready'
          if (first) meta.note?.('Preparando el control del ordenador (solo la primera vez)')
          return asOutput(await callCua(accion, params))
        } catch (e) {
          // Si el driver no arranca (descarga cortada, sistema raro), la acción básica va por el modo sencillo.
          if (cuaStatus().state !== 'broken') throw e
          meta.note?.(`Control avanzado no disponible: ${cuaStatus().reason}. Sigo con el modo sencillo`)
        }
      }
      return basicAction(accion, params)
    }
    case ELEMENTS_TOOL_NAME: {
      if (!useElements())
        throw new Error(
          adSupported() ? `El control sin ratón no está disponible en este equipo (${adStatus().reason}). Usa ordenador_usar.` : 'En este equipo no hay control sin ratón (va en Windows y Linux): usa ordenador_usar, que en Mac ya trabaja sin quitarle el ratón al usuario.'
        )
      if (adStatus().state !== 'ready') meta.note?.('Preparando el control sin ratón (solo la primera vez)')
      return runElements(String(accion ?? ''), (args.args && typeof args.args === 'object' ? args.args : {}) as Record<string, unknown>)
    }
    case NOTIFY_TOOL_NAME: {
      if (!useNotify()) throw new Error(adNotifySupported() ? `Los avisos no están disponibles en este equipo (${adStatus().reason}).` : 'En este equipo no se pueden leer los avisos del sistema.')
      if (adStatus().state !== 'ready') meta.note?.('Preparando el control sin ratón (solo la primera vez)')
      return runNotifications(String(accion ?? ''), (args.args && typeof args.args === 'object' ? args.args : {}) as Record<string, unknown>)
    }
    case 'ordenador_captura': {
      const shot = await capture()
      return { text: `Pantalla de ${shot.width}×${shot.height} (usa esta escala para ordenador_clic).`, image: { data: shot.png.toString('base64'), mimeType: 'image/png' } }
    }
    case 'ordenador_clic': {
      const x = Math.round(Number(args.x) * shotScale)
      const y = Math.round(Number(args.y) * shotScale)
      const right = args.boton === 'derecho'
      const double = args.doble === true
      // «Manos libres»: el cursor del agente vuela hasta allí antes del clic, para que se vea dónde va a pulsar.
      if (meta.handsFree) await showCursor({ x, y, accion: double ? 'doble' : right ? 'derecho' : 'clic', texto: shortWhy(args.motivo) || (double ? tr('Doble clic') : right ? tr('Clic derecho') : tr('Clic')) }, 0)
      checkActive(meta)
      await click(x, y, right, double,meta.handsFree)
      return 'Hecho. Haz una captura para comprobar el resultado.'
    }
    case DEXTER_TOOL_NAME: {
      const orden = String(args.orden ?? '')
      const urls = Array.isArray(args.urls) ? args.urls.map(String) : []
      if (!orden || !urls.length || typeof args.pase !== 'string') throw new DexterError('fallo', 'Faltan datos para Dexter')
      if (meta.handsFree) await showCursor({ accion: 'clic', texto: shortWhy(args.motivo) || orden }, 0).catch(() => {})
      // Dexter mueve el ratón un rato él solo: el vigía no lo toma por la persona (Dexter vigila eso él mismo).
      pauseTakeover()
      try {
        checkActive(meta)
        dexterRun = meta.runId
        const ms = await dexterPointer({ urls, pase: args.pase, orden })
        return `Hecho con Dexter en ${ms} ms. Haz una captura para comprobar el resultado.`
      } finally {
        dexterRun = undefined
        await agentPointerHere()
      }
    }
    case 'ordenador_escribir': {
      const text = String(args.texto ?? '').slice(0, 5000)
      if (meta.handsFree) await showCursor({ accion: 'escribir', texto: tr('Escribiendo «{texto}»', { texto: `${text.slice(0, 40)}${text.length > 40 ? '…' : ''}` }) }, 0)
      checkActive(meta)
      await typeText(text)
      return 'Escrito.'
    }
    case 'ordenador_tecla': {
      const combo = parseKey(String(args.tecla ?? ''))
      if (meta.handsFree) await showCursor({ accion: 'tecla', texto: tr('Pulsando {tecla}', { tecla: [...combo.mods, combo.key].join('+') }) }, 0)
      checkActive(meta)
      await pressKey(combo)
      return `Pulsado ${[...combo.mods, combo.key].join('+')}.`
    }
    case 'ordenador_abrir': {
      if (meta.handsFree) await showCursor({ accion: 'abrir', texto: tr('Abriendo {que}', { que: String(args.que ?? '').slice(0, 50) }) }, 0)
      checkActive(meta)
      const kind = await openThing(String(args.que ?? '').slice(0, 500))
      return `Abierto (${kind}). Haz una captura si necesitas ver cómo quedó.`
    }
    default:
      throw new Error(`Herramienta desconocida: ${name}`)
  }
}

/** El motivo del agente, corto, para la etiqueta de su cursor. */
function shortWhy(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : ''
}

/** Pinta el cursor del agente y espera a que llegue (lo que tarda su vuelo en la capa). Si no se puede pintar, sigue. */
async function showCursor(c: Parameters<typeof screenCursor>[0], waitMs: number): Promise<void> {
  try {
    screenCursor(c)
  } catch {
    return
  }
  if (waitMs) await new Promise((r) => setTimeout(r, waitMs))
}

/** ¿Se usa Cua Driver en este equipo? (si se rompió, el modo sencillo). */
function useCua(): boolean {
  return cuaSupported() && cuaStatus().state !== 'broken'
}

function asOutput(r: CuaResult): ComputerOutput {
  return r.image ? { text: r.text, image: r.image } : r.text
}

const BASIC_HINT =
  'solo hay get_desktop_state (captura de la pantalla principal), click/double_click/right_click con x,y de esa captura, type_text, press_key, hotkey y launch_app. No hay elementos por nombre (element_token).'

/** Las acciones básicas sin el driver (el modo de antes). */
async function basicAction(accion: CuaTool, a: Record<string, unknown>): Promise<ComputerOutput> {
  switch (accion) {
    case 'get_desktop_state':
    case 'get_window_state': {
      const shot = await capture()
      return { text: `Modo sencillo: captura de la pantalla principal de ${shot.width}×${shot.height}. Para pulsar, click con x,y en esta escala. ${BASIC_HINT}`, image: { data: shot.png.toString('base64'), mimeType: 'image/png' } }
    }
    case 'click':
    case 'double_click':
    case 'right_click': {
      const x = Number(a.x)
      const y = Number(a.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`En el modo sencillo hay que dar x e y de get_desktop_state. ${BASIC_HINT}`)
      await click(Math.round(x * shotScale), Math.round(y * shotScale), accion === 'right_click' || a.button === 'right', accion === 'double_click' || Number(a.count) === 2)
      return 'Hecho. Mira la pantalla con get_desktop_state para comprobarlo.'
    }
    case 'type_text': {
      await typeText(String(a.text ?? '').slice(0, 5000))
      return 'Escrito.'
    }
    case 'press_key':
    case 'hotkey': {
      const raw = accion === 'hotkey' ? (Array.isArray(a.keys) ? a.keys.map(String).join('+') : '') : String(a.key ?? '')
      const combo = parseKey(raw)
      await pressKey(combo)
      return `Pulsado ${[...combo.mods, combo.key].join('+')}.`
    }
    case 'launch_app': {
      const kind = await openThing(String(a.name ?? a.bundle_id ?? a.launch_path ?? '').slice(0, 500))
      return `Abierto (${kind}).`
    }
    default:
      throw new Error(`En este equipo va el modo sencillo y no se puede «${accion}»: ${BASIC_HINT}`)
  }
}
