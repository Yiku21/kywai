// «/aprende», «/repasar-habilidades» y la auditoría de «/seguridad»: sacado de orchestrator.ts (7 dic 2026) para que el
// coordinador sea más fácil de leer. Lo de vídeo, imagen, música y sonido se quitó de kywai el 15 dic 2026 (está en el
// repo kywai-marketing).
// Usa las piezas del coordinador importándolas de ahí (como orchestratorManual.ts).
import { type SpreadAgent } from '@shared/loadSpread'
import { latestQuotas } from './quota'
import { isOpenModel, isTextOnly, hasKywaiBrowser, isLocalProvider } from './agents'
import { instancesFor } from '@shared/instances'
import type { AgentConfig, Attachment, Task } from '@shared/types'
import { isVideoFile, videoFrames } from './voz'
import { tr, userLanguageName } from '@shared/i18n'
import * as store from './projects'
import { randomUUID } from 'node:crypto'
import { emit } from './events'
import { conversationOfRun, currentChat, currentConversationId } from './conversations'
import { hiloContext } from './hilos'
import { chatSkillPrompt, chatTranscript, parseChatSkill } from './chatSkill'
import { startRunUsage } from './usageLog'
import { type LearnRequest, isLearnableFile, prepareLearnSource, parseLearnResult, saveLearnedSkill } from './learn'
import { TUNEUP_ROUTINE, skillWeek, TUNEUP_MAX, TUNEUP_DIR, tuneUpPrompt, readTunedSkills, projectWeek, readLessons, LESSONS_MAX_PROJECTS, type ProjectWeek } from './skillTuneUp'
import { TRAINING_DIR, toJsonl, trainingPairs, type TrainingExample } from './trainingExport'
import { createRoutine } from './routines'
import { describeTrigger } from '@shared/routines'
import { listSkills, readSkill, saveTaskSkill, skillsDir } from './skills'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { RunAgentResult } from './agents/types'
import { type SecurityRequest, securityStamp, securityPaths, latestSecurityReport, SECURITY_DIR, securityAuditPrompt, securitySkillFile, securitySecondPassPrompt, securityRefutePrompt, securityFixPrompt, securityRecheckPrompt, depsUpdatePrompt, depsCheckPrompt, cloneAttemptPrompt, cloneReportPrompt } from './securityAudit'
import { guardInstalledSkills } from './catalog'
import { addMemory, KIND_LABEL } from './memory'
import { attPath, authorLabel, baseline, bestAgentFor, busy, busyTwins, completeTask, handleFailure, nextTaskSeq, oneLine, pickVerifier, pushMessage, pushTask, routineFields, routineMark, schedule, sendDirect, systemMessage, taskDirty, tasks, trackRun, usable, workers } from './orchestrator'
import type { RoutineCall, Run } from './orchestrator'

/**
 * Los agentes a los que se puede repartir trabajo ahora, con lo que importa para repartirlo (src/shared/loadSpread.ts):
 * si pueden con terminal, su cuota libre, cuántas tareas llevan ya y cuántas admiten a la vez.
 */
export function spreadAgents(): SpreadAgent[] {
  return workers()
    .filter((a) => usable(a))
    .map((a) => {
      const q = latestQuotas().find((x) => x.id === a.quotaGroupId)
      const local = isOpenModel(a.provider) || a.provider === 'lmstudio' || a.provider === 'colibri'
      return {
        id: a.id,
        terminal: !isTextOnly(a.provider) && !local,
        local,
        browser: hasKywaiBrowser(a.provider),
        pct: q?.unlimited ? null : (q?.remainingPct ?? null),
        ...(q?.unlimited ? { unlimited: true } : {}),
        slots: instancesFor(a),
        busy: (busy.has(a.id) ? 1 : 0) + busyTwins(a.id).length
      }
    })
}

/** Quién convierte el material en habilidad o en memoria: el que mejor resume y enseña (sin hacer falta terminal). */
function learner(): AgentConfig | null {
  return bestAgentFor('investigación síntesis redacción enseñanza documentación método')
}

/** «/aprende»: una sola tarea. Antes de empezar se lee o transcribe el material (prepareLearn); la respuesta es una habilidad y/o notas de memoria. */
export async function sendLearn(
  st: ReturnType<typeof store.getProject>,
  req: LearnRequest,
  atts: Attachment[],
  clientMessageId: string | undefined,
  routine: RoutineCall | undefined,
  shown: string
): Promise<{ runId: string }> {
  const projectId = st.project.id
  const agent = learner()
  if (!agent) throw new Error(tr('No hay ningún agente disponible para aprender de ese material.'))
  const runId = randomUUID()
  pushMessage({
    id: randomUUID(),
    projectId,
    runId,
    ...(clientMessageId ? { clientMessageId } : {}),
    author: { type: 'user' },
    text: shown,
    createdAt: Date.now(),
    attachments: atts.length ? atts : undefined,
    ...routineMark(routine)
  })
  const what = req.url ? oneLine(req.url.replace(/^https?:\/\/(www\.)?/, ''), 50) : (atts.find((a) => isLearnableFile(a.relPath))?.name ?? tr('el texto'))
  const run: Run = {
    id: runId,
    projectId,
    userText: shown,
    ...routineFields(routine),
    attachments: atts,
    attPaths: store.stageAttachments(projectId, atts),
    planning: false,
    taskIds: [],
    meta: new Map(),
    controllers: new Map(),
    cancelled: false,
    finished: false
  }
  const t: Task = {
    id: randomUUID(),
    projectId,
    runId,
    seq: nextTaskSeq(projectId),
    title: tr('Aprender de {what}', { what }),
    description: req.note || tr('Convertir lo que enseña en una habilidad o en notas de memoria'),
    agentId: agent.id,
    dependsOn: [],
    status: 'pending',
    difficulty: 'medium',
    createdAt: Date.now(),
    artifactIds: [],
    deliverable: 'text',
    learn: { ...(req.url ? { url: req.url } : {}), ...(req.text ? { text: req.text.slice(0, 200_000) } : {}), note: req.note, work: `.ai-cowork/aprende/${Date.now().toString(36)}` }
  }
  run.meta.set(t.id, { key: t.id, deliverable: 'text', touched: new Set(), retried: false, forceMainModel: false })
  trackRun(run)
  emit({ kind: 'run.started', runId, projectId, conversationId: conversationOfRun(projectId, runId) })
  startRunUsage({ runId, projectId, projectName: st.project.name, request: shown })
  await baseline(run)
  if (run.cancelled) return { runId }
  tasks.set(t.id, t)
  run.taskIds.push(t.id)
  pushTask(t)
  schedule()
  return { runId }
}

/** Repasos de habilidades en marcha: id de la petición → su carpeta y las habilidades que se pidieron. */
export const tuneUps = new Map<string, { dir: string; names: string[]; projects: ProjectWeek[]; agent: { id: string; name: string } }>()

/**
 * «/repasar-habilidades»: mira las tareas de la semana de todos los proyectos. Sin problemas, contesta sin despertar a
 * ningún agente; con problemas, un agente reescribe las peores (hasta 3) y al terminar quedan como «<nombre>-mejora»
 * provisionales en Memoria (tuneUpFinished). Escrita por ti, deja además la rutina de los domingos de madrugada.
 */
export async function sendSkillTuneUp(
  st: ReturnType<typeof store.getProject>,
  note: string,
  atts: Attachment[],
  clientMessageId: string | undefined,
  routine: RoutineCall | undefined,
  shown: string
): Promise<{ runId: string }> {
  const projectId = st.project.id
  let made = ''
  if (!routine && !(st.routines ?? []).some((r) => r.request.trim().toLowerCase() === TUNEUP_ROUTINE.request)) {
    const r = createRoutine(projectId, { ...TUNEUP_ROUTINE, enabled: true })
    made = tr('Lo repito solo con la rutina «{name}» ({when}); en la pestaña Rutinas la pausas o la borras.', { name: r.name, when: describeTrigger(r.trigger) })
  }
  const all = store.listProjects().flatMap((p) => {
    try {
      const ps = p.id === projectId ? st : store.getProject(p.id)
      return [{ project: ps.project, tasks: ps.tasks, messages: ps.messages }]
    } catch {
      return []
    }
  })
  // Lecciones: los proyectos con algo que salió mal esta semana, el peor primero (cada una vuelve solo a su proyecto).
  const projects = all
    .map((x) => projectWeek(x.project, x.tasks, x.messages))
    .filter((x): x is ProjectWeek => !!x)
    .sort((a, b) => b.problems.length - a.problems.length)
    .slice(0, LESSONS_MAX_PROJECTS)
  const week = skillWeek(all.flatMap((x) => x.tasks), all.flatMap((x) => x.messages))
  const items = week
    .map((w) => ({ w, r: readSkill(w.name) }))
    .filter((x) => !!x.r && !x.r.skill.provisional)
    .slice(0, TUNEUP_MAX)
    .map(({ w, r }) => ({ ...w, file: r!.skill.file, text: r!.text }))
  const agent = items.length || projects.length ? learner() : null
  if (!agent) {
    const runId = randomUUID()
    const base = { projectId, runId, createdAt: Date.now() }
    pushMessage({ ...base, id: randomUUID(), ...(clientMessageId ? { clientMessageId } : {}), author: { type: 'user' }, text: shown, ...(routine ? { routine } : {}) })
    const said = items.length || projects.length
      ? tr('Hay cosas que mejorar, pero no hay ningún agente disponible para hacerlo.')
      : tr('Esta semana nada dio problemas: no hay nada que mejorar (no se gastó nada).')
    pushMessage({ ...base, id: randomUUID(), author: { type: 'system' }, text: made ? `${said}\n\n${made}` : said })
    return { runId }
  }
  const rel = `${TUNEUP_DIR}/${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}`
  const dir = join(store.workRoot(projectId), rel)
  mkdirSync(dir, { recursive: true })
  const prompt = tuneUpPrompt({ items, dir, note, lang: userLanguageName(), projects })
  const sent = await sendDirect(st, agent.id, prompt, atts, clientMessageId, routine, { shown })
  tuneUps.set(sent.runId, { dir, names: items.map((x) => x.name), projects, agent: { id: agent.id, name: agent.name } })
  if (made) pushMessage({ id: randomUUID(), projectId, runId: sent.runId, author: { type: 'system' }, text: made, createdAt: Date.now() })
  return sent
}

/**
 * «/guardar-habilidad»: un agente lee este chat y deja su procedimiento como habilidad provisional del proyecto (la guarda
 * completeTask, como la que propone un agente al acabar una tarea). Sin nada que leer, avisa y no gasta.
 */
export async function sendChatSkill(
  st: ReturnType<typeof store.getProject>,
  note: string,
  atts: Attachment[],
  clientMessageId: string | undefined,
  routine: RoutineCall | undefined,
  shown: string
): Promise<{ runId: string }> {
  const projectId = st.project.id
  const said = [...hiloContext(projectId, currentConversationId(projectId)), ...currentChat(projectId).messages]
    // Fuera los avisos de kywai y las veces que ya se pidió guardar.
    .filter((m) => m.author.type !== 'system' && m.text.trim() && !parseChatSkill(m.text))
  if (!said.some((m) => m.author.type === 'agent')) throw new Error(tr('Este chat aún no tiene nada que guardar: primero haz algo con el equipo y luego guárdalo como habilidad.'))
  const agent = learner()
  if (!agent) throw new Error(tr('No hay ningún agente disponible para escribir la habilidad.'))
  const prompt = chatSkillPrompt({
    transcript: chatTranscript(said.map((m) => ({ who: authorLabel(m), text: m.text }))),
    note,
    project: st.project.name,
    lang: userLanguageName(),
    // Las confirmadas y las de este proyecto; las propuestas de otros proyectos son suyas.
    have: listSkills().filter((s) => !s.provisional || s.projectId === projectId).map((s) => s.name).slice(0, 60)
  })
  return sendDirect(st, agent.id, prompt, atts, clientMessageId, routine, { shown, title: tr('Guardar este chat como habilidad'), savesSkill: true })
}

/**
 * Al terminar el repaso: cada versión mejorada queda como propuesta provisional en Memoria (nunca pisa la que había) y
 * las lecciones de cada proyecto, como entradas provisionales de la memoria de ESE proyecto.
 */
export function tuneUpFinished(run: Run): void {
  const info = tuneUps.get(run.id)
  if (!info) return
  tuneUps.delete(run.id)
  const saved = readTunedSkills(info.dir, info.names)
    .map((sk) => saveTaskSkill(sk, { projectId: run.projectId, origin: tr('Repaso semanal de habilidades') }))
    .filter((x): x is NonNullable<typeof x> => !!x)
  const via = tr('Repaso semanal')
  const learned = info.projects.flatMap((p) => {
    const n = readLessons(info.dir, p.projectId).filter((l) => {
      try {
        return !!addMemory(p.projectId, l, { status: 'provisional', by: info.agent.id, byName: info.agent.name, via, runId: run.id })
      } catch {
        return false
      }
    }).length
    return n ? [`«${p.name}» (${n})`] : []
  })
  const lines: string[] = []
  if (info.names.length) {
    lines.push(
      saved.length
        ? tr('Propuestas de mejora por revisar en Memoria → Habilidades: {names}. Al confirmarlas sustituyen a la que había (la anterior queda guardada como SKILL.anterior.md).', { names: saved.map((x) => `«${x.name}»`).join(', ') })
        : tr('El repaso no cambió ninguna habilidad: los problemas de esta semana no venían de ellas.')
    )
  }
  if (info.projects.length) {
    lines.push(
      learned.length
        ? tr('Lecciones nuevas en la Memoria de cada proyecto (los agentes ya las usan; puedes corregirlas o borrarlas allí): {list}.', { list: learned.join(', ') })
        : tr('De lo que salió mal esta semana no hubo ninguna lección que valga la pena guardar.')
    )
  }
  if (lines.length) systemMessage(run, lines.join('\n\n'))
}

/**
 * «/exportar-entrenamiento»: los ejemplos valorados (👍 y 👎) de todos tus proyectos, limpios, en dos JSONL dentro de la
 * carpeta de trabajo de este proyecto. Sin agentes ni red: nada sale del equipo (trainingExport.ts).
 */
export function sendTrainingExport(
  st: ReturnType<typeof store.getProject>,
  clientMessageId: string | undefined,
  routine: RoutineCall | undefined,
  shown: string
): { runId: string } {
  const projectId = st.project.id
  const good: TrainingExample[] = []
  const bad: TrainingExample[] = []
  for (const p of store.listProjects()) {
    try {
      const pairs = trainingPairs((p.id === projectId ? st : store.getProject(p.id)).messages)
      good.push(...pairs.good)
      bad.push(...pairs.bad)
    } catch {
      /* un proyecto que no se puede leer no para la exportación */
    }
  }
  const runId = randomUUID()
  const base = { projectId, runId, createdAt: Date.now() }
  pushMessage({ ...base, id: randomUUID(), ...(clientMessageId ? { clientMessageId } : {}), author: { type: 'user' }, text: shown, ...(routine ? { routine } : {}) })
  let said: string
  if (!good.length && !bad.length) {
    said = tr('Aún no hay ejemplos: marca con 👍 las respuestas que te gusten (y con 👎 las que no) y vuelve a pedirlo.')
  } else {
    const rel = `${TRAINING_DIR}/${new Date().toISOString().slice(0, 10)}`
    const dir = join(store.workRoot(projectId), rel)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'buenos.jsonl'), toJsonl(good))
    writeFileSync(join(dir, 'malos.jsonl'), toJsonl(bad))
    said = tr('Listo: {good} ejemplos buenos (👍) y {bad} malos (👎) en {dir}, con claves, correos y teléfonos tapados. No ha salido nada del equipo. Para ajustar el Agente kywai, sube «buenos.jsonl» al cuaderno de Colab docs/colab/ajustar-agente-kywai.ipynb; con menos de 200 ejemplos aún enseña poco.', { good: good.length, bad: bad.length, dir: rel })
  }
  pushMessage({ ...base, id: randomUUID(), author: { type: 'system' }, text: said })
  return { runId }
}

/**
 * «/seguridad»: tres tareas seguidas sin plan. Las dos primeras buscan fallos con la habilidad de Cloudflare y la lista
 * de ataques (la segunda, en una sesión nueva, donde la primera no llegó); la tercera, de un agente de otra familia,
 * intenta desmontar cada uno y escribe el informe (confirmados, por validar, descartados y la lista). Parte del informe
 * anterior del proyecto si lo hay. «/seguridad rápida»: solo la lista, en una pasada, y la revisión cruzada.
 */
export async function sendSecurityAudit(
  st: ReturnType<typeof store.getProject>,
  req: SecurityRequest,
  atts: Attachment[],
  clientMessageId: string | undefined,
  routine: RoutineCall | undefined,
  shown: string
): Promise<{ runId: string }> {
  const projectId = st.project.id
  const auditor = bestAgentFor('seguridad auditoría código vulnerabilidades programar terminal', new Set(workers().filter((a) => isTextOnly(a.provider) || isLocalProvider(a.provider)).map((a) => a.id)))
  if (!auditor) throw new Error(tr('Para la auditoría de seguridad hace falta un agente con terminal (Claude, Codex, Gemini…) que funcione ahora mismo.'))
  const checker = pickVerifier(auditor)
  const stamp = securityStamp()
  const paths = securityPaths(stamp)
  const root = store.workRoot(projectId)
  const previous = latestSecurityReport(root)
  if (req.mode === 'fix' && !previous) throw new Error(tr('Para «/seguridad arreglar» primero hace falta un informe: pide «/seguridad».'))
  if (req.mode === 'clone' && !req.url) throw new Error(tr('¿Qué web intento copiar? Escribe, por ejemplo, «/seguridad clonar https://tuapp.com».'))
  mkdirSync(join(root, req.mode === 'clone' ? paths.cloneDir : SECURITY_DIR), { recursive: true })
  const lang = userLanguageName()
  const runId = randomUUID()
  pushMessage({
    id: randomUUID(),
    projectId,
    runId,
    ...(clientMessageId ? { clientMessageId } : {}),
    author: { type: 'user' },
    text: shown,
    createdAt: Date.now(),
    attachments: atts.length ? atts : undefined,
    ...routineMark(routine)
  })
  pushMessage({
    id: randomUUID(),
    projectId,
    runId,
    author: { type: 'system' },
    text: [
      req.mode === 'fix'
        ? tr('{auditor} arregla lo confirmado del informe {file} y después {checker} lo vuelve a escanear: ¿se cerró cada fallo y no se abrió otro? El resultado queda en {out}.', { auditor: auditor.name, checker: (checker ?? auditor).name, file: previous ?? '', out: paths.recheck })
        : req.mode === 'clone'
          ? tr('{auditor} intenta copiar tu app solo desde {url}, sin ver tu código, y después {checker} lo cruza con el código: qué se lleva una copia y qué cambiar para que solo se quede con la fachada. Nadie cambia el código: el informe queda en {file}.', { auditor: auditor.name, checker: (checker ?? auditor).name, url: req.url ?? '', file: paths.cloneReport })
        : req.mode === 'deps'
          ? tr('{auditor} sube solo las dependencias con fallos conocidos a la versión mínima que los corrige (sin saltos de versión mayor) y pasa las pruebas; después {checker} lo comprueba. El resultado queda en {out}.', { auditor: auditor.name, checker: (checker ?? auditor).name, out: paths.deps })
          : req.quick
        ? tr('{auditor} pasa la lista de ataques por tu código y después {checker} lo revisa. Nadie cambia el código: al final tienes el informe en {file}.', { auditor: auditor.name, checker: (checker ?? auditor).name, file: paths.report })
        : checker
          ? tr('{auditor} busca fallos de seguridad en dos pasadas y después {checker}, de otra familia, intenta desmontar cada uno. Nadie cambia el código: al final tienes el informe en {file}.', { auditor: auditor.name, checker: checker.name, file: paths.report })
          : tr('{auditor} busca fallos de seguridad en dos pasadas y luego los repasa (no hay otro agente de otra familia para la revisión cruzada). Nadie cambia el código: al final tienes el informe en {file}.', { auditor: auditor.name, file: paths.report }),
      ...(previous && !req.mode ? [tr('Parte del informe anterior ({file}): vuelve a mirar lo que seguía abierto y lo que cambió desde entonces.', { file: previous })] : [])
    ].join('\n'),
    createdAt: Date.now()
  })
  const run: Run = {
    id: runId,
    projectId,
    userText: shown,
    ...routineFields(routine),
    attachments: atts,
    attPaths: store.stageAttachments(projectId, atts),
    planning: false,
    taskIds: [],
    meta: new Map(),
    controllers: new Map(),
    cancelled: false,
    finished: false
  }
  const scope = req.note ? `: ${oneLine(req.note, 50)}` : ''
  if (req.mode) {
    const fix = req.mode === 'fix'
    const clone = req.mode === 'clone'
    const url = req.url ?? ''
    const work: Task = {
      id: randomUUID(),
      projectId,
      runId,
      seq: nextTaskSeq(projectId),
      title: clone
        ? tr('Intentar copiar la app desde {url}', { url: oneLine(url, 60) })
        : fix
          ? tr('Arreglar fallos de seguridad{scope}', { scope })
          : tr('Actualizar dependencias vulnerables{scope}', { scope }),
      description: clone
        ? cloneAttemptPrompt({ url, note: req.note, dir: paths.cloneDir, notes: paths.cloneNotes, lang })
        : fix
          ? securityFixPrompt({ report: previous!, note: req.note, fixes: paths.fixes, lang })
          : depsUpdatePrompt({ note: req.note, deps: paths.deps, lang }),
      agentId: auditor.id,
      dependsOn: [],
      status: 'pending',
      difficulty: 'hard',
      createdAt: Date.now(),
      artifactIds: [],
      deliverable: 'file'
    }
    const check: Task = {
      id: randomUUID(),
      projectId,
      runId,
      seq: nextTaskSeq(projectId),
      title: clone ? tr('Cruzar la copia con el código') : fix ? tr('Volver a escanear los arreglos') : tr('Comprobar la actualización de dependencias'),
      description: clone
        ? cloneReportPrompt({ attacker: auditor.name, url, notes: paths.cloneNotes, dir: paths.cloneDir, report: paths.cloneReport, lang })
        : fix
          ? securityRecheckPrompt({ fixer: auditor.name, report: previous!, fixes: paths.fixes, recheck: paths.recheck, lang })
          : depsCheckPrompt({ updater: auditor.name, deps: paths.deps, lang }),
      agentId: (checker ?? auditor).id,
      dependsOn: [work.id],
      status: 'blocked',
      difficulty: 'hard',
      createdAt: Date.now(),
      artifactIds: [],
      deliverable: 'text'
    }
    trackRun(run)
    emit({ kind: 'run.started', runId, projectId, conversationId: conversationOfRun(projectId, runId) })
    startRunUsage({ runId, projectId, projectName: st.project.name, request: shown })
    await baseline(run)
    if (run.cancelled) return { runId }
    for (const t of [work, check]) {
      run.meta.set(t.id, { key: t.id, deliverable: t.deliverable === 'file' ? 'file' : 'text', touched: new Set(), retried: false, forceMainModel: false })
      tasks.set(t.id, t)
      run.taskIds.push(t.id)
      pushTask(t)
    }
    schedule()
    return { runId }
  }
  const hunt: Task = {
    id: randomUUID(),
    projectId,
    runId,
    seq: nextTaskSeq(projectId),
    title: req.quick ? tr('Revisión rápida de seguridad{scope}', { scope }) : tr('Buscar fallos de seguridad{scope}', { scope }),
    description: securityAuditPrompt({ skillFile: securitySkillFile(skillsDir()), note: req.note, findings: paths.findings, lang, previous, quick: req.quick }),
    agentId: auditor.id,
    dependsOn: [],
    status: 'pending',
    difficulty: 'hard',
    createdAt: Date.now(),
    artifactIds: [],
    deliverable: 'text'
  }
  // Segunda pasada: el mismo agente en una sesión nueva, solo donde la primera no llegó (una pasada encuentra la mitad).
  const second: Task | null = req.quick
    ? null
    : {
        id: randomUUID(),
        projectId,
        runId,
        seq: nextTaskSeq(projectId),
        title: tr('Segunda pasada de seguridad{scope}', { scope }),
        description: securitySecondPassPrompt({ skillFile: securitySkillFile(skillsDir()), note: req.note, findings: paths.findings, lang }),
        agentId: auditor.id,
        dependsOn: [hunt.id],
        status: 'blocked',
        difficulty: 'hard',
        createdAt: Date.now(),
        artifactIds: [],
        deliverable: 'text'
      }
  const refute: Task = {
    id: randomUUID(),
    projectId,
    runId,
    seq: nextTaskSeq(projectId),
    title: tr('Desmontar los hallazgos de seguridad'),
    description: securityRefutePrompt({ auditor: auditor.name, findings: paths.findings, report: paths.report, lang }),
    agentId: (checker ?? auditor).id,
    dependsOn: [(second ?? hunt).id],
    status: 'blocked',
    difficulty: 'hard',
    createdAt: Date.now(),
    artifactIds: [],
    deliverable: 'text'
  }
  trackRun(run)
  emit({ kind: 'run.started', runId, projectId, conversationId: conversationOfRun(projectId, runId) })
  startRunUsage({ runId, projectId, projectName: st.project.name, request: shown })
  await baseline(run)
  if (run.cancelled) return { runId }
  for (const t of second ? [hunt, second, refute] : [hunt, refute]) {
    run.meta.set(t.id, { key: t.id, deliverable: 'text', touched: new Set(), retried: false, forceMainModel: false })
    tasks.set(t.id, t)
    run.taskIds.push(t.id)
    pushTask(t)
  }
  schedule()
  return { runId }
}

/** Lee el material de «/aprende» (una vez; si se reintenta con otro agente, ya está): transcribe, saca el texto de los documentos y guarda las imágenes. */
export async function prepareLearn(run: Run, t: Task): Promise<void> {
  const l = t.learn!
  if (l.ready) return
  const dir = join(store.workRoot(run.projectId), l.work)
  const signal = run.controllers.get(t.id)?.signal
  const files = run.attachments.filter((a) => isLearnableFile(a.relPath)).map((a) => ({ path: attPath(run, a.relPath, true), name: a.name }))
  const src = await prepareLearnSource({
    url: l.url,
    files,
    text: l.text,
    dir,
    signal,
    onStep: (text) => {
      t.lastActivity = tr(text)
      taskDirty(t)
    }
  })
  l.title = src.title
  l.problems = src.problems.slice(0, 6)
  // Imágenes adjuntas y, del primer vídeo adjunto, unos fotogramas (lo que se enseña en pantalla).
  const video = files.find((f) => isVideoFile(f.path))
  l.frames = [...src.frames, ...(video ? await videoFrames(video.path, join(dir, 'fotogramas'), 6, signal) : [])].slice(0, 14)
  l.ready = true
  pushTask(t)
}

/** La respuesta es una habilidad y/o notas de memoria: kywai guarda la habilidad, deja las notas provisionales en Memoria y lo dice en una frase. */
export async function completeLearn(run: Run, t: Task, exec: AgentConfig, parent: AgentConfig | null, res: RunAgentResult): Promise<void> {
  const l = t.learn!
  const fail = (message: string): void => handleFailure(run, t, exec, parent, { ...res, ok: false, errorKind: 'failed', errorMessage: message })
  let result
  try {
    result = parseLearnResult(res.text)
  } catch (e) {
    fail(tr('Lo que aprendí no valía: {message}', { message: (e as Error).message }))
    return
  }
  const parts: string[] = []
  let warnings: string[] = []
  if (result.skill) {
    const saved = saveLearnedSkill(skillsDir(), result.skill, l.url ?? (l.title || run.attachments.filter((a) => isLearnableFile(a.relPath)).map((a) => a.name).join(', ') || tr('un texto pegado')))
    try {
      // Lo que sale de un documento o de una web de otros puede traer instrucciones escondidas: se revisa como cualquier habilidad que llega de fuera.
      warnings = await guardInstalledSkills(skillsDir(), [saved.name])
    } catch (e) {
      if (!result.notes.length) {
        fail(tr('Lo que aprendí no valía: {message}', { message: (e as Error).message }))
        return
      }
      parts.push((e as Error).message)
      result = { notes: result.notes }
    }
    if (result.skill) {
      l.skill = saved.name
      parts.push(tr('Aprendí «{name}»: {description}\n\nEstá en Habilidades y todo el equipo la usará cuando le sirva.', { name: saved.name, description: result.skill.description }))
    }
  }
  if (result.notes.length) {
    l.notes = result.notes.length
    parts.push(tr('Dejé estas notas en Memoria (ya las usa el equipo; puedes corregirlas o borrarlas allí): {list}', { list: result.notes.map((n) => `${tr(KIND_LABEL[n.kind])} «${n.text}»`).join('; ') }))
  }
  if (l.problems?.length) parts.push(tr('No pude leer: {list}.', { list: l.problems.join('; ') }))
  parts.push(...warnings)
  // Las notas van en la sección «Para la memoria»: al cerrar la tarea se guardan y ya valen (completeTask).
  const memory = result.notes.length ? `\n\n## Para la memoria\n${result.notes.map((n) => `- ${KIND_LABEL[n.kind]}: ${n.text}`).join('\n')}` : ''
  await completeTask(run, t, exec, parent, { ...res, text: parts.join('\n\n') + memory })
}

