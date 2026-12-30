// Cada línea de log del motor lleva el ID de sesión de la conversación para la que trabaja («[sesión <id>]») o
// «[sin sesión]» si no es de ninguna (arranque, ajustes…). Va por contexto asíncrono: lo que lance un envío o una
// tarea (programas de los agentes, temporizadores, promesas) hereda su sesión, aunque abras otra conversación.
// Lo pone conversations.ts (inRunLog) al entrar un mensaje y al empezar cada tarea; ver src/shared/chatSession.ts.
import { AsyncLocalStorage } from 'node:async_hooks'
import { NO_SESSION, isChatSessionId } from '@shared/chatSession'

const scope = new AsyncLocalStorage<string | undefined>()

/** Ejecuta `fn` con ese ID de sesión en sus logs (uno no válido cuenta como «sin sesión»). */
export function withLogSession<T>(session: string | undefined, fn: () => T): T {
  return scope.run(isChatSessionId(session) ? session : undefined, fn)
}

/** El ID de sesión del trabajo en curso, o undefined si no es de ninguna conversación. */
export function logSession(): string | undefined {
  return scope.getStore()
}

/** La marca que encabeza cada línea de log. */
export function logTag(): string {
  const s = scope.getStore()
  return s ? `[sesión ${s}]` : `[${NO_SESSION}]`
}

const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const
const patched = new WeakSet<object>()

/** Pone la marca de sesión delante de cada línea de console.* (una vez por consola). */
export function installSessionLog(c: Pick<Console, (typeof METHODS)[number]> = console): void {
  if (patched.has(c)) return
  patched.add(c)
  for (const m of METHODS) {
    const orig = c[m].bind(c) as (...args: unknown[]) => void
    c[m] = (...args: unknown[]): void => (typeof args[0] === 'string' ? orig(`${logTag()} ${args[0]}`, ...args.slice(1)) : orig(logTag(), ...args))
  }
}
