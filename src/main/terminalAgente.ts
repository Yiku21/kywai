// «Abrir en el terminal» (17 dic 2026; idea de Orca, stablyai/orca, MIT: pasar una conversación del chat al terminal
// del agente y volver; nada de su código está copiado). Abre una ventana de terminal en la carpeta donde trabajó el
// agente con su propio programa retomando la misma sesión (`claude --resume <id>` o `codex resume <id>`): sigues tú
// a mano con todo lo que el agente ya leyó e hizo. Al volver al chat, lo siguiente que haga ese agente en el proyecto
// retoma esa misma sesión (takeTerminalHandoff), con lo que hiciste en el terminal.
import { spawn } from 'node:child_process'
import type { ProviderKind } from '@shared/types'
import { findTerminal, terminalArgs } from './linuxDesktop'

const SESSION_RE = /^[0-9a-zA-Z_-]{8,80}$/

/** La orden que retoma la sesión en el CLI del agente, o null si ese programa no sabe retomarla. */
export function resumeCommand(provider: ProviderKind, sessionId: string): string[] | null {
  if (!SESSION_RE.test(sessionId)) return null
  if (provider === 'claude') return ['claude', '--resume', sessionId]
  if (provider === 'codex') return ['codex', 'resume', sessionId]
  return null
}

/** Texto entre comillas simples para bash (la carpeta puede llevar espacios o comillas). */
export const shQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

/** Texto entre comillas dobles de AppleScript. */
const asQuote = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

export interface TerminalLaunch {
  cmd: string
  args: string[]
  /** Windows: los argumentos van tal cual (el «start» de cmd necesita el título entre comillas). */
  verbatim?: boolean
}

/** Cómo abrir una ventana de terminal en `cwd` que ejecute `orden` y se quede abierta. null: no hay terminal. */
export function terminalLaunch(platform: NodeJS.Platform, cwd: string, orden: string[], linuxTerminal: string | null = null): TerminalLaunch | null {
  // Las piezas de la orden son fijas o un id comprobado (letras, cifras, «-» y «_»): no necesitan comillas.
  const line = orden.join(' ')
  if (platform === 'win32') return { cmd: 'cmd.exe', args: ['/d', '/c', 'start', '"kywai"', '/D', `"${cwd.replace(/"/g, '')}"`, 'cmd.exe', '/k', line], verbatim: true }
  if (platform === 'darwin') {
    const script = `cd ${shQuote(cwd)} && ${line}`
    return { cmd: 'osascript', args: ['-e', `tell application "Terminal" to do script ${asQuote(script)}`, '-e', 'tell application "Terminal" to activate'] }
  }
  if (!linuxTerminal) return null
  return { cmd: linuxTerminal, args: terminalArgs(linuxTerminal, `cd ${shQuote(cwd)} && ${line}`) }
}

/** Abre la terminal y no espera a que se cierre. */
export function openTerminal(cwd: string, orden: string[], platform: NodeJS.Platform = process.platform): Promise<void> {
  const launch = terminalLaunch(platform, cwd, orden, platform === 'linux' ? findTerminal() : null)
  if (!launch) return Promise.reject(new Error('no-terminal'))
  return new Promise((resolve, reject) => {
    const child = spawn(launch.cmd, launch.args, { cwd, detached: true, stdio: 'ignore', windowsHide: false, ...(launch.verbatim ? { windowsVerbatimArguments: true } : {}) })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

// ---------- Volver al chat ----------

/** Agentes cuya sesión se pasó al terminal: lo siguiente que hagan en ese proyecto la retoma. */
const handoffs = new Set<string>()
const keyOf = (projectId: string, agentId: string): string => `${projectId}\n${agentId}`

export function markTerminalHandoff(projectId: string, agentId: string): void {
  handoffs.add(keyOf(projectId, agentId))
}

/** ¿Se pasó al terminal? Se mira sin gastarlo. */
export function hasTerminalHandoff(projectId: string, agentId: string): boolean {
  return handoffs.has(keyOf(projectId, agentId))
}

/** La vuelta ya se usó: la siguiente tarea retoma la sesión y lo de después sigue como siempre. */
export function clearTerminalHandoff(projectId: string, agentId: string): void {
  handoffs.delete(keyOf(projectId, agentId))
}
