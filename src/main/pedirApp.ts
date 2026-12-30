// Conectar desde el chat la app que falte (24 dic 2026: que kywai busque las conexiones y cumpla la petición hasta el
// final). Cuando un agente necesita Notion, Gmail, Linear… y no está conectada, el chat enseña un botón «Conectar»: la
// persona inicia sesión en la propia app y la tarea sigue sola. Antes se le mandaba a Ajustes y tenía que pedirlo otra vez.
//
// Va por la conexión directa (appsDirectas.ts, no gasta acciones) si esa app la tiene de un clic; si no, por Composio
// (connectors.ts); y si hace falta algo más (una clave, una app propia, enlazar la cuenta), el botón abre Conectores.
// Aparte (lo conecta index.ts con setAppSource), para que las pruebas lo usen tal cual.
import { APPS_DIRECTAS, type AppDirecta, type ConectarDirecta, type EstadoDirectas } from '@shared/appsDirectas'
import type { ConnectorLink, ConnectorsState } from '@shared/connectors'
import { tl, tr } from '@shared/i18n'
import type { InboxItem } from '@shared/types'
import { addInbox, onInboxAction, resolveInboxWhere } from './inbox'

/** Por dónde se conecta: «ajustes», en Ajustes → Conectores (hace falta algo más que iniciar sesión). */
export type AppVia = 'directa' | 'composio' | 'ajustes'

export interface AppFound {
  via: AppVia
  slug: string
  name: string
  connected: boolean
  /** Los agentes también pueden crear y enviar (borrar está siempre bloqueado). */
  canAct: boolean
}

export interface AppSource {
  /** La app por el nombre que dice un agente («Google Drive», «jira»), o null si kywai no sabe conectarla. */
  find(name: string): Promise<AppFound | null>
  link(app: AppFound): Promise<{ url: string } | { error: string }>
  /** Cómo está ahora; `error`: por qué falló el último intento. */
  check(app: AppFound): Promise<{ connected: boolean; canAct: boolean; error?: string }>
  permit(app: AppFound): Promise<void>
}

export interface AppSourceDeps {
  directas: { estado(): EstadoDirectas; conectar(slug: string): Promise<ConectarDirecta>; permitir(slug: string, act: boolean): Promise<unknown> }
  connectors: { list(query: string, check: boolean): Promise<ConnectorsState>; connect(slug: string): Promise<ConnectorLink>; permission(slug: string, act: boolean): Promise<unknown> }
  /** En kywai Cloud no vale una app que solo deja volver al propio equipo, ni al revés. */
  cloud(): boolean
}

const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** ¿Es esa app? Por su nombre o su identificador, enteros: «Drive» no puede acabar conectando otra cosa. */
const same = (a: { slug: string; name: string }, q: string): boolean => plain(a.slug) === q || plain(a.name) === q

function directOf(q: string): AppDirecta | null {
  return APPS_DIRECTAS.find((a) => same(a, q) || a.composio?.some((c) => plain(c) === q)) ?? null
}

export function createAppSource(d: AppSourceDeps): AppSource {
  const find = async (raw: string): Promise<AppFound | null> => {
    const q = plain(raw)
    if (q.length < 2) return null
    const direct = directOf(q)
    const on = direct && d.directas.estado().connected.find((c) => c.slug === direct.slug && c.status === 'active')
    if (direct && on) return { via: 'directa', slug: direct.slug, name: direct.name, connected: true, canAct: on.canAct }
    const st = await d.connectors.list(raw.trim().slice(0, 60), false)
    const slugs = new Set([q, ...(direct?.composio ?? []).map(plain)])
    const mine = (a: { slug: string; name: string }): boolean => slugs.has(plain(a.slug)) || plain(a.name) === q
    const linked = st.status === 'ok' ? st.connected.find((a) => mine(a) && a.status === 'active') : undefined
    if (linked) return { via: 'composio', slug: linked.slug, name: linked.name, connected: true, canAct: linked.canAct }
    const off = { connected: false, canAct: false }
    if (direct?.modo === 'navegador' && direct.vuelta !== (d.cloud() ? 'local' : 'https')) return { via: 'directa', slug: direct.slug, name: direct.name, ...off }
    const other = st.status === 'ok' ? [...st.connected, ...st.results].find(mine) : undefined
    if (other) return { via: 'composio', slug: other.slug, name: other.name, ...off }
    // Con una clave o una app propia, o sin la cuenta kywai enlazada (ahí hay más de mil): se hace en Conectores.
    if (direct) return { via: 'ajustes', slug: direct.slug, name: direct.name, ...off }
    return st.status === 'none' ? { via: 'ajustes', slug: q.slice(0, 40), name: raw.trim().slice(0, 40), ...off } : null
  }
  return {
    find,
    async link(app) {
      const failed = { error: tr('No pudimos abrir la conexión con {app}. Inténtalo de nuevo en un momento.', { app: app.name }) }
      if (app.via === 'ajustes') return failed
      const r = app.via === 'directa' ? await d.directas.conectar(app.slug) : await d.connectors.connect(app.slug)
      if ('url' in r) return r
      return 'error' in r && !['offline', 'none', 'failed'].includes(r.error) ? { error: r.error } : failed
    },
    async check(app) {
      if (app.via === 'directa') {
        const st = d.directas.estado()
        const c = st.connected.find((x) => x.slug === app.slug && x.status === 'active')
        return { connected: !!c, canAct: c?.canAct === true, ...(st.error && !st.waiting ? { error: st.error } : {}) }
      }
      if (app.via === 'ajustes') {
        const f = await find(app.name)
        return { connected: f?.connected === true, canAct: f?.canAct === true }
      }
      const st = await d.connectors.list('', true)
      const c = st.status === 'ok' ? st.connected.find((x) => x.slug === app.slug && x.status === 'active') : undefined
      return { connected: !!c, canAct: c?.canAct === true }
    },
    async permit(app) {
      // Lo que se conectó en Ajustes puede haber ido por cualquiera de las dos vías.
      const real = app.via === 'ajustes' ? await find(app.name) : app
      if (real?.via === 'directa') await d.directas.permitir(real.slug, true)
      else if (real?.via === 'composio') await d.connectors.permission(real.slug, true)
    }
  }
}

let source: AppSource | null = null
/** La app lo conecta al arrancar (index.ts). */
export function setAppSource(s: AppSource | null): void {
  source = s
}

/** Lo que pide el agente. */
export interface AppAsk {
  projectId: string
  /** La app, como la llama él. */
  app: string
  /** Para qué, en una frase que entienda la persona. */
  why: string
  /** Necesita crear, cambiar o enviar, no solo leer. */
  act: boolean
  agentName: string
  agentId?: string
  runId?: string
  taskId?: string
  taskTitle?: string
}

/** connected: ya está · readonly: conectada, pero la persona solo deja leer · declined: ahora no · unknown: kywai no sabe conectarla. */
export type AppAnswer = 'connected' | 'readonly' | 'declined' | 'unknown'

/** Lo que enseña el chat (ChatAppAsk sin el aviso). */
export interface AppCard {
  ask: AppAsk
  app: AppFound
  error?: string
}

interface Waiting extends AppCard {
  waiters: Array<(a: AppAnswer) => void>
  /** Lo que eligió la persona al pulsar. */
  choice?: 'actuar' | 'leer'
  timer?: ReturnType<typeof setInterval>
}

const open = new Map<string, Waiting>()

type Listener = (card: AppCard, inboxId: string, state: 'pending' | Exclude<AppAnswer, 'unknown'>) => void
let listener: Listener | null = null
/** El chat enseña el botón y lo pone al día (orchestrator.ts). */
export function onAppAskChange(fn: Listener | null): void {
  listener = fn
}

const EVERY: Record<AppVia, number> = { directa: 2000, composio: 4000, ajustes: 8000 }
/** Lo que se sigue mirando tras pulsar «Conectar»: lo mismo que dura el inicio de sesión. */
const WATCH_FOR = 10 * 60_000

function stopWatch(w: Waiting): void {
  if (w.timer) clearInterval(w.timer)
  w.timer = undefined
}

function settle(id: string, answer: Exclude<AppAnswer, 'unknown'>): Waiting | null {
  const w = open.get(id)
  if (!w) return null
  open.delete(id)
  stopWatch(w)
  for (const fn of w.waiters) fn(answer)
  listener?.(w, id, answer)
  return w
}

/** Mira cómo está la app de un aviso y, si ya vale para lo que se pidió, lo cierra. */
async function look(id: string): Promise<void> {
  const w = open.get(id)
  if (!w || !source) return
  const st = await source.check(w.app)
  if (open.get(id) !== w) return
  if (!st.connected) {
    if (!w.timer || !st.error) return
    // No se dio permiso o el servicio falló: se dice en la tarjeta y se puede volver a pulsar.
    stopWatch(w)
    w.error = st.error
    listener?.(w, id, 'pending')
    return
  }
  let canAct = st.canAct
  if (w.ask.act && !canAct && w.choice === 'actuar') {
    await source.permit(w.app)
    canAct = true
    if (open.get(id) !== w) return
  }
  if (w.ask.act && !canAct && w.choice !== 'leer') {
    // Conectada desde Ajustes o desde el aviso, sin decir si puede crear y enviar: falta solo eso.
    if (w.app.connected) return
    stopWatch(w)
    w.app = { ...w.app, connected: true }
    w.error = undefined
    listener?.(w, id, 'pending')
    return
  }
  settle(id, w.ask.act && !canAct ? 'readonly' : 'connected')
  resolveInboxWhere((i) => i.id === id, tr('{app} ya está conectada', { app: w.app.name }))
}

function watch(id: string, w: Waiting): void {
  stopWatch(w)
  const until = Date.now() + WATCH_FOR
  let busy = false
  w.timer = setInterval(() => {
    if (Date.now() > until) return stopWatch(w)
    if (busy) return
    busy = true
    void look(id)
      .catch(() => undefined)
      .finally(() => (busy = false))
  }, EVERY[w.app.via])
  w.timer.unref?.()
}

let looking = false
/** Se miró o se cambió algo en Ajustes → Conectores (por esa vía): lo que esperaba una app que ya está sigue solo. */
export async function appsChanged(via: 'directa' | 'composio'): Promise<void> {
  if (looking) return
  looking = true
  try {
    for (const [id, w] of [...open]) if (w.app.via === via || w.app.via === 'ajustes') await look(id).catch(() => undefined)
  } finally {
    looking = false
  }
}

/**
 * Enseña el botón para conectar la app y espera a que esté. Si ya lo está (y puede actuar, si hace falta), contesta al
 * momento. Si el proyecto ya tiene uno abierto para esa app, espera a ese (no salen dos).
 */
export async function askApp(input: AppAsk): Promise<AppAnswer> {
  if (!source) return 'unknown'
  const app = await source.find(input.app)
  if (!app) return 'unknown'
  if (app.connected && (app.canAct || !input.act)) return 'connected'
  const ask: AppAsk = { ...input, why: input.why.replace(/\s+/g, ' ').trim().slice(0, 200) }
  for (const [id, w] of open) {
    if (w.ask.projectId !== ask.projectId || w.app.slug !== app.slug) continue
    if (ask.act && !w.ask.act) {
      w.ask.act = true
      listener?.(w, id, 'pending')
    }
    return new Promise((resolve) => w.waiters.push(resolve))
  }
  // En el móvil el aviso lleva el enlace. El de la conexión directa se crea al pulsar en el chat (caduca y solo hay uno).
  const link = app.via === 'composio' && !app.connected ? await source.link(app).catch(() => null) : null
  const url = link && 'url' in link ? link.url : undefined
  const item = addInbox({
    kind: 'blocked',
    key: `app:${ask.projectId}:${app.slug}`,
    title: ask.taskTitle
      ? tl('{agentName} necesita usar {app} («{taskTitle}»)', { agentName: ask.agentName, app: app.name, taskTitle: ask.taskTitle })
      : tl('{agentName} necesita usar {app}', { agentName: ask.agentName, app: app.name }),
    detail: [
      ...(ask.why ? [tl('Para qué: {why}', { why: ask.why })] : []),
      url ? tl('Pulsa «Conectar» e inicia sesión en {app}: la tarea seguirá sola.', { app: app.name }) : tl('El botón está en el chat del proyecto: al pulsarlo, la tarea seguirá sola.')
    ],
    projectId: ask.projectId,
    ...(ask.runId ? { runId: ask.runId } : {}),
    ...(ask.taskId ? { taskId: ask.taskId } : {}),
    ...(ask.agentId ? { agentId: ask.agentId } : {}),
    actions: [...(url ? [{ id: 'app-link', label: tl('Conectar'), url }] : []), { id: 'app-decline', label: tl('Ahora no') }]
  })
  return new Promise((resolve) => {
    const known = open.get(item.id)
    if (known) {
      known.waiters.push(resolve)
      return
    }
    const w: Waiting = { ask, app, waiters: [resolve] }
    open.set(item.id, w)
    listener?.(w, item.id, 'pending')
    // El enlace del aviso se puede pulsar en el móvil sin que kywai se entere: se mira desde ya.
    if (url) watch(item.id, w)
  })
}

/** Como askApp, pero sin esperar más de `ms`: 'waiting' si aún no está (el botón sigue en el chat). */
export async function askAppFor(input: AppAsk, ms: number): Promise<AppAnswer | 'waiting'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race<AppAnswer | 'waiting'>([askApp(input), new Promise((r) => (timer = setTimeout(() => r('waiting'), ms)))]).finally(() => clearTimeout(timer))
}

/**
 * La persona pulsó el botón del chat: `actuar` deja también crear y enviar. Devuelve la página donde iniciar sesión, o
 * null si no hay que abrir nada (ya estaba conectada, o se hace en Ajustes → Conectores).
 */
export async function connectAskedApp(inboxId: unknown, act: unknown): Promise<string | null> {
  const w = typeof inboxId === 'string' ? open.get(inboxId) : undefined
  if (!w || !source) throw new Error(tr('Esa tarea ya no espera esta app. Puedes conectarla en Ajustes → Conectores.'))
  const id = inboxId as string
  // En Ajustes aún no ha dicho si puede crear y enviar: si hace falta, se le pregunta al volver.
  w.choice = w.app.via === 'ajustes' && !w.app.connected ? undefined : act === true ? 'actuar' : 'leer'
  if (w.error) {
    w.error = undefined
    listener?.(w, id, 'pending')
  }
  if (w.app.connected) {
    await look(id)
    return null
  }
  if (w.app.via === 'ajustes') {
    watch(id, w)
    return null
  }
  const r = await source.link(w.app)
  if ('error' in r) throw new Error(r.error)
  if (open.get(id) === w) watch(id, w)
  return r.url
}

/** «Ahora no»: el agente sigue sin ella (y lo dice). */
export function declineApp(item: Pick<InboxItem, 'id'>): string {
  const w = settle(item.id, 'declined')
  return w ? tr('{name} sigue sin eso', { name: w.ask.agentName }) : tr('Ese aviso ya no espera nada')
}

/** Lo que se le dice al agente. */
export function appAnswerText(app: string, answer: AppAnswer | 'waiting'): string {
  if (answer === 'connected')
    return `${app} está conectada. Si ya tienes las herramientas de las apps (apps_buscar y apps_usar, o COMPOSIO_*), búscala ahí y sigue. Si no las tienes, acaba tu turno ahora con la línea «CONECTAR: ${app}»: kywai te retoma al momento en esta misma sesión con ellas puestas.`
  if (answer === 'readonly') return `${app} está conectada, pero el usuario solo te deja leer. Haz todo lo que puedas leyendo, no lo rodees por otra vía y di en tu respuesta qué ha quedado sin crear o enviar.`
  if (answer === 'declined')
    return `El usuario no quiere conectar ${app} ahora. No se lo pidas de otra forma ni entres por otra vía: sigue con lo que puedas sin ella y, si sin ella no se puede hacer la tarea, empieza tu respuesta con «BLOQUEADA:» y dilo.`
  if (answer === 'unknown')
    return `kywai no tiene un botón para conectar ${app}. Busca otra vía tú: su servidor MCP oficial (conéctalo con conectar_mcp), su programa de terminal oficial, su API (pide la clave con pedir_secreto o la línea «SECRETO: NOMBRE») o su web en el navegador, si lo tienes.`
  return `El usuario aún no ha conectado ${app}; el botón sigue en el chat. Adelanta lo que puedas sin ella y, si no puedes terminar, acaba tu turno con la línea «CONECTAR: ${app}»: kywai te retoma en esta misma sesión cuando esté.`
}

/** Para el encargo de cada tarea: que pida la app en vez de mandar a la persona a Ajustes. */
export const MISSING_APP_LINE =
  'Si para esta tarea hace falta una app o cuenta del usuario (Notion, Gmail, Google Drive, Linear, Slack…) y no la tienes entre tus herramientas, no lo mandes a Ajustes ni le pidas un token: llama a la herramienta conectar_app de kywai si la tienes, o termina tu respuesta con la línea «CONECTAR: Nombre de la app — para qué» (con «(escribir)» tras el nombre si necesitas crear o enviar, no solo leer). Le sale un botón en el chat, inicia sesión y kywai te retoma en esta misma sesión con la app puesta.'

/** Para quien coordina: lo mismo, que lo encargue en vez de contestar que la conecte y vuelva a pedirlo. */
export const APPS_COORDINATOR_RULE =
  '- Si pide algo de una app o cuenta suya que no está conectada (Notion, Gmail, Drive, Linear…), no le digas que vaya a Ajustes ni que vuelva a pedirlo: encarga la tarea igual, a un agente con herramientas, y di en su descripción que use «conectar_app» (o la línea «CONECTAR: app») si le falta. Al usuario le sale el botón en el chat, inicia sesión y la tarea sigue sola. No montes una API, un token ni un script para eso.'

/** «CONECTAR: Notion (escribir) — para qué» en una línea propia: la app que pide un agente sin la herramienta. */
export function appNeed(text: string): { app: string; why: string; act: boolean } | null {
  const m = /(?:^|\n)[ \t>*_#`]*CONECTAR[ \t]*:[ \t*_`]*([^\n]+)/.exec(text ?? '')
  if (!m) return null
  const [head, ...rest] = m[1].split(/\s+[-–—]\s+|:\s+/)
  const app = head.replace(/\((escribir|leer)\)/i, '').replace(/[«»"*_`]+|[.,;]+\s*$/g, '').replace(/\s+/g, ' ').trim()
  if (plain(app).length < 2 || app.length > 40) return null
  return { app, why: rest.join(' ').replace(/[*_`]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 200), act: /\(escribir\)/i.test(m[1]) }
}

/** Solo para las pruebas. */
export function __clearAppAsksForChecks(): void {
  for (const w of open.values()) stopWatch(w)
  open.clear()
  listener = null
  source = null
}

onInboxAction('app-decline', (i) => declineApp(i))
