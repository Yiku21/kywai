// «Manos libres» (16 dic 2026: «como Freefall: un botón, me escucha, le digo qué hacer y veo cómo mueve el
// ratón»). Las órdenes usan atajos y controles accesibles antes de recurrir a una captura con visión.
//
// Aquí: qué peticiones son de «Manos libres» y el vigía que para todo si la persona coge el ratón (lo mueve lejos de
// donde lo dejó el agente). Parar es lo mismo que el botón «Parar» (computerOverlay.ts).
import { stopComputer } from './computerOverlay'
import { osCursor } from './pantallaSO'

/** Lo que se aleja el ratón de donde lo dejó el agente para entender que lo ha cogido la persona (en puntos). */
export const TAKEOVER_PX = 40
/** Tras mover el agente el ratón, se espera esto antes de vigilar (lo que tarda en llegar). */
const SETTLE_MS = 240
/** Cada cuánto se mira el ratón (fuera de Windows cuesta abrir un programa cada vez: más despacio). */
const POLL_MS = process.platform !== 'win32' ? 400 : 120
/** Sin acciones del agente en este rato, se deja de vigilar (desde la nube, este PC no sabe cuándo acaba). */
const IDLE_MS = 90_000
/** Lo más que dura el vigía de una petición (por si no llega su final). */
const MAX_WATCH_MS = 15 * 60_000

interface Point {
  x: number
  y: number
}

const runs = new Set<string>()
let pointer: { x: number; y: number; at: number } | null = null
let base: Point | null = null
let timer: NodeJS.Timeout | null = null
let watching: { runId: string; since: number } | null = null

/** Esta petición es de «Manos libres». */
export function markHandsFree(runId: string): void {
  runs.add(runId)
}

export function isHandsFree(runId: string | undefined): boolean {
  return !!runId && runs.has(runId)
}

/** El agente acaba de dejar el ratón en (x, y) (puntos de la pantalla). */
export function noteAgentPointer(x: number, y: number, now = Date.now()): void {
  pointer = { x, y, at: now }
}

/**
 * ¿La persona cogió el ratón? Solo cuando el agente ya lo movió y está lejos de donde lo dejó (pasado el rato en que aún
 * llega). Antes de su primer clic no cuenta: mientras hablas es normal tocar el ratón, y eso cortaba la orden recién
 * dada («Detenida» sin haber hecho nada, el equipo 17 dic 2026). Para pararlo antes, «para».
 */
export function userTookOver(p: Point, agent: { x: number; y: number; at: number } | null, _start: Point | null, now: number): boolean {
  if (!agent) return false
  return now - agent.at > SETTLE_MS && Math.hypot(p.x - agent.x, p.y - agent.y) > TAKEOVER_PX
}

/**
 * Dexter mueve el ratón él solo durante un rato (dexter.ts): mientras tanto no se compara con el último sitio donde lo
 * dejó el agente (Dexter vigila él mismo si la persona coge el ratón y para). Al acabar, `agentPointerHere`.
 */
export function pauseTakeover(): void {
  base = null
  pointer = null
}

/** El agente (Dexter) dejó el ratón donde está ahora. */
export async function agentPointerHere(): Promise<void> {
  const p = await osCursor()
  if (p) noteAgentPointer(p.x, p.y)
}

let lastAction = 0
let busy = false

/** Empieza (o sigue) vigilando el ratón mientras una petición de «Manos libres» usa el ordenador. */
export function watchTakeover(runId: string): void {
  lastAction = Date.now()
  if (watching?.runId === runId) return
  stopWatch()
  watching = { runId, since: Date.now() }
  pointer = null
  base = null
  void osCursor().then((p) => {
    if (watching?.runId === runId && !pointer) base = p
  })
  timer = setInterval(() => {
    const now = Date.now()
    if (!watching || now - watching.since > MAX_WATCH_MS || now - lastAction > IDLE_MS) return stopWatch()
    if (busy) return
    busy = true
    void osCursor()
      .then((p) => {
        if (
          p &&
          watching?.runId === runId &&
          (userTookOver(p, pointer, base, Date.now()) || (!pointer && base && Math.hypot(p.x - base.x, p.y - base.y) > TAKEOVER_PX))
        ) {
          stopWatch()
          stopComputer()
        }
      })
      .finally(() => {
        busy = false
      })
  }, POLL_MS)
  timer.unref?.()
}

/** La petición terminó: se deja de vigilar. */
export function handsFreeEnded(runId: string): void {
  runs.delete(runId)
  if (watching?.runId === runId) stopWatch()
}

function stopWatch(): void {
  if (timer) clearInterval(timer)
  timer = null
  watching = null
  pointer = null
  base = null
}

/** Lo que recibe el Agente kywai con cada frase dicha en «Manos libres». */
export function handsFreeBrief(said: string): string {
  // «cmd» vale en los tres sistemas: en Windows y Linux ordenador_tecla lo pulsa como ctrl (y el PC puede no ser este).
  const mod = 'cmd'
  return [
    'Modo «Manos libres»: el usuario te habla en voz alta mientras mira su pantalla. Lo que ha dicho (transcrito, puede tener errores):',
    `«${said}»`,
    '',
    'Hazlo tú en su ordenador con las herramientas «ordenador_…», exactamente lo que pide y nada más: no abras menús, ajustes ni extensiones que no haya pedido.',
    'Elige el camino más corto y seguro, en este orden:',
    `1) Un atajo de teclado con ordenador_tecla cuando lo hay: pestaña nueva = ${mod}+t, cerrar pestaña = ${mod}+w, ventana nueva = ${mod}+n, ir a la barra de direcciones = ${mod}+l, atrás = alt+izquierda, buscar en la página = ${mod}+f, copiar/pegar = ${mod}+c/${mod}+v. Los atajos van al programa que está delante: si delante está otro (kywai, por ejemplo), trae antes el que hace falta con ordenador_abrir por su nombre (p. ej. «chrome»).`,
    '2) ordenador_abrir para abrir un programa por su nombre o una web por su dirección (para buscar algo en Google: https://www.google.com/search?q=lo+que+busca).',
    '3) ordenador_clic solo para lo que no tiene atajo, apuntando al centro del elemento que ves en la última captura.',
    'Después de cada acción te llega la pantalla sola: mira si salió bien y, si no, corrige. Si no tienes ninguna captura y necesitas ver, pide ordenador_captura.',
    'Si lo que dice sigue a lo anterior («no, el de abajo», «ahora escribe…»), continúa desde donde lo dejaste.',
    'Para enseñarle dónde mirar (o si te pide que le expliques algo de su pantalla), usa ordenador_senalar con un círculo, una flecha o números de paso.',
    'Rápido: cada vuelta al modelo cuesta segundos. Si ya sabes varios pasos seguidos sin necesidad de mirar (abrir Chrome y luego cmd+t), pídelos juntos en la misma respuesta.',
    'Si lo oído no va contigo (alguien hablando con otra persona, la tele, ruido), no hagas nada y no contestes nada.',
    'Si no se entiende o es peligroso (pagar, borrar, enviar), no lo hagas y pregúntale. Tu respuesta final sale escrita encima de su pantalla: una frase corta.'
  ].join('\n')
}
