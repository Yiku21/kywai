// «/manual»: un manual paso a paso con capturas (manual.ts), separado de orchestrator.ts tal cual (1.31.0). Usa sus
// piezas importándolas de ahí.
import { randomUUID } from 'node:crypto'
import { statSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { AgentConfig, AgentId, Artifact, Attachment, ChatMessage, Task } from '@shared/types'
import { hasKywaiBrowser } from './agents'
import { computerAvailable } from './computerControl'
import { getConfig } from './config'
import { emit } from './events'
import * as store from './projects'
import { tr, userLanguageName } from '@shared/i18n'
import { currentConversationId, inConversation } from './conversations'
import { addStep, buildManual, dropStep, currentStepOfRun, directOpen, endManual, isFinishPhrase, manualTitle, recordShot, saveManual, startManual, stepFinished, stepPrompt, prettyUrl, type ManualRequest, type ManualSession, type ManualStep } from './manual'
import * as kywaiBrowser from './browser'
import { flushYo, narrate, startYo, stopYo, yoActive } from './manualYo'
import { type Run, agentProblems, findAgent, usable, bestAgentFor, pushMessage, sendDirect } from './orchestrator'

// ---------- «/manual»: un manual paso a paso con capturas (manual.ts) ----------

/** Un paso se pasa a otro agente como mucho estas veces si al suyo se le acaba el límite o la sesión. */
const MAX_STEP_RELAYS = 2

/** Lo que hace falta para repetir un paso con otro agente (por ejecución): lo pedido, cómo se le pidió y los adjuntos. */
interface StepRetry {
  ask: string
  said: string
  prompt: string
  atts: Attachment[]
  relays: number
}
const stepRetries = new Map<string, StepRetry>()

const MANUAL_WORK = 'navegador de kywai páginas web clic formularios menús documentar pasos'

/**
 * Quién hace los pasos: el de la grabación si sigue disponible; si no, el que mejor maneja el navegador de kywai.
 * Se acuerda de los que fallaron por su cuenta (sin cuota, sin sesión, sin programa, en «Mis agentes»): aunque su
 * bloqueo ya haya pasado, solo se vuelven a elegir si no queda otro (antes, a las horas, volvía a elegir a Gemini
 * sin cuota y el paso fallaba otra vez).
 */
function manualAgent(s: ManualSession | null, mode: 'navegador' | 'pc' = s?.mode ?? 'navegador'): AgentConfig | null {
  // En el PC, solo Claude lleva las herramientas ordenador_* en un mensaje directo (el servidor de kywai).
  const fits = (a: AgentConfig): boolean => (mode === 'pc' ? a.provider === 'claude' : hasKywaiBrowser(a.provider))
  const others = mode === 'pc' ? getConfig().agents.filter((a) => !fits(a)).map((a) => a.id) : []
  const failing = new Set([...Object.keys(agentProblems()), ...others])
  const prev = s?.agentId ? findAgent(s.agentId) : undefined
  const prevOk = !!prev && usable(prev) && fits(prev)
  if (prev && prevOk && !failing.has(prev.id)) return prev
  return bestAgentFor(MANUAL_WORK, failing) ?? (prevOk ? prev! : bestAgentFor(MANUAL_WORK, new Set(others)))
}

/**
 * Dónde se hace el paso: en el navegador de kywai si hay ventana de kywai donde trabajan los agentes; si no (kywai
 * Cloud), manejando el PC del usuario si está conectado con «Ratón y teclado»; si tampoco, en ningún sitio.
 */
function stepMode(): 'navegador' | 'pc' | null {
  return kywaiBrowser.browserReady() ? 'navegador' : computerAvailable() ? 'pc' : null
}

/** Sin navegador de kywai ni PC conectado no hay dónde hacer el paso: se dice antes de mandarlo. */
function noBrowserText(): string {
  return tr('Para grabar la guía, tus agentes necesitan el navegador de kywai o tu PC, y ahora no tienen ninguno: trabajan donde no hay ventana de kywai (por ejemplo, en la nube) y tu PC no está conectado con «Ratón y teclado». Enciéndelo en la app de escritorio (Ajustes → Este PC) y vuelve a mandar el mensaje: sigo con este mismo paso.')
}

/** Un archivo que hizo kywai (captura, documento) como entregable del chat. */
export function manualArtifact(projectId: string, rel: string, agentId: AgentId): Artifact | null {
  const abs = join(store.workRoot(projectId), rel)
  let size = 0
  try {
    size = statSync(abs).size
  } catch {
    return null
  }
  const existing = store.findArtifactByPath(projectId, rel)
  const a: Artifact = existing
    ? { ...existing, size, agentId }
    : { id: randomUUID(), projectId, agentId, name: basename(rel), relPath: rel, kind: store.artifactKind(rel), size, createdAt: Date.now() }
  store.upsertArtifact(a)
  emit({ kind: 'artifact.created', artifact: { ...a } })
  return a
}

/** El mensaje que escribiste y la contestación de kywai, sin agente (estado, cancelar, errores). */
function manualReply(projectId: string, clientMessageId: string | undefined, said: string, reply: string, extra: Partial<ChatMessage> = {}): { runId: string } {
  const runId = randomUUID()
  const base = { projectId, runId, createdAt: Date.now() }
  pushMessage({ ...base, id: randomUUID(), ...(clientMessageId ? { clientMessageId } : {}), author: { type: 'user' }, text: said })
  pushMessage({ ...base, id: randomUUID(), author: { type: 'system' }, text: reply, ...extra })
  return { runId }
}

export async function sendManual(
  st: ReturnType<typeof store.getProject>,
  now: ManualSession | null,
  req: ManualRequest | null,
  text: string,
  atts: Attachment[],
  clientMessageId: string | undefined
): Promise<{ runId: string }> {
  const projectId = st.project.id
  const said = text.trim()
  const finish = req?.kind === 'finish' ? req : now && !req ? isFinishPhrase(said) : null
  // «/manual yo»: tras reiniciar kywai, la grabación sigue escuchando tus clics en cuanto escribes en el chat.
  if (now?.quien === 'yo' && !yoActive(now) && kywaiBrowser.browserReady()) startYo(now, yoStepSaid(projectId, now))
  if (req?.kind === 'status') {
    if (!now) return manualReply(projectId, clientMessageId, said, tr('No hay ningún manual grabándose en este chat. Empieza con «/manual» y el primer paso, por ejemplo «/manual abre midominio.com».'))
    const shots = now.steps.reduce((n, x) => n + x.shots.length, 0)
    return manualReply(projectId, clientMessageId, said, tr('Grabando «{title}» ({steps}, {shots}). Dime el siguiente paso o escribe «/manual fin» para crear el documento.', { title: manualTitle(now), steps: countSteps(now.steps.length), shots: countShots(shots) }))
  }
  if (req?.kind === 'cancel') {
    if (!now) return manualReply(projectId, clientMessageId, said, tr('No hay ningún manual grabándose en este chat.'))
    if (yoActive(now)) stopYo()
    endManual(now)
    return manualReply(projectId, clientMessageId, said, tr('Manual cancelado: no se ha creado ningún documento. Las capturas siguen en {dir}.', { dir: now.dir }))
  }
  if (finish) {
    if (!now) return manualReply(projectId, clientMessageId, said, tr('No hay ningún manual grabándose en este chat. Empieza con «/manual» y el primer paso, por ejemplo «/manual abre midominio.com».'))
    const running = now.steps.find((x) => x.runId && currentStepOfRun(x.runId))
    if (running) return manualReply(projectId, clientMessageId, said, tr('Aún se está haciendo el paso {n}: en cuanto termine, vuelve a escribir «/manual fin».', { n: running.n }))
    if (yoActive(now)) {
      await flushYo()
      stopYo()
    }
    if (!now.steps.some((x) => x.shots.length)) return manualReply(projectId, clientMessageId, said, tr('El manual aún no tiene capturas: dime al menos un paso (por ejemplo «abre midominio.com») antes de terminarlo.'))
    // La última captura: cómo queda al final.
    const last = now.steps[now.steps.length - 1]
    try {
      const shot = await kywaiBrowser.markForAgent()
      if (last) await recordShot(now, last, shot, { action: 'resultado' })
    } catch {
      /* sin navegador: el documento sale con lo que hay */
    }
    const built = await buildManual(now, finish.title || undefined)
    endManual(now)
    const agent = manualAgent(now)
    const runId = randomUUID()
    const base = { projectId, runId, createdAt: Date.now() }
    pushMessage({ ...base, id: randomUUID(), ...(clientMessageId ? { clientMessageId } : {}), author: { type: 'user' }, text: said })
    const author = agent?.id ?? now.agentId
    const ids = author ? [built.pdf, built.html, built.md, built.spec].filter((p): p is string => !!p).map((rel) => manualArtifact(projectId, rel, author)?.id).filter((id): id is string => !!id) : []
    const msg = [
      tr('Manual listo: «{title}» ({steps}, {shots} con la marca de dónde pulsar). Tienes el documento con diseño (se abre en cualquier navegador y se comparte tal cual){pdf}.', {
        title: manualTitle(now),
        steps: countSteps(built.steps),
        shots: countShots(built.shots),
        pdf: built.pdf ? tr(' y su PDF') : ''
      }),
      tr('También va en Markdown, con los pasos para reproducir, para pegarlo en el repositorio o en una issue.'),
      built.spec ? tr('Y una prueba que repite los mismos pasos: pide a un agente «ejecuta la prueba {file}» para comprobar que sigue funcionando.', { file: built.spec }) : '',
      now.steps.some((x) => x.shots.some((sh) => sh.blurred)) ? tr('Los correos, teléfonos y tarjetas que se veían están difuminados en las capturas.') : ''
    ]
      .filter(Boolean)
      .join('\n\n')
    if (author) pushMessage({ ...base, id: randomUUID(), author: { type: 'agent', agentId: author }, text: msg, ...(ids.length ? { artifactIds: ids } : {}) })
    else pushMessage({ ...base, id: randomUUID(), author: { type: 'system' }, text: `${msg}\n\n${[built.pdf ?? built.html, built.md, built.spec].filter(Boolean).join('\n')}` })
    return { runId }
  }
  // «/manual yo»: lo haces tú y kywai graba.
  if ((req?.kind === 'start' && req.yo) || (now?.quien === 'yo' && !req)) return sendYo(st, now, req?.kind === 'start' ? req.rest : said, said, clientMessageId)
  // Empezar (o, si ya graba, «/manual <paso>» es un paso más).
  let s = now
  let ask = req?.kind === 'start' ? req.rest : said
  const mode = stepMode()
  if (!mode) return manualReply(projectId, clientMessageId, said, noBrowserText(), { tone: 'error' })
  if (!s) {
    const agent = manualAgent(null, mode)
    if (!agent) throw new Error(noAgentText(mode))
    s = startManual({ projectId, conversationId: currentConversationId(projectId), root: store.workRoot(projectId), lang: userLanguageName() })
    s.agentId = agent.id
    if (!ask) {
      return manualReply(
        projectId,
        clientMessageId,
        said,
        tr('Grabando un manual nuevo. Dime los pasos uno a uno (escritos o por voz), por ejemplo «abre midominio.com» y luego «entra en Ajustes»: los hago en el navegador de kywai y capturo cada uno marcando dónde se pulsa. Cuando acabes, escribe «termina el manual» (y un título si quieres).')
      )
    }
  }
  if (!ask && !atts.length) return manualReply(projectId, clientMessageId, said, tr('Dime el siguiente paso del manual, por ejemplo «pulsa Nuevo contacto».'))
  ask = ask.slice(0, 2000)
  s.mode = mode
  if (s.quien === 'yo') {
    if (yoActive(s)) {
      await flushYo()
      stopYo()
    }
    s.quien = 'agente'
  }
  const first = s.steps.length === 0
  const intro = first ? tr('Grabando un manual: cada mensaje que mandes en este chat será el paso siguiente. Cuando acabes, escribe «termina el manual».') : ''
  // Abrir una dirección lo hace kywai al momento, sin agente.
  const url = mode === 'navegador' ? directOpen(ask) : null
  if (url) {
    const runId = randomUUID()
    const base = { projectId, runId, createdAt: Date.now() }
    pushMessage({ ...base, id: randomUUID(), ...(clientMessageId ? { clientMessageId } : {}), author: { type: 'user' }, text: said })
    const step = addStep(s, ask)
    let rel: string | null = null
    let fail = ''
    try {
      kywaiBrowser.useByAgent({ taskId: `manual:${s.id}`, agentName: 'kywai', taskTitle: tr('Manual paso a paso') }, tr('abre una página'))
      await kywaiBrowser.goForAgent(url)
      rel = await recordShot(s, step, await kywaiBrowser.markForAgent(), { action: 'abrir' })
    } catch (e) {
      fail = (e as Error).message
    }
    const author = s.agentId ?? manualAgent(s)?.id
    if (!rel || !author) {
      step.failed = true
      step.note = fail || tr('No se pudo abrir la página')
      saveManual(s)
      pushMessage({ ...base, id: randomUUID(), author: { type: 'system' }, tone: 'error', text: tr('No pude abrir {url}: {why}', { url, why: fail || tr('sin captura') }) })
      return { runId }
    }
    step.note = tr('Abre {url} en el navegador.', { url: prettyUrl(kywaiBrowser.browserState().url || url) })
    saveManual(s)
    const art = manualArtifact(projectId, rel, author)
    pushMessage({
      ...base,
      id: randomUUID(),
      author: { type: 'agent', agentId: author },
      text: [intro, tr('Paso {n} · Abierta {url}. Dime el siguiente paso.', { n: step.n, url: prettyUrl(kywaiBrowser.browserState().url || url) })].filter(Boolean).join('\n\n'),
      ...(art ? { artifactIds: [art.id] } : {})
    })
    return { runId }
  }
  const agent = manualAgent(s)
  if (!agent) throw new Error(noAgentText(mode))
  const continues = s.agentId === agent.id && s.steps.some((x) => x.runId)
  s.agentId = agent.id
  const prompt = stepPrompt({
    n: s.steps.length + 1,
    ask,
    lang: userLanguageName(),
    previous: s.steps.slice(-6).map((x) => x.ask),
    url: mode === 'navegador' ? kywaiBrowser.browserState().url : '',
    pc: mode === 'pc'
  })
  const sent = await sendDirect(st, agent.id, prompt, atts, clientMessageId, undefined, { shown: said, continues, withBrowser: true })
  addStep(s, ask, sent.runId)
  stepRetries.set(sent.runId, { ask, said, prompt, atts, relays: 0 })
  if (intro) pushMessage({ projectId, runId: sent.runId, id: randomUUID(), author: { type: 'system' }, text: intro, createdAt: Date.now() })
  return sent
}

function noAgentText(mode: 'navegador' | 'pc'): string {
  return mode === 'pc'
    ? tr('Para grabar la guía en tu PC hace falta Claude conectado: es el que maneja tu PC desde un mensaje.')
    : tr('Para grabar un manual hace falta Claude, Codex o Gemini en el equipo: son los que usan el navegador de kywai.')
}

const countSteps = (n: number): string => (n === 1 ? tr('1 paso') : tr('{n} pasos', { n }))
const countShots = (n: number): string => (n === 1 ? tr('1 captura') : tr('{n} capturas', { n }))

/** Terminó el paso de un manual: su texto se guarda y se dice cuántas capturas lleva. */
export function manualStepDone(run: Run, ts: Task[], ok: boolean): void {
  const t = ts[0]
  const r = stepFinished(run.id, t?.result ?? t?.error ?? '', ok && t?.status === 'done')
  if (!r) return
  const { step } = r
  const retry = stepRetries.get(run.id)
  stepRetries.delete(run.id)
  const say = (text: string): void => pushMessage({ id: randomUUID(), projectId: run.projectId, runId: run.id, author: { type: 'system' }, text, createdAt: Date.now() })
  // El agente no podía (sin cuota, sin sesión, sin programa): no es culpa de cómo se pidió el paso. Otro agente que
  // use el navegador de kywai lo repite solo, con el mismo número; si no hay ninguno, se dice qué pasa de verdad.
  const failedAgent = step.failed && t ? findAgent(t.agentId) : undefined
  if (failedAgent && !usable(failedAgent) && retry) {
    const why = clipWhy(t?.error || tr('no está disponible ahora'))
    const alt = manualAgent(r.session)
    if (alt && alt.id !== failedAgent.id && retry.relays < MAX_STEP_RELAYS && dropStep(r.session, step)) {
      say(tr('{why}. Sigo con el paso {n} usando {name}: no tienes que repetirlo.', { why, n: step.n, name: alt.name }))
      void relayStep(run.projectId, r.session, alt, retry)
      return
    }
    if (dropStep(r.session, step)) {
      say(
        tr('{why}, y no hay otro agente conectado que use el navegador de kywai (Claude, Codex o Gemini). Cuando vuelva a estar disponible, manda otra vez el mismo mensaje y sigo con el paso {n}; o hazlo tú en la pestaña «Navegador» y dime el siguiente.', {
          why,
          n: step.n
        })
      )
      return
    }
  }
  say(
    step.failed
      ? tr('No se pudo hacer el paso {n}. Repítelo con otras palabras o hazlo tú en la pestaña «Navegador» y dime el siguiente.', { n: step.n })
      : tr('Paso {n} guardado en el manual ({shots}). Dime el siguiente o escribe «termina el manual» para crear el documento.', { n: step.n, shots: countShots(step.shots.length) })
  )
}

/** El motivo del agente, en una frase corta y sin punto final (va delante de «. Sigo con…»). */
function clipWhy(why: string): string {
  const one = why.replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '')
  return one.length > 200 ? `${one.slice(0, 199)}…` : one
}

/** Repite un paso con otro agente, en la conversación del manual y sin volver a poner tu mensaje en el chat. */
async function relayStep(projectId: string, s: ManualSession, agent: AgentConfig, retry: StepRetry): Promise<void> {
  try {
    s.agentId = agent.id
    const sent = await inConversation(projectId, s.conversationId, () =>
      sendDirect(store.getProject(projectId), agent.id, retry.prompt, retry.atts, undefined, undefined, { shown: retry.said, withBrowser: true, quiet: true })
    )
    addStep(s, retry.ask, sent.runId)
    stepRetries.set(sent.runId, { ...retry, relays: retry.relays + 1 })
  } catch (e) {
    pushMessage({ id: randomUUID(), projectId, author: { type: 'system' }, tone: 'error', text: tr('No pude pasarle el paso a {name}: {why}', { name: agent.name, why: (e as Error).message }), createdAt: Date.now() })
  }
}

// ---------- «/manual yo»: lo haces tú y kywai graba (manualYo.ts) ----------

/** Cada paso que graba kywai sale en el chat con su captura marcada. */
function yoStepSaid(projectId: string, s: ManualSession): (step: ManualStep, rel: string | null) => void {
  return (step, rel) => {
    const runId = randomUUID()
    const author = s.agentId ?? manualAgent(s)?.id
    const art = rel && author ? manualArtifact(projectId, rel, author) : null
    const text = tr('Paso {n} · {what}', { n: step.n, what: step.ask })
    if (author) pushMessage({ projectId, runId, id: randomUUID(), author: { type: 'agent', agentId: author }, text, createdAt: Date.now(), ...(art ? { artifactIds: [art.id] } : {}) })
    else pushMessage({ projectId, runId, id: randomUUID(), author: { type: 'system' }, text, createdAt: Date.now() })
  }
}

async function sendYo(st: ReturnType<typeof store.getProject>, now: ManualSession | null, rest: string, said: string, clientMessageId: string | undefined): Promise<{ runId: string }> {
  const projectId = st.project.id
  if (!kywaiBrowser.browserReady()) return manualReply(projectId, clientMessageId, said, tr('Para grabar lo que haces hace falta el navegador de kywai, y aquí no hay ventana de kywai (por ejemplo, en la nube). Ábrelo en la app de escritorio y vuelve a escribirlo.'), { tone: 'error' })
  let s = now
  const fresh = !s
  if (!s) {
    s = startManual({ projectId, conversationId: currentConversationId(projectId), root: store.workRoot(projectId), lang: userLanguageName() })
    const agent = manualAgent(null, 'navegador')
    if (agent) s.agentId = agent.id
  }
  const switched = s.quien !== 'yo'
  s.mode = 'navegador'
  s.quien = 'yo'
  saveManual(s)
  if (switched || !yoActive(s)) startYo(s, yoStepSaid(projectId, s))
  emit({ kind: 'browser.state', state: { ...kywaiBrowser.browserState(), reveal: true } })
  const url = directOpen(rest) ?? (/^https?:\/\//i.test(rest) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(rest) ? directOpen(`abre ${rest}`) : null)
  if (url) kywaiBrowser.navigateBrowser(url)
  if (fresh || switched) {
    return manualReply(
      projectId,
      clientMessageId,
      said,
      [
        tr('Grabando lo que haces en el navegador de kywai (la pestaña «Navegador»). Cada clic es un paso con su captura, y lo que escribas en un campo también (las contraseñas salen como ••••). Los correos, teléfonos y tarjetas se difuminan solos.'),
        tr('Lo que escribas aquí mientras tanto se añade como explicación del último paso. Cuando acabes, escribe «termina el manual» (y un título si quieres).'),
        url ? tr('Abriendo {url}…', { url: prettyUrl(url) }) : ''
      ]
        .filter(Boolean)
        .join('\n\n')
    )
  }
  if (url) return manualReply(projectId, clientMessageId, said, tr('Abriendo {url}…', { url: prettyUrl(url) }))
  const step = narrate(s, rest)
  return manualReply(
    projectId,
    clientMessageId,
    said,
    step ? tr('Añadido a la explicación del paso {n}.', { n: step.n }) : tr('Aún no hay pasos: haz algo en la pestaña «Navegador» (por ejemplo, abre una web con la barra) y lo grabo.')
  )
}
