// Pedir un secreto al momento (15 dic 2026): cuando un agente necesita una clave, un token o una contraseña que el
// proyecto no tiene, kywai le enseña al usuario un cuadro para escribirla (en el chat y en «Te necesita»), la guarda
// cifrada en los Secretos del proyecto con su nombre y nota, y el agente sigue con ella. El usuario ya no tiene que ir
// a la pestaña «Secretos» a crearla a mano, y el valor nunca pasa por el chat ni por el agente.
//
// Aparte (lo que guarda lo conecta index.ts con setSecretStore), para que las pruebas lo usen tal cual.
import { addInbox, onInboxAction, openInbox, resolveInboxWhere } from './inbox'
import { tl, tr } from '@shared/i18n'
import type { InboxItem, InboxReplyInput } from '@shared/types'

/** Lo que dice el agente: qué secreto, para qué y (si es solo para una web) cuál. */
export interface SecretAsk {
  projectId: string
  /** Nombre de la variable: MAYÚSCULAS, cifras y _ (GHL_PIT, OPENAI_API_KEY). */
  name: string
  /** Para qué lo necesita (va de nota del secreto). */
  why: string
  /** Solo para esta web (api.openai.com): el agente nunca lo recibe; kywai lo pone en las peticiones a esa web. */
  host?: string
  /**
   * Dónde se saca (https): la página donde el usuario inicia sesión y copia la clave. El cuadro la abre en el navegador
   * de kywai o en el suyo.
   */
  url?: string
  agentName: string
  agentId?: string
  runId?: string
  taskId?: string
  taskTitle?: string
  /** Sale el cuadro aunque ya esté guardada: la que hay no vale o la quiere cambiar. Se sustituye al escribir la nueva. */
  again?: boolean
}

export type SecretAnswer = 'saved' | 'declined'

/** Lo que guarda y consulta los Secretos del proyecto (ProjectSecrets en la app). */
export interface SecretStore {
  has(projectId: string, name: string): boolean
  save(projectId: string, input: { name: string; value: string; note: string; host?: string }): void
  remove(projectId: string, name: string): void
}

let secretStore: SecretStore | null = null
/** La app lo conecta al arrancar con ProjectSecrets. */
export function setSecretStore(s: SecretStore | null): void {
  secretStore = s
}

/** Mismo formato que la pestaña «Secretos» (projectSecrets.ts). */
const NAME_RE = /^[A-Z][A-Z0-9_]{0,63}$/

/** El nombre tal como lo dice un agente («openai api key», «$GHL_PIT») en el formato de los secretos, o '' si no vale. */
export function secretNameOf(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const name = raw
    .trim()
    .replace(/^\$+/, '')
    .replace(/[\s.\-]+/g, '_')
    .toUpperCase()
  return NAME_RE.test(name) ? name : ''
}

/** Una página https para sacar la clave (sin usuario ni contraseña en la dirección) o undefined. */
export function pageOf(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const s = raw.trim().replace(/[).,;»"']+$/, '')
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return undefined
    // Cortada no abre: el enlace para entrar en AWS pasa de 400 letras y sus datos van al final.
    const page = u.toString()
    return page.length > 4000 ? undefined : page
  } catch {
    return undefined
  }
}

/** Una web limpia (api.openai.com) o undefined. */
function hostOf(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  const s = raw.trim().toLowerCase()
  try {
    return new URL(/^[a-z]+:\/\//.test(s) ? s : `https://${s}`).hostname || undefined
  } catch {
    return undefined
  }
}

interface Waiting {
  ask: SecretAsk
  waiters: Array<{ taskId?: string; done: (a: SecretAnswer) => void }>
}

/** Los cuadros abiertos, por id del aviso. */
const open = new Map<string, Waiting>()

/** Tareas a las que ya se les dijo «No la tengo». */
const declinedBy = new Set<string>()
export const secretDeclinedTo = (taskId: string): boolean => declinedBy.has(taskId)

type Listener = (ask: SecretAsk, inboxId: string, state: 'pending' | SecretAnswer) => void
let listener: Listener | null = null
/** El chat enseña el cuadro (orchestrator.ts): un mensaje del agente con el campo para escribirla. */
export function onSecretAskChange(fn: Listener | null): void {
  listener = fn
}

const keyOf = (projectId: string, name: string): string => `secreto:${projectId}:${name}`

function fromKey(key: string | undefined): Waiting | null {
  const m = /^secreto:(.+):([A-Z][A-Z0-9_]{0,63})$/.exec(key ?? '')
  return m ? { ask: { projectId: m[1], name: m[2], why: '', agentName: '' }, waiters: [] } : null
}

function settle(inboxId: string, answer: SecretAnswer): Waiting | null {
  const w = open.get(inboxId)
  if (!w) return null
  open.delete(inboxId)
  for (const x of w.waiters) x.done(answer)
  listener?.(w.ask, inboxId, answer)
  return w
}

/**
 * Enseña el cuadro para escribir el secreto y espera a que el usuario lo guarde o diga que no lo tiene. Si el proyecto
 * ya lo tiene, responde «saved» al momento. Si ya hay un cuadro abierto para ese nombre en el proyecto, espera a ese
 * (no salen dos). El cuadro sigue abierto aunque quien preguntó deje de esperar: lo guardado sirve para la próxima vez.
 */
export function askSecret(input: SecretAsk): Promise<SecretAnswer> {
  const name = secretNameOf(input.name)
  if (!name) return Promise.reject(new Error(tr('Nombre de secreto no válido: usa MAYÚSCULAS, cifras y _ (por ejemplo OPENAI_API_KEY)')))
  if (!secretStore) return Promise.reject(new Error(tr('Los secretos no están disponibles ahora')))
  if (!input.again && secretStore.has(input.projectId, name)) return Promise.resolve('saved')
  const ask: SecretAsk = { ...input, name, why: input.why.replace(/\s+/g, ' ').trim().slice(0, 200), host: hostOf(input.host), url: pageOf(input.url) }
  for (const w of open.values()) {
    if (w.ask.projectId === ask.projectId && w.ask.name === name) return new Promise((resolve) => w.waiters.push({ taskId: ask.taskId, done: resolve }))
  }
  const item = addInbox({
    kind: 'secret',
    key: keyOf(ask.projectId, name),
    title: ask.taskTitle
      ? tl('{agentName} necesita la clave {name} («{taskTitle}»)', { agentName: ask.agentName, name, taskTitle: ask.taskTitle })
      : tl('{agentName} necesita la clave {name}', { agentName: ask.agentName, name }),
    detail: [
      ...(ask.why ? [tl('Para qué: {why}', { why: ask.why })] : []),
      ...(ask.host ? [tl('Solo se usará en {host}: el agente nunca la ve.', { host: ask.host })] : []),
      ...(ask.url ? [tl('Dónde se saca: {url}', { url: ask.url })] : []),
      tl('Escríbela aquí: kywai la guarda cifrada en los Secretos del proyecto como {name} y el agente la usa sin verla. No la pegues en el chat.', { name })
    ],
    projectId: ask.projectId,
    ...(ask.runId ? { runId: ask.runId } : {}),
    ...(ask.taskId ? { taskId: ask.taskId } : {}),
    ...(ask.agentId ? { agentId: ask.agentId } : {}),
    actions: [
      { id: 'secret-save', label: tl('Guardar'), reply: { placeholder: tl('Pega aquí el valor de {name}', { name }), secret: true } },
      { id: 'secret-decline', label: tl('No la tengo') },
      // Enlace: lo abre tu navegador y el aviso sigue abierto (en el chat, también en el navegador de kywai).
      ...(ask.url ? [{ id: 'secret-page', label: tl('Abrir la página'), url: ask.url }] : [])
    ]
  })
  return new Promise((resolve) => {
    const known = open.get(item.id)
    if (known) {
      known.waiters.push({ taskId: ask.taskId, done: resolve })
      return
    }
    open.set(item.id, { ask, waiters: [{ taskId: ask.taskId, done: resolve }] })
    listener?.(ask, item.id, 'pending')
  })
}

/** Como askSecret, pero sin esperar más de `ms`: 'waiting' si aún no contestó (el cuadro sigue abierto). */
export function askSecretFor(input: SecretAsk, ms: number): Promise<SecretAnswer | 'waiting'> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve('waiting'), ms)
    askSecret(input).then(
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

/** Borra un secreto que solo valía una vez (el código para entrar en AWS): guardado, se volvería a usar caducado. */
export function forgetSecret(projectId: string, name: string): void {
  secretStore?.remove(projectId, name)
}

/** El usuario pegó en el chat lo que esperaba un cuadro abierto: se guarda como si lo hubiera escrito en él. */
export function fillSecret(projectId: string, name: string, value: string): boolean {
  for (const [id, w] of open) {
    if (w.ask.projectId !== projectId || w.ask.name !== name) continue
    answerSecret({ id }, { text: value })
    resolveInboxWhere((i) => i.id === id, tr('Guardada como {name} en los Secretos del proyecto', { name }))
    return true
  }
  return false
}

/** Los nombres que esperan todos los cuadros que el usuario ve abiertos, también los de antes de reiniciar kywai. */
export function shownSecretBoxes(projectId: string): string[] {
  return [...new Set(openInbox().flatMap((i) => (i.kind === 'secret' && i.projectId === projectId ? (fromKey(i.key)?.ask.name ?? []) : [])))]
}

/** Como `fillSecret`, con cualquier cuadro que se vea abierto. Lanza el motivo si el valor no se puede guardar. */
export function fillShownBox(projectId: string, name: string, value: string): void {
  const item = openInbox().find((i) => i.key === keyOf(projectId, name))
  if (!item) throw new Error(tr('Ese cuadro ya no espera ninguna clave'))
  const said = answerSecret(item, { text: value })
  resolveInboxWhere((i) => i.id === item.id, said)
}

/** ¿Hay un cuadro abierto para este secreto, lo espere alguien o no? */
export function secretOpen(projectId: string, name: string): boolean {
  return [...open.values()].some((w) => w.ask.projectId === projectId && w.ask.name === name)
}

/** Los cuadros abiertos del proyecto; con `taskId`, solo los que espera esa tarea (aunque su herramienta ya no espere). */
export function openSecrets(projectId: string, taskId?: string): string[] {
  return [...open.values()].filter((w) => w.ask.projectId === projectId && (!taskId || w.ask.taskId === taskId || w.waiters.some((x) => x.taskId === taskId))).map((w) => w.ask.name)
}

/** ¿Ya está guardado en los Secretos del proyecto? Entonces no sale ningún cuadro. */
export function secretSaved(projectId: string, name: string): boolean {
  return !!secretStore?.has(projectId, name)
}

/** Las tareas que esperan este secreto en un cuadro abierto (quien lo abrió puede haber dejado de esperar). */
export function waitingSecret(projectId: string, name: string): string[] {
  for (const w of open.values()) if (w.ask.projectId === projectId && w.ask.name === name) return w.waiters.flatMap((x) => x.taskId ?? [])
  return []
}

/** Cierra el cuadro de este secreto, también el que quedó de antes de reiniciar kywai: el siguiente sale nuevo. */
export function closeSecret(projectId: string, name: string, why: string): void {
  for (const [id, w] of [...open]) if (w.ask.projectId === projectId && w.ask.name === name) settle(id, 'declined')
  resolveInboxWhere((i) => i.key === keyOf(projectId, name), why)
}

/** Se detuvo esta tarea: deja de esperar, y el cuadro que ya no espera nadie se cierra. */
export function dropSecretAsks(taskId: string, why: string): void {
  for (const [id, w] of [...open]) {
    const mine = w.waiters.filter((x) => x.taskId === taskId)
    if (!mine.length) continue
    w.waiters = w.waiters.filter((x) => x.taskId !== taskId)
    for (const x of mine) x.done('declined')
    if (w.waiters.length) continue
    settle(id, 'declined')
    resolveInboxWhere((i) => i.id === id, why)
  }
}

/** El usuario escribió el valor (botón «Guardar» del cuadro, en el chat o en «Te necesita»). Nunca devuelve el valor. */
export function answerSecret(item: Pick<InboxItem, 'id' | 'key'>, input?: InboxReplyInput): string {
  // Tras reiniciar kywai el aviso sigue abierto pero nadie lo espera: se guarda igual (proyecto y nombre van en su clave).
  const w = open.get(item.id) ?? fromKey(item.key)
  if (!w) throw new Error(tr('Ese cuadro ya no espera ninguna clave'))
  const value = input?.text ?? ''
  if (!value.trim()) throw new Error(tr('Escribe el valor en el cuadro (en kywai del ordenador o en la web) y pulsa Guardar'))
  if (!secretStore) throw new Error(tr('Los secretos no están disponibles ahora'))
  // Si no se puede guardar (muy corto, muy largo…), el error sale en el cuadro y sigue abierto para corregirlo.
  secretStore.save(w.ask.projectId, { name: w.ask.name, value, note: w.ask.why, ...(w.ask.host ? { host: w.ask.host } : {}) })
  // Tras reiniciar no hay nadie esperando, pero el cuadro del chat también se cierra.
  if (!settle(item.id, 'saved')) listener?.(w.ask, item.id, 'saved')
  return tr('Guardada como {name} en los Secretos del proyecto', { name: w.ask.name })
}

/** «No la tengo»: el agente sigue sin ella (y lo dice). */
export function declineSecret(item: Pick<InboxItem, 'id' | 'key'>): string {
  const asked = open.get(item.id)
  for (const id of [asked?.ask.taskId, ...(asked?.waiters ?? []).map((x) => x.taskId)]) if (id) declinedBy.add(id)
  const w = settle(item.id, 'declined')
  const old = w ? null : fromKey(item.key)
  if (old) listener?.(old.ask, item.id, 'declined')
  return w?.ask.agentName ? tr('{name} sigue sin esa clave', { name: w.ask.agentName }) : tr('Sigue sin esa clave')
}

/** Se guardó a mano en la pestaña «Secretos» (o se borró el proyecto): los cuadros que lo esperaban se cierran. */
export function secretAdded(projectId: string, name: string): void {
  for (const [id, w] of [...open]) {
    if (w.ask.projectId !== projectId || w.ask.name !== name) continue
    settle(id, 'saved')
    resolveInboxWhere((i) => i.id === id, tr('Guardada en la pestaña «Secretos»'))
  }
}

export interface SecretNeed {
  name: string
  why: string
  url?: string
  again?: boolean
}

// Los modelos no escriben la línea siempre igual (24 dic 2026: «sigue sin mostrar el cuadro»): entre «», en una lista,
// con un icono delante, detrás de una frase o con el nombre en palabras («contraseña de Gmail»). Todo eso abre el cuadro.
const EXACT = '\\p{Lu}[\\p{Lu}\\p{M}\\p{Nd}_]*(?:-[\\p{Lu}\\p{Nd}_]+)*'
const LINE = /^(?:[ \t]*\d{1,2}[.)][ \t]+)?([^\p{L}\p{N}\n]*)(SECRETOS?|Secreto)[ \t*_`]*([:：.]|[-–—](?=[ \t]))[^\p{L}\p{N}\n]*(.*)$/u
const AFTER_SENTENCE = new RegExp(`^(.*?[.:!?…)][*_ \\t]+)(SECRETO[*_\`]*[:：][^\\p{L}\\p{N}\\n]*${EXACT.replace('*(', '{2,}(')}(?![\\p{L}\\p{N}_]).*)$`, 'u')
const NAME_FIRST = new RegExp(`^(${EXACT})(?![\\p{L}\\p{N}_])[*_\`»"”\\])}>]*`, 'u')
const NAME_NEXT = new RegExp(`^[ \\t]*(?:,|/|\\+|(?:y|e|and)(?=[ \\t]))[ \\t$*\`«"]*(${EXACT})(?![\\p{L}\\p{N}_])[*_\`»"”]*`, 'u')
/** Un nombre con palabras solo vale si habla de una clave («SECRETO: el final de la película» no pide nada). */
const ABOUT_KEY = /contrase[ñn]a|clave|token|api|key|password|senha|mot de passe|\bpin\b|c[oó]digo|credencial|secret|usuario/iu
/** Palabras de un informe, no de un nombre. */
const STATE = /^(?:no|ning[uú]n[oa]?s?|nada|sin|ya|ok|est[aá]n?|son|es|fue|hay|guardad\p{L}*|encontrad\p{L}*|cifrad\p{L}*|todas?|todos?|none|not|is|are)$/iu
const DONE_WORD = '(?:guardad|configurad|a[ñn]adid|cread|cargad|conectad|comprobad|verificad|probad)[oa]s?'
const DONE = new RegExp(`^[\\s(:,|\\-–—✅✔]*(?:(?:ya )?(?:est[aá]n? )?${DONE_WORD}|(?:ya |est[aá]n? |ya est[aá]n? )puest[oa]s?|ok|(?:already )?(?:saved|configured|stored))(?!\\p{L})(?! (?:de |para |en marcha))(?:[^.;]|\\.(?=\\S)){0,60}[.)|\\s]*$`, 'iu')
/** Dice que la que hay no vale: no es un informe, y hace falta otra. Solo si habla de la clave, no de «los pagos rechazados». */
const BAD = '(?:no (?:vale|funciona|sirve|es (?:v[aá]lida|correcta|buena))|caducad[oa]|caduc[oó]|vencid[oa]|inv[aá]lid[oa]|incorrect[oa]?|rechazad[oa]|revocad[oa]|expired|invalid|revoked|rejected)(?=\\s*(?:[^\\p{L}\\s]|$|(?:hace|desde|por|y|ya|en|key|token|necesit\\p{L}*|pide)(?!\\p{L})))'
export const BAD_KEY = new RegExp(
  `^[\\s(:,|\\-–—]*(?:(?:la|esa|esta) (?:(?:guardada|clave|que (?:hay|me diste|tengo|guardaste)|actual|anterior|contrase[ñn]a)\\s+){1,2})?(?:(?:ya|est[aá]|ha|es|is|key|was|wrong)\\s+){0,3}${BAD}|hace falta otra|(?:clave|token|contrase[ñn]a|key|la que me diste|la anterior) (?:est[aá] |es |is )?${BAD}|(?<!\\p{L})la (?:rechaz[aó]|ha rechazado)(?!\\p{L})|^[^\\p{L}]*wrong (?:password|key|token)|^[^\\p{L}]*(?:la [^.]{0,25})?(?:da|devuelve|returns|gives) (?:un |an? |error )*40[13]|\\(40[13]\\)`,
  'iu'
)
/** Los nombres de ejemplo con los que se explica el formato. */
// También las palabras sueltas que no son el nombre de ninguna clave: «SECRETO: CODE» sacó el 26 dic 2026 un cuadro
// «Necesito la clave CODE» sin sentido en el espacio de una usuaria.
const EXAMPLE = /^(?:NO|SI|OK|NADA|NONE|NINGUN[OA]?|N_A|NOMBRE|NAME|X+|NOMBRE_DE(?:L|_LA|_LA_CLAVE|L_SECRETO)?|TU_CLAVE|CODE|CODIGO|CLAVE|SECRET|SECRETO|VALUE|VALOR|ID)$/

const bare = (raw: string): string => secretNameOf(raw.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, ''))

/** «contraseña de Gmail» → CONTRASENA_DE_GMAIL. null si no parece un nombre (o si es el propio valor de la clave). */
function spokenName(rest: string): { name: string; after: string } | null {
  // Sin «— para qué» detrás es una frase («SECRETO: la clave ya está guardada»), no una petición.
  const cut = /[ \t]+[-–—][ \t]+|[—–]/u.exec(rest)
  if (!cut) return null
  const said = rest.slice(0, cut.index).replace(/[.\s]+$/, '')
  const words = said.split(/\s+/).filter(Boolean)
  if (!words.length || words.length > 5 || !ABOUT_KEY.test(rest) || words.some((w) => STATE.test(w))) return null
  if (words.some((w) => w.length > 24 || /\d/.test(w))) return null
  const name = bare(said)
  return name ? { name, after: rest.slice(cut.index) } : null
}

/** Lo que pide una línea: qué secretos y qué texto iba antes en ella. */
function lineAsk(line: string): { before: string; needs: SecretNeed[] } | null {
  if (line.length > 6000) return null
  let before = ''
  let m = LINE.exec(line)
  if (!m) {
    const mid = AFTER_SENTENCE.exec(line)
    if (!mid) return null
    before = mid[1]!.trim()
    m = LINE.exec(mid[2]!)
    if (!m) return null
  }
  // «SECRETO: X» entre comillas y con más texto detrás es una frase que habla de la línea, no la línea.
  if (/[«"“]/.test(m[1]!) && /[»"”][^\p{L}\p{N}]*[\p{L}\p{N}]/u.test(m[4]!)) return null
  const rest = m[4]!
  // En plural o con guion («SECRETOS: OK», «Secreto - …») es más fácil que sea un informe: ahí, solo un nombre con «_».
  const loose = m[2] === 'SECRETO' && !/[-–—]/.test(m[3]!)
  const exact = NAME_FIRST.exec(rest)
  let after = exact ? rest.slice(exact[0].length) : ''
  const names: string[] = []
  // «AWS Access Key — …»: la primera palabra en mayúsculas no es el nombre entero.
  const spoken = loose && (!exact || (!exact[1]!.includes('_') && /^[ \t]+\p{L}/u.test(after))) ? spokenName(rest) : null
  if (spoken) {
    names.push(spoken.name)
    after = spoken.after
  } else if (exact && (loose || (m[2] === 'Secreto' && !/[-–—]/.test(m[3]!)) || exact[1]!.includes('_'))) {
    names.push(bare(exact[1]!))
    for (let n = NAME_NEXT.exec(after); n?.[1]!.includes('_'); n = NAME_NEXT.exec(after)) {
      names.push(bare(n[1]!))
      after = after.slice(n[0].length)
    }
  }
  const good = [...new Set(names)].filter((n) => n && !EXAMPLE.test(n))
  if (!good.length) return null
  // «SECRETO: STRIPE_KEY — ya configurada» cuenta cómo quedó: no la pide.
  if (DONE.test(after) && !BAD_KEY.test(after)) return null
  const raw = after.replace(/^[ \t]*(?:[-–—:(,|][ \t]*)?/, '')
  const why = raw.replace(/[)*_`»"”|\s]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 200)
  // La primera dirección https que nombra es la página donde se saca.
  const url = pageOf(/https:\/\/[^\s<>()«»"']+/i.exec(raw)?.[0])
  return { before, needs: good.map((name) => ({ name, why, ...(url ? { url } : {}) })) }
}

/** «SECRETO:» en una línea y el nombre en la siguiente. */
const joined = (text: string): string => text.replace(/^([^\p{L}\p{N}\n]*SECRETO[*_`]*[:：][*_` \t]*)\n+(?=[^\p{L}\p{N}\n]*\p{Lu}[\p{Lu}\p{Nd}]*_)/gmu, '$1 ')

/**
 * Si el agente terminó con «SECRETO: NOMBRE — para qué» (agentes sin la herramienta pedir_secreto, o para seguir con la
 * variable ya puesta en su entorno), el secreto que pide. «Secreto: no lo tengo» no es una petición.
 */
export function secretNeed(text: string): SecretNeed | null {
  for (const line of joined(text ?? '').split('\n')) {
    const ask = lineAsk(line)
    if (ask) return ask.needs[0]!
  }
  return null
}

/**
 * Lo mismo en lo que se dice en el chat (quien coordina, un mensaje directo), con el texto ya sin esa línea. Ahí también
 * se explica cómo es el formato: lo que va en un bloque de código o con «NOMBRE» de ejemplo no pide nada.
 */
export function secretInReply(text: string): { need: SecretNeed; more: string[]; rest: string } | null {
  const needs: SecretNeed[] = []
  let fenced = false
  const rest = joined(text ?? '')
    .split('\n')
    .flatMap((line) => {
      if (/^\s*```/.test(line)) fenced = !fenced
      const ask = fenced ? null : lineAsk(line)
      if (!ask) return [line]
      needs.push(...ask.needs)
      return ask.before ? [ask.before] : []
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!needs.length) return null
  return { need: needs[0]!, more: [...new Set(needs.slice(1).map((n) => n.name))].filter((n) => n !== needs[0]!.name), rest }
}

/** Solo para las pruebas. */
export function __clearSecretAsksForChecks(keepListener = false): void {
  open.clear()
  if (!keepListener) listener = null
}

onInboxAction('secret-save', (i, input) => answerSecret(i, input))
onInboxAction('secret-decline', (i) => declineSecret(i))
