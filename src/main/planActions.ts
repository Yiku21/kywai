/**
 * Las acciones de quien coordina, comprobadas antes de contestar.
 *
 * Quien coordina no solo escribe un mensaje: en el mismo JSON pide acciones (lanzar un vídeo o una orden de kywai,
 * proponer una rutina, ayudar a conectar un agente, añadir algo a una tarea en marcha, adjuntar un archivo, hacer
 * una pregunta con opciones, dibujar imágenes). Las tareas ya se validaban
 * (plan.ts, «Ajustes de kywai al plan»), pero una acción de las otras que no valía se perdía en silencio: la orden de
 * vídeo que no se entiende, la rutina sin hora, el agente que no existe, la tarea #7 que no está… y el mensaje seguía
 * diciendo «ya está en marcha».
 *
 * Aquí se mira cada una, sin llamar a ningún modelo, con lo que la app sabe de verdad:
 *
 *  - Las que valen se hacen, como siempre.
 *  - Las que no, se le devuelven una vez a quien coordina con el motivo (actionFixRequest) para que las escriba bien,
 *    use otra acción o diga claro que no se puede.
 *  - Si insiste, se quitan y su mensaje sale con el aviso de lo que no se ha hecho (actionLine): nunca cuenta como
 *    «en marcha» algo que no ha empezado.
 *
 * La comprobación de cada acción (qué vale aquí y ahora) la pone el motor: orchestrator.ts, `planActionChecks`.
 */
import { BUILTIN_COMMANDS } from '@shared/chatCommands'
import { tr } from '@shared/i18n'
import { type PlanAddition, type PlanLoss } from './plan'
import { PLANNED_COMMANDS, commandNeeds } from './plannedCommands'

export type ActionKind = 'command' | 'routine' | 'connect' | 'addTo' | 'files' | 'questions'

/** Por qué no se puede hacer una acción. */
export type ActionFault =
  | 'command-unknown'
  | 'command-user'
  | 'command-incomplete'
  | 'routine-invalid'
  | 'connect-unknown'
  | 'connect-local'
  | 'add-unknown'
  | 'add-agent'
  | 'add-invalid'
  | 'file-missing'
  | 'question-invalid'

/** Rutas fijas: las órdenes de kywai que lanza quien coordina desde su plan (su ficha, en plannedCommands.ts). */
export { PLANNED_COMMANDS }

/** La orden de kywai con la que empieza un texto («/portada vertical» → «miniatura»), o null si no es ninguna. */
export function commandName(order: string): string | null {
  const m = /^\/([\p{L}][\p{L}\p{N}-]*)(?=\s|$)/u.exec(order.trim())
  if (!m) return null
  const name = m[1].toLowerCase()
  return BUILTIN_COMMANDS.find((c) => c.name === name || c.aliases.includes(name))?.name ?? null
}

/** Lo que el motor comprueba de una orden: que es de kywai y que quien coordina puede lanzarla. Si vale, su nombre. */
export function plannedCommand(order: string): { name: string } | { fault: 'command-unknown' | 'command-user' } {
  const name = commandName(order)
  if (!name) return { fault: 'command-unknown' }
  return PLANNED_COMMANDS.includes(name) ? { name } : { fault: 'command-user' }
}

export interface ActionProblem {
  kind: ActionKind
  fault: ActionFault
  /** La acción tal como la escribió quien coordina (la orden, el nombre del agente, el número de tarea, la ruta). */
  what: string
}

/** Las acciones del plan que se comprueban aquí (las tareas y las imágenes tienen su propia comprobación). */
export interface PlanActions {
  /** Órdenes de kywai que lanza quien coordina (PLANNED_COMMANDS). */
  command: string[]
  routine: string
  connect: string[]
  addTo: PlanAddition[]
  files: string[]
  /**
   * Lo que el JSON pedía y no pasó la limpieza del plan (plan.ts, `planLosses`): una pregunta sin opciones, imágenes
   * de más, algo que añadir a una tarea sin decir a cuál o qué. No hay nada que hacer con ello: solo se dice.
   */
  lost?: PlanLoss[]
}

const LOSS_KIND: Record<PlanLoss['fault'], ActionKind> = { 'question-invalid': 'questions', 'add-invalid': 'addTo' }

/** Las pérdidas que cuentan: en una rutina no hay nadie delante para contestar, así que sus preguntas no se miran. */
function losses(p: PlanActions, routineRun: boolean | undefined): PlanLoss[] {
  return (p.lost ?? []).filter((l) => !(routineRun && l.fault === 'question-invalid'))
}

/** Lo que la app sabe de cada acción: null si se puede hacer aquí y ahora; si no, por qué no. */
export interface ActionChecks {
  command(order: string): 'command-unknown' | 'command-user' | 'command-incomplete' | null
  routine(command: string): 'routine-invalid' | null
  connect(who: string): 'connect-unknown' | 'connect-local' | null
  /** El número de la tarea (sin «#»). */
  addTo(task: string): 'add-unknown' | 'add-agent' | null
  file(rel: string): 'file-missing' | null
}

const clip = (s: string, n: number): string => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

/**
 * Separa las acciones que se pueden hacer de las que no. En una rutina (que se lanza sola) no se proponen rutinas ni
 * se ayuda a conectar agentes: esas dos no se miran, porque el motor ya las deja pasar sin hacer nada.
 *
 * Dos casos se quitan sin contarlos como fallo, porque el usuario no pierde nada y no merecen otra vuelta:
 * *  - `making` (el plan encarga tareas): un archivo de "files" que aún no existe suele ser el que va a hacer
 *    esa tarea; llegará con su entrega.
 *  - Un agente sin cuenta que conectar (local o con clave) entre otros que sí se conectan: sale la tarjeta de los demás.
 */
export function checkActions(p: PlanActions, c: ActionChecks, opts: { routineRun?: boolean; making?: boolean } = {}): { ok: PlanActions; problems: ActionProblem[] } {
  let problems: ActionProblem[] = []
  const keep = <T>(kind: ActionKind, items: T[], whatOf: (x: T) => string, check: (x: T) => ActionFault | null): T[] =>
    items.filter((x) => {
      const fault = check(x)
      if (fault) problems.push({ kind, fault, what: clip(whatOf(x), 160) })
      return !fault
    })
  const proposals = !opts.routineRun
  const ok: PlanActions = {
    command: keep('command', p.command, (o) => o, (o) => c.command(o)),
    routine: proposals && p.routine ? (keep('routine', [p.routine], (r) => r, (r) => c.routine(r))[0] ?? '') : p.routine,
    connect: proposals ? keep('connect', p.connect, (w) => w, (w) => c.connect(w)) : p.connect,
    addTo: keep('addTo', p.addTo, (a) => a.task, (a) => c.addTo(a.task)),
    files: keep('files', p.files, (f) => f, (f) => c.file(f))
  }
  if (opts.making || ok.command.length || ok.addTo.length) problems = problems.filter((x) => x.fault !== 'file-missing')
  if (ok.connect.length) problems = problems.filter((x) => x.fault !== 'connect-local')
  for (const l of losses(p, opts.routineRun)) problems.push({ kind: LOSS_KIND[l.fault], fault: l.fault, what: clip(l.what, 160) })
  return { ok, problems }
}

/** ¿El plan pedía alguna de estas acciones? (para apuntar en el registro de salud solo cuando hubo algo que comprobar). */
export function hasActions(p: PlanActions, opts: { routineRun?: boolean } = {}): boolean {
  return p.command.length > 0 || p.addTo.length > 0 || p.files.length > 0 || losses(p, opts.routineRun).length > 0 || (!opts.routineRun && (!!p.routine || p.connect.length > 0))
}

// Lo que se le dice a quien coordina (va en su encargo, en español como el resto): qué pasa y cómo se arregla.
const FOR_COORDINATOR: Record<ActionFault, (what: string) => string> = {
  'command-unknown': (w) => `"command": «${w}» no es una orden de kywai. Tiene que empezar por una de estas: ${PLANNED_COMMANDS.map((n) => `/${n}`).join(', ')}.`,
  'command-user': (w) => `"command": «${w}» es una orden que solo lanza el usuario (tú solo puedes lanzar ${PLANNED_COMMANDS.map((n) => `/${n}`).join(', ')}). Quítala de "command" y dile en "reply" que la escriba él, con la orden entre comillas invertidas.`,
  'command-incomplete': (w) => `"command": a «${w}» le falta ${commandNeeds(commandName(w))} para poder lanzarla. Complétala o, si te falta, pídeselo al usuario en "reply" y no la pongas.`,
  'routine-invalid': (w) => `"routine": «${w}» no se entiende como rutina: tiene que decir cuándo y qué hacer, como «cada lunes a las 9:00 resume las novedades».`,
  'connect-unknown': (w) => `"connect": no hay ningún agente «${w}» en el equipo. Usa el id o el nombre exacto de uno de la lista de agentes.`,
  'connect-local': (w) => `"connect": «${w}» no se conecta iniciando sesión con una cuenta (es local o va con una clave). Explica en "reply" que se configura en Ajustes, sin ponerlo en "connect".`,
  'add-unknown': (w) => `"addTo": no hay ninguna tarea #${w} en este proyecto. Usa el número de una de las tareas en marcha; si es trabajo nuevo, va en "tasks".`,
  'add-agent': (w) => `"addTo": la tarea #${w} ya terminó y su agente no está disponible ahora. Encárgalo en "tasks" a otro agente.`,
  'add-invalid': (w) => `"addTo": una de las adiciones${w ? ` (tarea #${w})` : ''} está a medias: necesita "task" (el número #N de la tarea) y "text" (qué hay que añadirle).`,
  'file-missing': (w) => `"files": «${w}» no existe en el proyecto. Pon la ruta exacta de un archivo que ya exista o encarga hacerlo.`,
  'question-invalid': (w) => `"questions": la pregunta «${w}» no puede salir como tarjeta: necesita al menos 2 opciones en "options", cada una con su "label". Ponle opciones o, si es una pregunta abierta, hazla en "reply" y quítala de "questions".`,
}

/** El encargo para que quien coordina rehaga su respuesta con las acciones bien puestas. */
export function actionFixRequest(reply: string, problems: ActionProblem[]): string {
  return [
    `Tu respuesta anterior a este mismo mensaje fue: «${clip(reply, 400)}»`,
    'kywai ha comprobado las acciones que pedías en ese JSON antes de enseñarlo, y estas no se pueden hacer tal como las escribiste:',
    ...problems.slice(0, 8).map((p) => `- ${FOR_COORDINATOR[p.fault](p.what)}`),
    '',
    'Una acción que no vale no se hace: se quita y el usuario ve un aviso. Responde otra vez con el JSON entero y, para cada una, elige lo que toque:',
    '- Escríbela bien, con lo que te falta arriba.',
    '- O pide lo mismo con otra acción que sí valga (por ejemplo "tasks").',
    '- O quítala y di claro en "reply" qué no se puede hacer y qué alternativa hay.',
    'No digas en "reply" que algo está en marcha, programado o adjunto si su acción no vale.'
  ].join('\n')
}

/** Cada cosa que no se hizo, dicha al usuario en su idioma. */
function userLine(p: ActionProblem): string {
  switch (p.fault) {
    case 'command-unknown':
      return tr('La orden «{order}»: no existe en kywai.', { order: p.what })
    case 'command-user':
      return tr('La orden «{order}»: tienes que lanzarla tú; escríbela en el chat.', { order: p.what })
    case 'command-incomplete':
      return tr('La orden «{order}»: le faltaba algo para poder lanzarla.', { order: p.what })
    case 'routine-invalid':
      return tr('La rutina: no decía bien cuándo o qué hacer.')
    case 'connect-unknown':
      return tr('Conectar «{name}»: no hay ningún agente con ese nombre en tu equipo.', { name: p.what })
    case 'connect-local':
      return tr('Conectar «{name}»: no se conecta con una cuenta; se configura en Ajustes.', { name: p.what })
    case 'add-unknown':
      return tr('Añadirlo a la tarea #{n}: esa tarea no existe en este proyecto.', { n: p.what })
    case 'add-agent':
      return tr('Añadirlo a la tarea #{n}: ya terminó y su agente no está disponible ahora.', { n: p.what })
    case 'add-invalid':
      return tr('Añadir algo a una tarea: no decía a cuál o qué añadir.')
    case 'file-missing':
      return tr('Adjuntar «{file}»: no existe en el proyecto.', { file: p.what })
    case 'question-invalid':
      return tr('La pregunta «{q}»: no llevaba opciones para elegir, así que no sale su tarjeta. Contéstala con tus palabras.', { q: p.what })
  }
}

/** El aviso que lleva el mensaje cuando, tras devolvérselo, sigue pidiendo algo que no se puede hacer. */
export function actionLine(problems: ActionProblem[]): string {
  const lines = [...new Set(problems.map(userLine))].slice(0, 5)
  if (!lines.length) return ''
  return [tr('⚠ Esto de mi respuesta no se ha hecho (kywai lo comprobó):'), ...lines.map((l) => `- ${l}`)].join('\n')
}

// Para el registro de salud: solo la clase de fallo, nunca lo que escribió nadie.
const FAULT_NAME: Record<ActionFault, string> = {
  'command-unknown': 'orden que no existe',
  'command-user': 'orden que solo lanza el usuario',
  'command-incomplete': 'orden incompleta',
  'routine-invalid': 'rutina que no se entiende',
  'connect-unknown': 'agente que no existe',
  'connect-local': 'agente sin cuenta que conectar',
  'add-unknown': 'tarea que no existe',
  'add-agent': 'tarea de un agente no disponible',
  'add-invalid': 'adición a medias',
  'file-missing': 'archivo que no existe',
  'question-invalid': 'pregunta sin opciones'
}

/** Los fallos, en una línea y sin datos de nadie (para el registro de salud). */
export function faultSummary(problems: ActionProblem[]): string {
  return [...new Set(problems.map((p) => FAULT_NAME[p.fault]))].join('; ')
}
