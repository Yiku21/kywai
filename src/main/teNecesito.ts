// «Te necesito aquí» (idea de SuperBot, MIT, escrita desde cero; el equipo, 18 dic 2026): cuando un agente llega a algo que
// solo puede hacer la persona (iniciar sesión, un código de verificación en dos pasos, un captcha, aceptar algo en
// una web), en vez de pararse y decirlo al final, le pide que lo haga ahora: sale un aviso en «Te necesita» (y en el
// móvil) con «Listo» y «Ahora no puedo», y el agente espera unos minutos. Si es en el navegador de kywai, la página
// se abre ahí y el control pasa a la persona; al pulsar «Listo», el agente lo recupera y sigue.
//
// Aparte: lo del navegador lo hace coworkMcp.ts, así las pruebas usan esto tal cual.
import { addInbox, onInboxAction, resolveInboxWhere } from './inbox'
import { tl, tr } from '@shared/i18n'
import type { InboxItem } from '@shared/types'
import { pageOf } from './pedirSecreto'

export type HandoffPlace = 'navegador' | 'equipo'
export type HandoffAnswer = 'done' | 'declined'

/** Lo que pide el agente. */
export interface HandoffAsk {
  projectId: string
  /** Qué tiene que hacer la persona, en una frase («Inicia sesión en tu cuenta de Google»). */
  what: string
  /** Dónde: en el navegador de kywai o en su equipo (otro programa, el móvil, una llave…). */
  place: HandoffPlace
  /** La página https donde hacerlo, si la hay. */
  url?: string
  agentName: string
  agentId?: string
  runId?: string
  taskId?: string
  taskTitle?: string
}

/** Lo que espera el agente como mucho (Claude corta una herramienta a los 10 min). */
export const HANDOFF_WAIT_MS = 8 * 60 * 1000
/** Veces por tarea: más es que algo no va bien y conviene que lo explique en su respuesta. */
export const MAX_HANDOFFS_PER_TASK = 3

interface Waiting {
  ask: HandoffAsk
  waiters: Array<(a: HandoffAnswer) => void>
}

const open = new Map<string, Waiting>()

type Listener = (ask: HandoffAsk, inboxId: string, state: 'pending' | HandoffAnswer) => void
let listener: Listener | null = null
/** El chat lo cuenta (orchestrator.ts) y coworkMcp.ts devuelve el navegador al agente. */
export function onHandoffChange(fn: Listener | null): void {
  listener = fn
}

function settle(inboxId: string, answer: HandoffAnswer): Waiting | null {
  const w = open.get(inboxId)
  if (!w) return null
  open.delete(inboxId)
  for (const fn of w.waiters) fn(answer)
  listener?.(w.ask, inboxId, answer)
  return w
}

/** «inicia sesión…» → «Inicia sesión…», sin espacios de más y sin pasar de 300 letras. */
export function cleanWhat(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}

/**
 * Enseña el aviso y espera a que la persona pulse «Listo» o «Ahora no puedo». Si la misma tarea ya tiene uno abierto,
 * espera a ese (no salen dos).
 */
export function askHandoff(input: HandoffAsk): Promise<HandoffAnswer> {
  const what = cleanWhat(input.what)
  if (what.length < 5) return Promise.reject(new Error(tr('Falta qué tiene que hacer la persona')))
  const ask: HandoffAsk = { ...input, what, place: input.place === 'equipo' ? 'equipo' : 'navegador', url: pageOf(input.url) }
  for (const w of open.values()) {
    if (ask.taskId && w.ask.taskId === ask.taskId) return new Promise((resolve) => w.waiters.push(resolve))
  }
  const where =
    ask.place === 'navegador'
      ? tl('Hazlo en la pestaña «Navegador» de kywai: el control ya es tuyo y {agentName} espera sin tocar nada.', { agentName: ask.agentName })
      : tl('Hazlo en tu equipo o en tu móvil. {agentName} espera sin tocar nada.', { agentName: ask.agentName })
  const item = addInbox({
    kind: 'blocked',
    key: `te-necesito:${ask.taskId ?? ask.runId ?? ask.projectId}`,
    title: ask.taskTitle
      ? tl('{agentName} te necesita un momento («{taskTitle}»)', { agentName: ask.agentName, taskTitle: ask.taskTitle })
      : tl('{agentName} te necesita un momento', { agentName: ask.agentName }),
    detail: [
      ask.what,
      where,
      ...(ask.url ? [tl('Dónde: {url}', { url: ask.url })] : []),
      tl('Cuando acabes, pulsa «Listo» y {agentName} seguirá solo. Nunca escribas tu contraseña ni el código en el chat.', { agentName: ask.agentName })
    ],
    projectId: ask.projectId,
    ...(ask.runId ? { runId: ask.runId } : {}),
    ...(ask.taskId ? { taskId: ask.taskId } : {}),
    ...(ask.agentId ? { agentId: ask.agentId } : {}),
    actions: [
      { id: 'handoff-done', label: tl('Listo') },
      { id: 'handoff-decline', label: tl('Ahora no puedo') },
      // Enlace: lo abre tu navegador y el aviso sigue abierto.
      ...(ask.url ? [{ id: 'handoff-page', label: tl('Abrir la página'), url: ask.url }] : [])
    ]
  })
  return new Promise((resolve) => {
    const known = open.get(item.id)
    if (known) {
      known.waiters.push(resolve)
      return
    }
    open.set(item.id, { ask, waiters: [resolve] })
    listener?.(ask, item.id, 'pending')
  })
}

/** Como askHandoff, pero sin esperar más de `ms`: 'waiting' si aún no contestó (el aviso sigue abierto). */
export function askHandoffFor(input: HandoffAsk, ms: number): Promise<HandoffAnswer | 'waiting'> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve('waiting'), ms)
    askHandoff(input).then(
      (a) => {
        clearTimeout(timer)
        resolve(a)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      }
    )
  })
}

/** Lo que le contesta la herramienta al agente. */
export function handoffAnswerText(answer: HandoffAnswer | 'waiting', place: HandoffPlace): string {
  if (answer === 'done')
    return place === 'navegador'
      ? 'El usuario dice que ya está y te devuelve el navegador. Compruébalo (navegador_estado o navegador_leer) antes de seguir; si no ha quedado, vuelve a pedirlo una vez diciendo qué falta.'
      : 'El usuario dice que ya está. Compruébalo antes de seguir; si no ha quedado, vuelve a pedirlo una vez diciendo qué falta.'
  if (answer === 'declined')
    return 'El usuario no puede ahora. No lo intentes de otra forma: sigue con lo que puedas sin eso y, si sin eso no se puede hacer la tarea, empieza tu respuesta con «BLOQUEADA:» y di qué tiene que hacer y dónde.'
  return 'El usuario aún no ha contestado; el aviso sigue abierto en «Te necesita». Sigue con lo que puedas sin eso y, si no puedes terminar, empieza tu respuesta con «BLOQUEADA:» y di qué tiene que hacer y dónde.'
}

/** ¿Espera algo esta tarea? */
export function waitingHandoff(taskId: string): boolean {
  for (const w of open.values()) if (w.ask.taskId === taskId) return true
  return false
}

/** La tarea terminó o se paró: lo que esperaba se cierra como «no puede» (y el navegador vuelve a estar libre). */
export function endHandoffsOf(taskId: string): void {
  for (const [id, w] of [...open]) {
    if (w.ask.taskId !== taskId) continue
    settle(id, 'declined')
    resolveInboxWhere((i) => i.id === id, tr('La tarea siguió o terminó'))
  }
}

export function handoffDone(item: Pick<InboxItem, 'id'>): string {
  const w = settle(item.id, 'done')
  return w ? tr('{name} sigue con la tarea', { name: w.ask.agentName }) : tr('Ese aviso ya no espera nada')
}

export function handoffDeclined(item: Pick<InboxItem, 'id'>): string {
  const w = settle(item.id, 'declined')
  return w ? tr('{name} sigue sin eso', { name: w.ask.agentName }) : tr('Ese aviso ya no espera nada')
}

/** Solo para las pruebas. */
export function __clearHandoffsForChecks(): void {
  open.clear()
  listener = null
}

onInboxAction('handoff-done', (i) => handoffDone(i))
onInboxAction('handoff-decline', (i) => handoffDeclined(i))
