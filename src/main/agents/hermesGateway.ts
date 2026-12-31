// El «gateway» de Hermes Agent: «hermes chat» lo enciende si no hay ninguno y él se apaga solo tras 10 minutos sin
// uso (gateway.unmanaged_idle_exit_seconds). Volver a encenderlo lleva de 13 a 35 s (medido el 23 nov con 2 CPU, como
// un espacio de kywai cloud): eso se comía los 25 s de la respuesta al momento y una pregunta sencilla pasaba al plan
// completo, un minuto en total. Aquí se enciende ANTES de poner el tope y, en la nube, se mantiene despierto mientras
// kywai esté abierto en el navegador, o siempre si el Hermes del espacio usa el OmniRoute del espacio. Si no, al cerrarse
// Hermes lo apaga él solo como siempre (y no si tiene trabajo: rutinas o tareas suyas), así no se queda gastando memoria.
import { tmpdir } from 'node:os'
import { runCli } from './spawn'
import { secretScope } from './secretScope'
import { EMPTY_USAGE, type JsonlParser } from './types'
import { getConfig } from '../config'

/** Menos que los 10 minutos tras los que Hermes apaga el gateway: tocarlo antes lo mantiene encendido. */
export const HERMES_GATEWAY_TOUCH_MS = 5 * 60_000
/** Lo que puede tardar en encenderse (en un espacio frío, más de medio minuto). */
const ATTACH_TIMEOUT_S = 90

let lastTouch = 0
let pending: Promise<boolean> | null = null
let seen = false

/** El Hermes de este equipo trabaja con gateway: ya contestó a «gateway attach» desde que se abrió kywai. */
export const hermesGatewaySeen = (): boolean => seen

/** Hermes acaba de usarse (una consulta también mantiene el gateway encendido). */
export function noteHermesUse(now = Date.now()): void {
  lastTouch = Math.max(lastTouch, now)
}

/** Si toca despertar el gateway: lleva tiempo sin uso y podría estar apagado o apagándose. */
export function gatewayNeedsTouch(now: number, last: number, touchMs = HERMES_GATEWAY_TOUCH_MS): boolean {
  return now - last >= touchMs
}

/**
 * «hermes gateway attach --recover»: si el gateway no está listo, lo enciende como lo haría «hermes chat» (con su
 * apagado solo tras 10 min); si ya lo está, solo cuenta como uso. Lo que escribe incluye un ticket de un solo uso que
 * caduca en 30 s: no se guarda ni se enseña.
 */
function attach(): Promise<boolean> {
  const quiet: JsonlParser = {
    line: () => undefined,
    raw: () => undefined,
    finish: (o) => ({ ok: o.code === 0 && !o.cancelled && !o.spawnError, text: '', usage: { ...EMPTY_USAGE } })
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), (ATTACH_TIMEOUT_S + 15) * 1000)
  return secretScope.run({}, () =>
    runCli({ command: 'hermes', args: ['gateway', 'attach', '--recover', '--timeout', String(ATTACH_TIMEOUT_S)], cwd: tmpdir(), stdin: '', signal: ctrl.signal, parser: quiet })
  )
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => clearTimeout(timer))
}

let attachImpl: () => Promise<boolean> = attach
/** Solo para las pruebas. */
export function setGatewayAttach(fn: () => Promise<boolean>): void {
  attachImpl = fn
  lastTouch = 0
  pending = null
  seen = false
}

/**
 * Deja el gateway de Hermes listo. Si se usó hace poco no hace nada (0 s); si no, lo despierta (≈1 s si ya estaba
 * encendido, 10-35 s si estaba apagado). Varias llamadas a la vez esperan a la misma. false si no se pudo (un Hermes
 * antiguo sin «gateway attach», o no instalado): entonces «hermes chat» lo enciende él, como antes.
 */
export function warmHermesGateway(now = Date.now()): Promise<boolean> {
  if (!gatewayNeedsTouch(now, lastTouch)) return Promise.resolve(true)
  if (pending) return pending
  pending = attachImpl()
    .then((ok) => {
      // Si no se pudo, tampoco se reintenta en cada mensaje (cada intento es un programa que arranca): en 5 min.
      noteHermesUse()
      if (ok) seen = true
      return ok
    })
    .finally(() => {
      pending = null
    })
  return pending
}

const CLOUD = process.env['KYWAI_CLOUD'] === '1'
let viewers = 0
let keepTimer: NodeJS.Timeout | null = null

/**
 * Alguien tiene kywai abierto (una conexión de /api/events: el navegador en kywai cloud o la ventana de la app de
 * escritorio). Si el equipo tiene a Hermes, su gateway se enciende ya en segundo plano y se le toca cada 5 min mientras
 * haya alguna pantalla abierta, así la primera pregunta no espera su arranque. Devuelve la función para cuando esa
 * pantalla se cierra. Antes solo en la nube; desde el 17 dic 2026 también en el escritorio («mientras tenga la
 * app abierta, que se quede encendido»). `enabled` en false lo apaga (pruebas).
 */
export function hermesViewerOpened(teamUsesHermes: () => boolean = defaultTeamUsesHermes, enabled = true): () => void {
  if (!enabled) return () => undefined
  const touch = (): void => {
    try {
      if (teamUsesHermes()) void warmHermesGateway()
    } catch {
      /* sin configuración todavía: nada que despertar */
    }
  }
  viewers++
  touch()
  if (!keepTimer) {
    keepTimer = setInterval(touch, HERMES_GATEWAY_TOUCH_MS)
    keepTimer.unref?.()
  }
  let open = true
  return () => {
    if (!open) return
    open = false
    viewers = Math.max(0, viewers - 1)
    if (!viewers && keepTimer) {
      clearInterval(keepTimer)
      keepTimer = null
    }
  }
}

export const hermesViewers = (): number => viewers

let alwaysTimer: NodeJS.Timeout | null = null

/**
 * kywai cloud: si el Hermes del espacio trabaja con el OmniRoute del espacio, su gateway tampoco se apaga (25 nov
 * 2026: que se quede abierto). Se despierta ya y se toca cada 5 min aunque no haya ninguna pantalla abierta, así Hermes
 * contesta enseguida a cualquier hora. Cuando deja de usarlo, Hermes lo apaga él solo como siempre.
 */
export function keepHermesGatewayAwake(shouldKeep: () => boolean, cloud = CLOUD): () => void {
  if (!cloud) return () => undefined
  const touch = (): void => {
    try {
      if (shouldKeep()) void warmHermesGateway()
    } catch {
      /* sin configuración todavía: nada que despertar */
    }
  }
  touch()
  if (!alwaysTimer) {
    alwaysTimer = setInterval(touch, HERMES_GATEWAY_TOUCH_MS)
    alwaysTimer.unref?.()
  }
  return () => {
    if (alwaysTimer) clearInterval(alwaysTimer)
    alwaysTimer = null
  }
}

function defaultTeamUsesHermes(): boolean {
  return getConfig().agents.some((a) => a.enabled && a.provider === 'hermes')
}
