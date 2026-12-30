/*
 * Offline simulation of the orchestrator with fake CLIs (no network, no paid calls).
 * Run from the repo root:
 *
 *   npx esbuild src/main/__checks__/orchestrator.check.ts --bundle --platform=node --format=cjs \
 *     --tsconfig=tsconfig.node.json \
 *     --outfile=%TEMP%/aicw-orch.cjs && node %TEMP%/aicw-orch.cjs
 */
import { usarCarpeta } from './carpeta'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ChatMessage, CoworkEvent, ProjectState, Task } from '@shared/types'
/** Una llamada de planificar de verdad (no el triaje corto que va antes, ni «Probar agentes»). */
const isPlanCall = (c: { mode?: string; prompt: string }): boolean => c.mode === 'plan' && !c.prompt.includes('Antes de nada decides cómo atender') && !c.prompt.includes('prueba de conexión de kywai')
import { SUBAGENT_COLOR } from '@shared/defaults'
import type { RunAgentOptions, RunAgentResult } from '../agents/types'
import { getConfig, loadConfig } from '../config'
import { actInbox, listInbox } from '../inbox'
import { tapEvents } from '../events'
import {
  __clearBlocksForChecks,
  __setBackendsForChecks,
  activeRunsFor,
  allAgents,
  approvePlan,
  cancelAll,
  getTaskChanges,
  verificationLine,
  undoTask,
  cancelRun,
  initOrchestrator,
  rejectPlan,
  refreshPresence,
  resetAgent,
  resumeRun,
  resumeAfterRestart,
  runtimeSnapshot,
  sendMessage,
  settleBlocked
} from '../orchestrator'
import { memoryOf, setInstructions } from '../memory'
import { setGuideEnv } from '../coordinatorGuide'
import { INTERRUPTED_ERROR } from '@shared/defaults'
import * as store from '../projects'
import { __forgetRunConversationsForChecks, conversationOfRun, newConversation, openConversation } from '../conversations'
import { initQuota, setQuotaProbing } from '../quota'
import { finishRunUsage, initUsageLog, recordCall, startRunUsage, usageRuns } from '../usageLog'
import { initRunJournal, journalEntries } from '../runJournal'
import { __setUiCapturerForChecks } from '../uiShots'
import { __setProjectCheckRunnerForChecks } from '../projectChecks'
import { buildCommandLine } from '../agents/spawn'
import { claudeArgs } from '../agents/claude'
import { codexArgs } from '../agents/codex'
import { initAgentSessions } from '../agentSessions'
import { getTaskTrace } from '../taskTrace'
import { initSkills, skillsDir } from '../skills'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

const events: CoworkEvent[] = []
tapEvents((e) => events.push(e))

interface Call {
  agentId: string
  model: string
  effort?: string
  mode: 'plan' | 'work'
  images: string[]
  prompt: string
  resume?: string
}
const calls: Call[] = []
let planResponses: Record<string, RunAgentResult> = {}
let workBehaviour: (o: RunAgentOptions) => Promise<RunAgentResult> | null = () => null
/** Hermes empieza no disponible: así se prueba que planifica Claude de respaldo. */
let hermesOnline = false
let fileCounter = 0

async function defaultWork(o: RunAgentOptions): Promise<RunAgentResult> {
  o.onThinking?.('...')
  await sleep(30)
  const name = `${o.agent.id}-${++fileCounter}.md`
  o.onActivity?.(`Creando ${name}`, 'tool')
  mkdirSync(join(o.cwd, 'artifacts'), { recursive: true })
  writeFileSync(join(o.cwd, 'artifacts', name), `# ${o.agent.id}\n`)
  o.onFile?.(join(o.cwd, 'artifacts', name))
  o.onProgress?.(0.5)
  o.onUsage?.({ contextUsed: 1000, contextCapacity: 200_000 })
  await sleep(60)
  // Claude y Codex devuelven la sesión con la que trabajaron (se retoma al corregir o continuar).
  const sessionId = o.agent.id.startsWith('claude') || o.agent.id.startsWith('codex') ? `${o.agent.id}-sess-${fileCounter}` : undefined
  return { ok: true, text: `Hecho por ${o.agent.id}: creé artifacts/${name}`, usage: { input: 100, output: 20 }, sessionId }
}

/** Qué contesta el verificador (otra familia, modo plan) a cada comprobación; sin lista, «cumple». */
let verdicts: string[] = []
/** Cuánto tarda de más cada verificación, y cuántas hay en marcha (para ver qué se hace a la vez). */
let verifyDelay = 0
let verifying = 0
const isVerify = (o: RunAgentOptions): boolean => o.mode === 'plan' && o.prompt.includes('«VEREDICTO: CUMPLE»')
const isVerifyCall = (c: { mode: string; prompt: string }): boolean => isPlanCall(c) && c.prompt.includes('«VEREDICTO: CUMPLE»')

/** Lo que contestan los revisores del plan, en orden (si no hay, «SIN HUECOS»). */
const planReviews: string[] = []

/** Lo que contesta cada agente al encargo corto de la respuesta al momento. */
let quickResponses: Record<string, RunAgentResult> = {}
let draftChunk = 4000
let draftDelay = 0
/** Lo que el planificador «piensa» antes de escribir (como los resúmenes de razonamiento de Codex). */
let planThoughts: string[] = []

async function fakeRun(o: RunAgentOptions): Promise<RunAgentResult> {
  calls.push({ agentId: o.agent.id, model: o.model, effort: o.effort, mode: o.mode, images: o.images ?? [], prompt: o.prompt, resume: o.resume })
  // Lo que se le pasaría al CLI de verdad tiene que poder lanzarse por la consola (si no, ni arranca).
  if (o.agent.provider === 'claude') buildCommandLine('claude', claudeArgs(o.model, o.mode, o.access, o.effort, o.resume, o.mcp))
  if (o.agent.provider === 'codex') buildCommandLine('codex', codexArgs(o.model, o.mode, o.images, o.access, o.effort, o.resume))
  if (o.mode === 'plan' && o.prompt.includes('Redacta la respuesta final para el usuario')) {
    await sleep(10)
    return { ok: true, text: 'Ya está hecho: el motor, la web y el script de build quedan en artifacts/. Para probarlo, abre artifacts/index.html.', usage: { input: 40, output: 20 } }
  }
  // Revisión del plan con ojos nuevos (planReview.ts): sin conversación, solo la petición y el plan.
  if (o.mode === 'plan' && o.prompt.includes('No has visto la conversación')) {
    await sleep(10)
    return { ok: true, text: planReviews.shift() ?? 'SIN HUECOS', usage: { input: 20, output: 5 } }
  }
  if (isVerify(o)) {
    verifying++
    await sleep(10 + verifyDelay)
    verifying--
    return { ok: true, text: verdicts.shift() ?? 'VEREDICTO: CUMPLE\nLeí los archivos y hacen lo pedido.', usage: { input: 30, output: 5 } }
  }
  if (o.mode === 'plan') {
    await sleep(20)
    // Respuesta al momento: el encargo corto. Si la prueba no dice qué contesta, cae al plan de siempre.
    const quick = o.prompt.includes('Antes de nada decides cómo atender') ? quickResponses[o.agent.id] : undefined
    const r = quick ?? planResponses[o.agent.id]
    assert.ok(r, `unexpected planner ${o.agent.id}`)
    // Como un CLI de verdad: primero cuenta lo que piensa y luego lo escribe a trozos antes de darlo entero.
    for (const th of planThoughts) {
      o.onThinking?.(th)
      await sleep(300)
    }
    if (o.onDraft && r.ok && draftChunk > 0) {
      for (let i = 0; i < r.text.length; i += draftChunk) {
        o.onDraft(r.text.slice(i, i + draftChunk))
        if (draftDelay) await sleep(draftDelay)
      }
      // Un pensamiento que llega después no tapa lo ya escrito.
      if (planThoughts.length) o.onThinking?.('Un pensamiento tardío')
      if (planThoughts.length) await sleep(300)
    }
    return r
  }
  const custom = workBehaviour(o)
  if (custom) return custom
  return defaultWork(o)
}

function plan(reply: string, tasks: unknown[], contract?: string, memory?: unknown[]): RunAgentResult {
  return { ok: true, text: '```json\n' + JSON.stringify({ reply, contract, memory, tasks }) + '\n```', usage: { input: 50, output: 10 } }
}

async function waitFor(pred: () => boolean, ms = 15000, what = 'condition'): Promise<void> {
  const t0 = Date.now()
  while (!pred()) {
    if (Date.now() - t0 > ms) throw new Error(`timeout waiting for ${what}`)
    await sleep(20)
  }
}

function runEvents(runId: string, from: number): CoworkEvent[] {
  return events.slice(from).filter((e) => !('runId' in e) || (e as { runId?: string }).runId === runId)
}

function finished(runId: string): CoworkEvent | undefined {
  return events.find((e) => e.kind === 'run.finished' && e.runId === runId)
}

function lastTasks(from: number): Map<string, Task> {
  const m = new Map<string, Task>()
  for (const e of events.slice(from)) if (e.kind === 'task.upsert') m.set(e.task.id, e.task)
  return m
}

function describe(e: CoworkEvent): string {
  switch (e.kind) {
    case 'agent.runtime':
      return `agent.runtime ${e.runtime.agentId}=${e.runtime.activity}${e.runtime.waitingFor ? `→${e.runtime.waitingFor}` : ''}${e.runtime.location === 'core' ? '@core' : ''} "${e.runtime.lastActivity ?? ''}"`
    case 'task.upsert':
      return `task.upsert "${e.task.title}" ${e.task.status} (${e.task.agentId})`
    case 'transfer.started':
      return `transfer ${e.transfer.fromId} → ${e.transfer.toId} "${e.transfer.label}"`
    case 'message.upsert':
      return `message ${e.message.author.type === 'agent' ? e.message.author.agentId : e.message.author.type}${e.message.tone === 'error' ? ' (error)' : ''}: ${e.message.text.split('\n')[0].slice(0, 60)}`
    case 'agent.spawned':
      return `agent.spawned ${e.agent.id} @${e.agent.stationId}`
    case 'agent.removed':
      return `agent.removed ${e.agentId}`
    case 'agent.moved':
      return `agent.moved ${e.agentId} → ${e.to}`
    case 'artifact.created':
      return `artifact.created ${e.artifact.relPath}`
    case 'task.completed':
      return `task.completed ${e.agentId}`
    case 'run.started':
    case 'run.finished':
      return `${e.kind}${e.kind === 'run.finished' ? ` ok=${e.ok}` : ''}`
    case 'quota.update':
      return 'quota.update'
    default:
      return e.kind
  }
}

let passed = 0
async function check(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn()
    passed++
    console.log(`  ok  ${name}`)
  } catch (e) {
    console.error(`FAIL  ${name}`)
    throw e
  }
}

async function main(): Promise<void> {
  // En macOS tmpdir está bajo /var, que validateWorkDir rechaza por ser una carpeta del sistema.
  const checkBase = join(process.cwd(), '.ai-cowork', 'entregables')
  mkdirSync(checkBase, { recursive: true })
  const root = mkdtempSync(join(checkBase, 'aicw-orch-'))
  usarCarpeta(root)
  process.env.CODEX_HOME = join(root, 'no-codex')
  try {
    const cfg = loadConfig()
    assert.equal(cfg.workspaceRoot, join(root, 'workspace'))
    assert.ok(readFileSync(join(root, 'workspace', 'config.json'), 'utf8').includes('"plannerOrder"'))
    assert.equal(cfg.planApproval, true, 'una cuenta nueva espera el visto bueno a cada plan')
    assert.equal(cfg.agentAccess, 'ask', 'una cuenta nueva empieza con permisos limitados')
    // El repaso del alma del coordinador es una llamada en segundo plano que estas pruebas no esperan.
    cfg.learnStyle = false
    cfg.suggestNext = false
    // Los escenarios de siempre ejecutan el plan al momento y con acceso completo; los demás lo cambian.
    cfg.planApproval = false
    cfg.agentAccess = 'full'
    // Muse viene en el equipo por defecto; aquí se apaga para que los repartos de siempre no cambien.
    const muse = cfg.agents.find((a) => a.id === 'muse')
    assert.ok(muse && muse.provider === 'muse' && muse.stationId === 'st-muse', 'Muse está en el equipo por defecto')
    muse.enabled = false
    store.initProjects(cfg.workspaceRoot)
    store.ensureFirstProject()
    initQuota(cfg.workspaceRoot, getConfig, allAgents)
    setQuotaProbing(false)
    initUsageLog(cfg.workspaceRoot)
    initRunJournal(cfg.workspaceRoot)
    initAgentSessions(cfg.workspaceRoot)
    __setBackendsForChecks({
      run: fakeRun,
      presence: async (a) =>
        a.provider === 'ollama'
          ? 'Modelo local no descargado: ejecuta `ollama pull qwen3:14b`'
          : a.provider === 'hermes' && !hermesOnline
            ? 'Hermes no disponible (prueba)'
            : null
    })
    initOrchestrator()
    await sleep(50)
    const project = store.listProjects()[0]
    assert.equal(project.name, 'Mi primer proyecto')

    await check('startup runtimes (qwen offline)', async () => {
      const rts = runtimeSnapshot()
      assert.deepEqual(rts.map((r) => r.agentId).sort(), ['claude', 'codex', 'gemini', 'hermes', 'qwen'])
      assert.equal(rts.find((r) => r.agentId === 'hermes')!.activity, 'offline')
      const q = rts.find((r) => r.agentId === 'qwen')!
      assert.equal(q.activity, 'offline')
      assert.match(q.reason ?? '', /ollama pull/)
    })

    // ---------- A: full run with deps, becario, light-model fallback, integration ----------
    await check('A: plan → becario → deps → artifacts → integration', async () => {
      const img = join(root, 'Mi foto.png')
      writeFileSync(img, 'png')
      planResponses = {
        claude: plan('Vamos a ello', [
          { key: 'req', title: 'Analizar requisitos', description: 'Lee attachments/Mi-foto.png', agent: 'gemini', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
          { key: 'script', title: 'Script de build', description: 'Crea build.py', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'text' },
          { key: 'web', title: 'Diseñar la web', description: 'Crea artifacts/index.html', agent: 'claude', difficulty: 'hard', dependsOn: ['req', 'script'], deliverable: 'file' }
        ])
      }
      workBehaviour = (o) =>
        o.agent.provider === 'codex' && o.model === 'gpt-6-luna'
          ? Promise.resolve({
              ok: false,
              text: '',
              usage: { input: 0, output: 0 },
              errorKind: 'failed',
              modelUnavailable: true,
              errorMessage: "The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account."
            })
          : null
      const from = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Haz una web', filePaths: [img] })
      await waitFor(() => !!finished(runId), 20000, 'run A')
      await waitFor(() => events.some((e) => e.kind === 'agent.removed'), 8000, 'becario removal')
      const evs = runEvents(runId, from)
      console.log('     --- event log (A) ---')
      for (const e of events.slice(from)) if (e.kind !== 'quota.update') console.log('     ' + describe(e))

      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
      const ts = lastTasks(from)
      assert.equal(ts.size, 3)
      for (const t of ts.values()) assert.equal(t.status, 'done', t.title)
      const script = [...ts.values()].find((t) => t.title === 'Script de build')!
      assert.equal(script.agentId, 'codex') // fell back to the parent with its main model
      assert.equal(script.model, 'gpt-6.1-sol')
      // Registro de la tarea: los dos intentos (el becario, rechazado, y Codex) con cómo acabó cada uno, y la verificación.
      // Los dos intentos van en el mismo mensaje del chat: por qué se repitió queda entre sus pasos.
      const notes = getTaskTrace(script.id).filter((e) => e.kind === 'note' || e.kind === 'error').map((e) => `${e.kind}:${e.title}`)
      assert.equal(notes.length, 8, notes.join(' | '))
      assert.match(notes[5], /^note:Claude comprueba el resultado contra la petición$/)
      assert.match(notes[6], /^note:Claude: cumple, sin pruebas ejecutadas/)
      // Lo que cambió queda guardado como instantáneas: se puede ver y deshacer.
      assert.match(notes[7], /^note:Cambios guardados: 1 archivo \(\+1 −0\)/)
      assert.match(notes[0], /^note:.+ empieza con .+ · esfuerzo medio$/)
      assert.match(notes[1], /^error:.*not supported/)
      assert.match(notes[2], /^note:El modelo .+ no está disponible: lo repito con el principal\.$/)
      assert.match(notes[3], /^note:Codex empieza con .+ · esfuerzo medio$/)
      assert.match(notes[4], /^note:Terminó en \d+ s/)
      const scriptBlocks = (store.getProject(project.id).messages as ChatMessage[]).filter((m) => m.work?.taskId === script.id)
      assert.equal(scriptBlocks.length, 1, 'una tarea, un solo bloque en el chat aunque se repita')
      assert.equal(scriptBlocks[0].work?.by, undefined, 'al final la hizo Codex, no su becario')
      const web = [...ts.values()].find((t) => t.title === 'Diseñar la web')!
      assert.equal(web.artifactIds.length, 1)
      assert.equal(web.progress, 1)
      // codex calls: light model first (becario), then main model; images only to... every work call gets them, adapters decide
      const codexCalls = calls.filter((c) => c.agentId.startsWith('codex') && c.mode === 'work')
      // Fácil y de solo texto: becario con el modelo ligero; rechazado → el principal. Siempre con esfuerzo medio (calidad por defecto).
      assert.deepEqual(codexCalls.map((c) => [c.agentId, c.model, c.effort]), [
        ['codex-becario-1', 'gpt-6-luna', 'medium'],
        ['codex', 'gpt-6.1-sol', 'medium']
      ])
      // Planificar con esfuerzo alto; la tarea difícil de Claude, con Opus y esfuerzo alto.
      assert.equal(calls.find((c) => isPlanCall(c))!.effort, 'high')
      const hard = calls.find((c) => c.prompt.includes('## Tu tarea: Diseñar la web'))!
      assert.deepEqual([hard.model, hard.effort], ['opus', 'high'])
      // Relativa a la carpeta del proyecto, o absoluta a ella si la tarea trabaja en una copia aparte.
      assert.equal(codexCalls[0].images.length, 1)
      assert.match(codexCalls[0].images[0].replace(/\\/g, '/'), /(^|\/)attachments\/Mi-foto\.png$/)
      const plannerCall = calls.find((c) => isPlanCall(c))!
      assert.match(plannerCall.prompt, /id: "qwen" · Qwen — .*disponible: no \(Modelo local no descargado/)
      // Ficha de cada agente: qué se le da mejor, qué evitar, modelos y cuota.
      assert.match(
        plannerCall.prompt,
        /id: "claude" · Claude — [^\n]*\n {2}se le da mejor: [^\n]+\n {2}evitar: [^\n]+\n {2}modelos: fáciles → Sonnet 5\.5 con esfuerzo medio[^\n]*difíciles → Opus 5\.5 con esfuerzo alto\n {2}cómo son: /
      )
      assert.match(plannerCall.prompt, /cuota restante: /)
      assert.match(plannerCall.prompt, /attachments\/Mi-foto\.png/)
      const webCall = calls.find((c) => c.prompt.includes('## Tu tarea: Diseñar la web'))!
      assert.match(webCall.prompt, /## Resultados de las tareas previas/)
      assert.match(webCall.prompt, /artifacts\/gemini-\d+\.md \(resultado de «Analizar requisitos»\)/)
      // Pizarra del equipo: kywai apunta quién terminó y con qué archivos, y la tarea siguiente lo ve.
      assert.match(webCall.prompt, /## Pizarra del equipo[^\n]*\n(- [^\n]+\n)*- \[\d+\] Gemini \(«Analizar requisitos»\): Terminó «Analizar requisitos»; archivos: artifacts\/gemini-\d+\.md/)

      const kinds = evs.map((e) => e.kind)
      assert.equal(kinds[0], 'message.upsert') // user message
      assert.equal(kinds[1], 'run.started')
      const spawned = events.slice(from).find((e) => e.kind === 'agent.spawned')
      assert.ok(spawned && spawned.kind === 'agent.spawned')
      assert.equal(spawned.agent.id, 'codex-becario-1')
      assert.equal(spawned.agent.color, SUBAGENT_COLOR)
      assert.equal(spawned.agent.stationId, 'st-sub-1')
      assert.equal(spawned.agent.parentId, 'codex')
      const labels = events.slice(from).filter((e) => e.kind === 'transfer.started').map((e) => (e.kind === 'transfer.started' ? e.transfer.label : ''))
      for (const l of ['Nueva tarea', 'Delegada: Script de build', 'Devuelta: Script de build', 'Analizar requisitos → Claude', 'Script de build → Claude', 'Resultado: Diseñar la web'])
        assert.ok(labels.includes(l), `transfer "${l}" missing in ${JSON.stringify(labels)}`)
      assert.ok(
        events.slice(from).some((e) => e.kind === 'agent.runtime' && e.runtime.agentId === 'claude' && e.runtime.activity === 'waiting' && !!e.runtime.waitingFor),
        'claude should wait for its dependencies'
      )
      const moves = events.slice(from).filter((e) => e.kind === 'agent.moved')
      assert.deepEqual(moves.map((e) => (e.kind === 'agent.moved' ? `${e.agentId}:${e.to}` : '')), ['claude:core', 'claude:station'])
      // La respuesta final de verdad (redactada por el coordinador con los resultados delante) y, debajo, la lista de ✓.
      const summary = events.slice(from).find((e) => e.kind === 'message.upsert' && e.message.text.includes('**Resumen del trabajo**'))
      assert.ok(summary && summary.kind === 'message.upsert')
      assert.ok(summary.message.text.startsWith('Ya está hecho: el motor, la web y el script de build'), summary.message.text)
      assert.ok(calls.slice(from).some((c) => isPlanCall(c) && c.prompt.includes('## Lo que hizo cada tarea') && c.prompt.includes('### «Script de build»')), 'el coordinador ve todos los resultados')
      assert.equal((summary.message.text.match(/✓/g) ?? []).length, 3)
      const arts = events.slice(from).filter((e) => e.kind === 'artifact.created')
      assert.equal(arts.length, 3)
      // Los archivos van en la carpeta desplegable del chat, no listados uno detrás de otro en el resumen.
      assert.ok(!summary.message.text.includes('**Archivos**'))
      assert.equal(summary.message.artifactIds?.length, 3)
      for (const e of events.slice(from)) {
        assert.ok(e.id && e.ts, 'every event needs id and ts')
        assert.equal(e.demo, undefined)
      }
      assert.equal(new Set(events.map((e) => e.id)).size, events.length, 'event ids unique')
      // runtime throttling: lastActivity text never repeats in consecutive emits for the same agent within the same state
      const rt = runtimeSnapshot()
      assert.ok(rt.every((r) => r.activity !== 'working' && r.activity !== 'thinking'), 'all idle at the end')
      assert.ok(!rt.some((r) => r.agentId.includes('becario')), 'becario removed')
    })

    // ---------- B: planner auth failure → next planner; task for blocked agent reassigned ----------
    await check('B: Claude auth error → Gemini plans; Claude task reassigned', async () => {
      planResponses = {
        claude: {
          ok: false,
          text: '',
          usage: { input: 0, output: 0 },
          errorKind: 'auth',
          errorMessage: 'Sesión de Claude expirada: abre una terminal, ejecuta `claude` e inicia sesión'
        },
        gemini: plan('Me encargo', [{ key: 'x', title: 'Revisar texto', description: 'Revisión y redacción', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      }
      workBehaviour = () => null
      const from = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Revisa el texto', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run B')
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
      const msgs = events.slice(from).filter((e) => e.kind === 'message.upsert').map((e) => (e.kind === 'message.upsert' ? e.message : null)!)
      assert.ok(msgs.some((m) => m.tone === 'error' && m.text.startsWith('No pude planificar: Sesión de Claude expirada')))
      const t = [...lastTasks(from).values()][0]
      assert.notEqual(t.agentId, 'claude')
      assert.equal(t.status, 'done')
      const claudeRt = runtimeSnapshot().find((r) => r.agentId === 'claude')!
      assert.equal(claudeRt.activity, 'error')
      assert.match(claudeRt.reason ?? '', /Sesión de Claude expirada/)
    })

    // ---------- C: quota error → retry once on another agent ----------
    await check('C: Gemini quota error → task reassigned to Codex', async () => {
      planResponses = {
        gemini: plan('Ok', [
          { key: 'a', title: 'Resumir documento', description: 'Resume', agent: 'gemini', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
          { key: 'b', title: 'Programar script', description: 'programar un script', agent: 'codex', difficulty: 'medium', dependsOn: ['a'], deliverable: 'text' }
        ])
      }
      workBehaviour = (o) =>
        o.agent.id === 'gemini'
          ? Promise.resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'quota', errorMessage: 'Gemini alcanzó su límite de uso' })
          : null
      const from = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Resume y programa', filePaths: [] })
      await waitFor(() => !!finished(runId), 12000, 'run C')
      const ts = [...lastTasks(from).values()]
      const a = ts.find((t) => t.title === 'Resumir documento')!
      assert.equal(a.status, 'done')
      assert.equal(a.agentId, 'codex')
      assert.equal(a.assignedBy, 'gemini')
      assert.ok(events.slice(from).some((e) => e.kind === 'transfer.started' && e.transfer.label === 'Reasignada: Resumir documento'))
      assert.equal(ts.find((t) => t.title === 'Programar script')!.status, 'done')
      assert.equal(runtimeSnapshot().find((r) => r.agentId === 'gemini')!.activity, 'error')
    })

    // ---------- D: generic failure cancels dependents ----------
    await check('D: generic failure sin compañero libre → dependents cancelled, run not ok', async () => {
      planResponses = {
        codex: plan('Ok', [
          { key: 'x', title: 'Paso 1', description: 'a', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' },
          { key: 'y', title: 'Paso 2', description: 'b', agent: 'codex', difficulty: 'medium', dependsOn: ['x'], deliverable: 'text' }
        ])
      }
      workBehaviour = () => Promise.resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'boom' })
      const fromCalls = calls.length
      const from = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Dos pasos', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run D')
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, false)
      const ts = [...lastTasks(from).values()]
      assert.equal(ts.find((t) => t.title === 'Paso 1')!.status, 'failed')
      // Claude y Gemini siguen bloqueados (B, C): sin compañero libre, no hay reintento.
      const tried = calls.slice(fromCalls).filter((c) => c.mode === 'work' && c.prompt.includes('## Tu tarea: Paso 1'))
      assert.equal(tried.length, 1)
      const y = ts.find((t) => t.title === 'Paso 2')!
      assert.equal(y.status, 'cancelled')
      assert.equal(y.error, 'Depende de una tarea fallida')
    })

    // ---------- E: cancel a running task ----------
    await check('E: cancelRun kills running work and finishes the run', async () => {
      planResponses = {
        codex: plan('Ok', [{ key: 'z', title: 'Tarea larga', description: 'a', agent: 'codex', difficulty: 'hard', dependsOn: [], deliverable: 'text' }])
      }
      workBehaviour = (o) =>
        new Promise((resolve) => {
          o.onActivity?.('Ejecutando: sleep', 'tool')
          o.signal.addEventListener('abort', () => resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'cancelled', errorMessage: 'Cancelada' }))
        })
      const from = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Algo largo', filePaths: [] })
      await waitFor(() => [...lastTasks(from).values()].some((t) => t.status === 'running'), 5000, 'task running')
      await waitFor(() => runtimeSnapshot().find((r) => r.agentId === 'codex')!.activity === 'working', 3000, 'codex working')
      cancelRun(runId)
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, false)
      assert.equal([...lastTasks(from).values()][0].status, 'cancelled')
      await sleep(100)
      assert.equal(runtimeSnapshot().find((r) => r.agentId === 'codex')!.activity, 'idle')
    })

    // ---------- F: modelo según dificultad y cadena de respaldo ----------
    await check('F: difícil → modelo potente; si se rechaza, habitual; si también, el del CLI', async () => {
      planResponses = {
        codex: plan('Ok', [{ key: 'h', title: 'Arquitectura', description: 'diseñar', agent: 'codex', difficulty: 'hard', dependsOn: [], deliverable: 'text' }])
      }
      const rejected = (o: RunAgentOptions): RunAgentResult => ({
        ok: false,
        text: '',
        usage: { input: 0, output: 0 },
        errorKind: 'failed',
        modelUnavailable: true,
        errorMessage: `The '${o.model}' model is not supported when using Codex with a ChatGPT account.`
      })
      workBehaviour = (o) => (o.mode === 'work' && o.model ? Promise.resolve(rejected(o)) : null)
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Diseña la arquitectura', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run F')
      // Lo difícil de Codex: GPT-6.1 Sol con esfuerzo muy alto (no Astra); si se rechaza, el del CLI, con el mismo esfuerzo.
      const work = calls.slice(from).filter((c) => c.mode === 'work').map((c) => [c.model, c.effort])
      assert.deepEqual(work, [
        ['gpt-6.1-sol', 'xhigh'],
        ['', 'xhigh']
      ])
      const t = [...lastTasks(fromEv).values()][0]
      assert.equal(t.status, 'done')
    })

    // ---------- G: un agente que no puede hacer la tarea no la da por hecha ----------
    await check('G: «BLOQUEADA: motivo» sin nadie que releve → espera tu decisión, sin poner al agente en error', async () => {
      planResponses = {
        codex: plan('Ok', [{ key: 'b', title: 'Tocar la app', description: 'editar src/', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' }])
      }
      workBehaviour = (o) =>
        o.mode === 'work'
          ? Promise.resolve({ ok: true, text: '**BLOQUEADA:** el código está fuera de la carpeta permitida.', usage: { input: 1, output: 1 } })
          : null
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Añade audio', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run G')
      const t = [...lastTasks(fromEv).values()][0]
      assert.equal(t.status, 'failed')
      assert.equal(t.error, 'Bloqueada: el código está fuera de la carpeta permitida.')
      assert.equal(t.needsYou, true, 'espera tu decisión')
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, false)
      const rt = runtimeSnapshot().find((r) => r.agentId === 'codex')!
      assert.notEqual(rt.activity, 'error', 'bloquearse no es un error del agente')
      assert.equal(rt.notice?.taskId, t.id, 'la tarjeta del agente lo avisa')
      assert.ok(rt.notice?.text.startsWith('el código está fuera'), 'con lo que explicó, sin el «BLOQUEADA:»')
      const item = listInbox().find((i) => i.kind === 'blocked' && i.taskId === t.id && !i.resolvedAt)!
      assert.ok(item, 'sale en «Te necesita»')
      assert.deepEqual(item.actions.map((a) => a.id), ['reply-blocked', 'relay-blocked'], 'sin nada hecho no se ofrece darla por buena')
    })

    // ---------- G2: si un agente se bloquea, otro compañero termina la tarea ----------
    await check('G2: «BLOQUEADA» → la tarea pasa a otro compañero y se completa', async () => {
      __clearBlocksForChecks() // Claude vuelve a estar disponible: planifica y puede recoger la tarea
      const p = plan('Ok', [{ key: 'i', title: 'Instalar dependencias', description: 'npm install', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      planResponses = { claude: p, codex: p }
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex'
          ? Promise.resolve({ ok: true, text: 'BLOQUEADA: npm devuelve EACCES.', usage: { input: 1, output: 1 } })
          : null
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Instala las dependencias', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run G2')
      const work = calls.slice(from).filter((c) => c.mode === 'work')
      assert.equal(work[0].agentId, 'codex')
      assert.ok(work[0].prompt.includes('Tienes acceso completo'), 'el agente sabe que puede instalar y usar internet')
      assert.equal(work.length, 2)
      assert.notEqual(work[1].agentId, 'codex')
      assert.equal([...lastTasks(fromEv).values()][0].status, 'done')
      assert.ok(events.slice(fromEv).some((e) => e.kind === 'message.upsert' && e.message.text.includes('Se la paso a')))
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
    })

    // ---------- G2b: el agente que nombró el usuario no se releva solo ----------
    await check('G2b: si falla el agente que nombraste, no se la pasa a otro: espera tu decisión en «Te necesita»', async () => {
      __clearBlocksForChecks()
      const p = plan('Ok', [{ key: 'n', title: 'Instalar dependencias', description: 'npm install', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      planResponses = { claude: p, codex: p }
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex'
          ? Promise.resolve({ ok: false, text: '', usage: { input: 1, output: 1 }, errorKind: 'failed', errorMessage: 'boom' })
          : null
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Quiero que lo haga Codex: instala las dependencias', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run G2b')
      const work = calls.slice(from).filter((c) => c.mode === 'work')
      assert.equal(work.length, 1, 'no se la pasó a nadie más')
      assert.equal(work[0].agentId, 'codex')
      const t = [...lastTasks(fromEv).values()][0]
      assert.equal(t.status, 'failed')
      assert.equal(t.needsYou, true, 'espera tu decisión')
      const item = listInbox().find((i) => i.kind === 'blocked' && i.taskId === t.id && !i.resolvedAt)!
      assert.ok(item, 'sale en «Te necesita»')
      assert.deepEqual(item.actions.map((a) => a.id), ['retry-stalled', 'relay-blocked'])
      assert.ok(!events.slice(fromEv).some((e) => e.kind === 'message.upsert' && e.message.text.includes('Se la paso a')), 'no avisa de un relevo')
    })

    // ---------- G3: se bloquea tras dejar algo hecho → resultado parcial y la decides tú ----------
    await check('G3: «BLOQUEADA» con archivos hechos → resultado parcial, sin relevo, y «Darla por buena» sigue con lo que dependía', async () => {
      __clearBlocksForChecks()
      const p = plan('Ok', [
        { key: 'v', title: 'Hacer los vídeos', description: 'generar vídeos', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
        { key: 'r', title: 'Resumir los vídeos', description: 'resumen', agent: 'claude', difficulty: 'easy', dependsOn: ['v'], deliverable: 'text' }
      ])
      planResponses = { claude: p, codex: p }
      workBehaviour = (o) => {
        if (o.mode !== 'work' || o.agent.id !== 'codex') return null
        mkdirSync(join(o.cwd, 'artifacts', 'videos'), { recursive: true })
        writeFileSync(join(o.cwd, 'artifacts', 'videos', 'prueba.mp4'), 'mp4')
        o.onFile?.(join(o.cwd, 'artifacts', 'videos', 'prueba.mp4'))
        return Promise.resolve({ ok: true, text: 'BLOQUEADA: falta un comando que genere el guion. El vídeo de prueba está en [vertical](<artifacts/videos/prueba.mp4>).', usage: { input: 1, output: 1 } })
      }
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Haz los vídeos', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run G3')
      const work = calls.slice(from).filter((c) => c.mode === 'work')
      assert.deepEqual(work.map((c) => c.agentId), ['codex'], 'con algo hecho no se pasa a otro agente')
      const ts = [...lastTasks(fromEv).values()].filter((x) => x.runId === runId)
      const v = ts.find((x) => x.title === 'Hacer los vídeos')!
      const r = ts.find((x) => x.title === 'Resumir los vídeos')!
      assert.ok(v.needsYou && v.status === 'failed' && v.artifactIds.length === 1, 'el vídeo queda como resultado parcial')
      assert.equal(r.status, 'cancelled')
      const msg = store.getProject(project.id).messages.find((m) => m.work?.taskId === v.id)!
      assert.equal(msg.work?.status, 'blocked')
      assert.ok(msg.text.includes('[vertical](<artifacts/videos/prueba.mp4>)') && msg.artifactIds?.length === 1, 'el chat enseña lo hecho, con sus enlaces')
      const item = listInbox().find((i) => i.kind === 'blocked' && i.taskId === v.id && !i.resolvedAt)!
      assert.deepEqual(item.actions.map((a) => a.id), ['accept-blocked', 'reply-blocked', 'relay-blocked'])
      assert.equal(runtimeSnapshot().find((x) => x.agentId === 'codex')?.activity === 'error', false)

      // Darla por buena: queda hecha y la que dependía de ella sigue.
      workBehaviour = () => null
      const fromCalls = calls.length
      const fromEv2 = events.length
      await settleBlocked(project.id, v.id, 'accept')
      await waitFor(() => events.slice(fromEv2).some((e) => e.kind === 'run.finished' && e.runId === runId), 10000, 'run G3 reanudada')
      const after = store.getProject(project.id).tasks.filter((x) => x.runId === runId)
      assert.equal(after.find((x) => x.id === v.id)?.status, 'done')
      assert.equal(after.find((x) => x.id === r.id)?.status, 'done')
      assert.equal(calls.slice(fromCalls).filter((c) => c.mode === 'work').length, 1, 'se hace la que dependía (y nada más)')
      assert.equal(runtimeSnapshot().find((x) => x.agentId === 'codex')?.notice, undefined, 'el aviso de la tarjeta se quita')
    })

    await check('G4: «Pasársela a otro agente» → la retoma otro sabiendo por qué se bloqueó', async () => {
      __clearBlocksForChecks()
      const p = plan('Ok', [{ key: 'w', title: 'Hacer el póster', description: 'póster', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' }])
      planResponses = { claude: p, codex: p }
      workBehaviour = (o) => {
        if (o.mode !== 'work' || o.agent.id !== 'codex') return null
        writeFileSync(join(o.cwd, 'poster-borrador.txt'), 'borrador')
        o.onFile?.(join(o.cwd, 'poster-borrador.txt'))
        return Promise.resolve({ ok: true, text: 'BLOQUEADA: no tengo la fuente tipográfica.', usage: { input: 1, output: 1 } })
      }
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Haz el póster', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run G4')
      const t = [...lastTasks(fromEv).values()].find((x) => x.runId === runId)!
      assert.ok(t.needsYou)
      workBehaviour = () => null
      const fromCalls = calls.length
      const fromEv2 = events.length
      const text = await settleBlocked(project.id, t.id, 'relay')
      assert.ok(text.includes('Le pasas'))
      await waitFor(() => events.slice(fromEv2).some((e) => e.kind === 'run.finished' && e.runId === runId), 10000, 'run G4 relevada')
      const work = calls.slice(fromCalls).filter((c) => c.mode === 'work')
      assert.equal(work.length, 1)
      assert.notEqual(work[0].agentId, 'codex')
      assert.ok(work[0].prompt.includes('Otro agente se bloqueó en esta tarea') && work[0].prompt.includes('no tengo la fuente tipográfica'), 'sabe por qué se bloqueó')
      assert.ok(!work[0].prompt.includes('se cerró la app'), 'no se le dice que se cerró la app')
      assert.equal(store.getProject(project.id).tasks.find((x) => x.id === t.id)?.status, 'done')
    })

    await check('G5: «Preguntarme antes» — Codex dice «PERMISO: …», se te pregunta en el chat y en «Te necesita» y sigue con acceso completo', async () => {
      __clearBlocksForChecks()
      getConfig().agentAccess = 'ask'
      try {
        const p = plan('Ok', [{ key: 'f', title: 'Instalar ffmpeg', description: 'instalar ffmpeg', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
        planResponses = { claude: p, codex: p }
        const seen: RunAgentOptions[] = []
        workBehaviour = (o) => {
          if (o.mode !== 'work' || o.agent.id !== 'codex') return null
          seen.push(o)
          return Promise.resolve(
            seen.length === 1
              ? { ok: true, text: 'PERMISO: instalar ffmpeg con brew para generar los vídeos.', usage: { input: 1, output: 1 }, sessionId: 'hilo-codex-1' }
              : { ok: true, text: 'Instalado.', usage: { input: 1, output: 1 } }
          )
        }
        const fromEv = events.length
        const { runId } = await sendMessage({ projectId: project.id, text: 'Instala ffmpeg', filePaths: [] })
        let item: ReturnType<typeof listInbox>[number] | undefined
        await waitFor(() => !!(item = listInbox().find((i) => i.kind === 'permission' && i.runId === runId && !i.resolvedAt)), 10000, 'permiso G5')
        assert.equal(seen[0].access, 'project', 'Codex no puede preguntar a mitad: trabaja en la carpeta')
        assert.ok(seen[0].prompt.includes('«PERMISO:»'), 'sabe cómo pedirlo')
        assert.deepEqual(item!.actions.map((a) => a.id), ['perm-deny', 'perm-once', 'perm-session'])
        const msg = store.getProject(project.id).messages.find((m) => m.permission?.inboxId === item!.id)
        assert.ok(msg && msg.permission?.state === 'pending' && msg.text.includes('instalar ffmpeg con brew'), 'también en el chat, con botones')
        assert.ok(!finished(runId), 'la petición espera tu respuesta')
        await actInbox(item!.id, 'perm-once')
        await waitFor(() => !!finished(runId), 10000, 'run G5')
        assert.equal(seen.length, 2)
        assert.equal(seen[1].access, 'full', 'con el permiso, acceso completo para esta tarea')
        assert.equal(seen[1].resume, 'hilo-codex-1', 'sigue en su misma sesión')
        assert.ok(seen[1].prompt.includes('## Permiso concedido'))
        assert.equal([...lastTasks(fromEv).values()].find((x) => x.runId === runId)?.status, 'done')
        assert.equal(store.getProject(project.id).messages.find((m) => m.id === msg!.id)?.permission?.state, 'once')
      } finally {
        getConfig().agentAccess = 'full'
      }
    })

    await check('G6: «Preguntarme antes» — Claude sabe cuándo espera tu respuesta (no se le corta por estar callado)', async () => {
      __clearBlocksForChecks()
      getConfig().agentAccess = 'ask'
      try {
        const p = plan('Ok', [{ key: 'c', title: 'Compilar', description: 'npm run build', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
        planResponses = { claude: p, codex: p }
        const seen: RunAgentOptions[] = []
        workBehaviour = (o) => {
          if (o.mode !== 'work' || o.agent.id !== 'claude') return null
          seen.push(o)
          return Promise.resolve({ ok: true, text: 'Hecho.', usage: { input: 1, output: 1 } })
        }
        const { runId } = await sendMessage({ projectId: project.id, text: 'Compila', filePaths: [] })
        await waitFor(() => !!finished(runId), 10000, 'run G6')
        // Sin el servidor MCP de kywai (las pruebas no lo arrancan) Claude no puede preguntar: trabaja en la carpeta y pide con «PERMISO:».
        assert.ok(seen[0].access === 'ask' || seen[0].access === 'project')
        assert.equal(typeof seen[0].isWaitingUser, 'function', 'se le dice cuándo espera tu respuesta')
      } finally {
        getConfig().agentAccess = 'full'
      }
    })

    // ---------- H: Hermes coordina (planifica) pero nunca recibe tareas ----------
    await check('H: Hermes planifica; si el plan le asigna una tarea, pasa a un trabajador', async () => {
      hermesOnline = true
      await refreshPresence()
      planResponses = {
        hermes: plan('Lo reparto yo', [{ key: 'h1', title: 'Resumen del proyecto', description: 'resumir', agent: 'hermes', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      }
      workBehaviour = () => null
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Resume el proyecto', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run H')
      const plannerCall = calls.slice(from).find((c) => isPlanCall(c))!
      assert.equal(plannerCall.agentId, 'hermes')
      assert.ok(!plannerCall.prompt.includes('id: "hermes"'), 'Hermes no aparece como trabajador en el equipo')
      const t = [...lastTasks(fromEv).values()][0]
      assert.notEqual(t.agentId, 'hermes')
      assert.equal(t.status, 'done')
      assert.ok(events.slice(fromEv).some((e) => e.kind === 'message.upsert' && e.message.author.type === 'agent' && e.message.author.agentId === 'hermes'))
    })

    // ---------- I: si el coordinador no devuelve el JSON pedido, planifica el siguiente ----------
    await check('I: Hermes responde sin plan válido → planifica Claude', async () => {
      hermesOnline = true
      await refreshPresence()
      planResponses = {
        hermes: { ok: true, text: 'El encargo llegó truncado. Reenvíame el texto completo.', usage: { input: 1, output: 1 } },
        claude: plan('¡Hola! ¿En qué te ayudo?', [])
      }
      const from = calls.length
      const fromEv = events.length
      // (Un «hola» a secas ya no pasa por el plan: lo contesta la respuesta al momento.)
      const { runId } = await sendMessage({ projectId: project.id, text: 'Prepara el informe del mes', filePaths: [] })
      await waitFor(() => !!finished(runId), 10000, 'run I')
      const planners = calls.slice(from).filter((c) => isPlanCall(c)).map((c) => c.agentId)
      // Hermes planifica, se le pide una vez que pase su texto al formato y, como tampoco lo da, planifica Claude.
      assert.deepEqual(planners, ['hermes', 'hermes', 'claude'])
      assert.ok(
        events.slice(fromEv).some((e) => e.kind === 'message.upsert' && e.message.author.type === 'agent' && e.message.author.agentId === 'claude' && e.message.text.includes('¡Hola!'))
      )
    })

    // ---------- J: en equipo, en paralelo con contrato común y una integración final ----------
    await check('J: en equipo → partes a la vez con el contrato común y luego «Integrar y probar»', async () => {
      const contract = 'motor/formulas.js exporta evaluar(texto, celdas) → número | texto | error. La interfaz vive en public/.'
      const teamPlan = plan(
        'Lo hacemos en equipo',
        [
          { key: 'motor', title: 'Motor de fórmulas', description: 'Crea motor/formulas.js', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
          { key: 'ui', title: 'Interfaz de la hoja', description: 'Crea public/index.html', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
          { key: 'int', title: 'Integrar y probar', description: 'Junta las partes', agent: 'codex', difficulty: 'medium', dependsOn: ['motor', 'ui'], deliverable: 'text' }
        ],
        contract
      )
      planResponses = { hermes: teamPlan, claude: teamPlan }
      workBehaviour = () => null
      const from = calls.length
      const fromEv = events.length
      const { runId } = await sendMessage({ projectId: project.id, text: 'Haz la hoja de cálculo en equipo', filePaths: [] })
      await waitFor(() => !!finished(runId), 15000, 'run J')
      const fin = finished(runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
      const ts = [...lastTasks(fromEv).values()]
      assert.equal(ts.length, 3)
      const motor = ts.find((t) => t.title === 'Motor de fórmulas')!
      const ui = ts.find((t) => t.title === 'Interfaz de la hoja')!
      const int = ts.find((t) => t.title === 'Integrar y probar')!
      // Las dos partes trabajan a la vez: cada una empieza antes de que termine la otra.
      assert.ok(motor.startedAt! < ui.finishedAt! && ui.startedAt! < motor.finishedAt!, 'motor e interfaz en paralelo')
      assert.ok(int.startedAt! >= Math.max(motor.finishedAt!, ui.finishedAt!), 'la integración espera a las dos')
      const work = calls.slice(from).filter((c) => c.mode === 'work')
      const parts = work.filter((c) => !c.prompt.includes('## Tu tarea: Integrar'))
      assert.equal(parts.length, 2)
      for (const c of parts) {
        assert.match(c.prompt, /## Contrato común del equipo\nOtros agentes construyen las otras partes A LA VEZ/)
        assert.ok(c.prompt.includes(contract))
      }
      const integ = work.find((c) => c.prompt.includes('## Tu tarea: Integrar'))!
      assert.match(integ.prompt, /júntalas respetándolo/)
      assert.ok(integ.prompt.includes(contract))
    })

    // ---------- K: una petición nueva mientras el equipo trabaja ----------
    await check('K: petición nueva con Codex ocupado → el coordinador lo sabe, lo libre empieza ya y se puede detener solo una', async () => {
      __clearBlocksForChecks()
      // Codex con una tarea a la vez (Ajustes): lo suyo espera. Las copias de un agente ocupado, en «Y».
      const codexOne = getConfig().agents.find((a) => a.id === 'codex')!
      codexOne.maxInstances = 1
      let release: () => void = () => undefined
      const hold = new Promise<void>((r) => (release = r))
      workBehaviour = (o) =>
        o.prompt.includes('## Tu tarea: Motor largo')
          ? (async () => {
              o.onFile?.(join(o.cwd, 'motor', 'formulas.js'))
              o.onActivity?.('Escribiendo motor/formulas.js', 'tool')
              await Promise.race([hold, new Promise((r) => o.signal.addEventListener('abort', r))])
              return { ok: true, text: 'Motor hecho', usage: { input: 10, output: 5 } }
            })()
          : null
      const p1 = plan('Ok', [{ key: 'm', title: 'Motor largo', description: 'motor/formulas.js', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      planResponses = { hermes: p1, claude: p1 }
      const fromEv = events.length
      const first = await sendMessage({ projectId: project.id, text: 'Haz el motor', filePaths: [] })
      await waitFor(() => [...lastTasks(fromEv).values()].some((t) => t.title === 'Motor largo' && t.status === 'running'), 5000, 'motor en marcha')
      // Antes de lanzar el CLI se guarda la instantánea de la carpeta: se espera a que el agente diga qué toca.
      await waitFor(() => calls.some((c) => c.prompt.includes('## Tu tarea: Motor largo')), 5000, 'motor lanzado')
      await sleep(50)

      const p2 = plan('Ok', [
        { key: 'd', title: 'Documentación', description: 'README', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' },
        { key: 'c', title: 'Script de Codex', description: 'otro script', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }
      ])
      planResponses = { hermes: p2, claude: p2 }
      const fromCalls = calls.length
      const second = await sendMessage({ projectId: project.id, text: 'Mientras tanto, escribe la documentación', filePaths: [] })
      await waitFor(() => calls.slice(fromCalls).some((c) => isPlanCall(c)), 5000, 'planificación de la segunda')
      const planner2 = calls.slice(fromCalls).find((c) => isPlanCall(c))!
      // El coordinador ve que Codex está ocupado (y con qué) y qué archivos se están tocando en la carpeta.
      assert.match(planner2.prompt, /id: "codex" · Codex — [^\n]*disponible: sí, pero ocupado ahora con «Motor largo» desde hace \d+ min/)
      assert.match(planner2.prompt, /ocupado ahora con «Motor largo»[^\n]*no puede llevar más a la vez \(su tope en Ajustes es una tarea a la vez\)/)
      assert.match(planner2.prompt, /## Trabajo en marcha en esta carpeta[^\n]*\n- (?:#\d+ )?«Motor largo» \(Codex, en marcha desde hace \d+ min\) · archivos que está tocando: motor\/formulas\.js/)
      // Lo de Claude (libre) empieza ya y sabe qué archivos no tocar; lo de Codex espera a que termine.
      await waitFor(() => calls.slice(fromCalls).some((c) => c.prompt.includes('## Tu tarea: Documentación')), 5000, 'documentación empezada')
      const doc = calls.slice(fromCalls).find((c) => c.prompt.includes('## Tu tarea: Documentación'))!
      assert.match(doc.prompt, /## Otras tareas trabajando ahora en esta misma carpeta\n[^\n]+\n- (?:#\d+ )?«Motor largo» .*motor\/formulas\.js/)
      assert.equal(
        calls.slice(fromCalls).some((c) => c.prompt.includes('## Tu tarea: Script de Codex')),
        false,
        'la tarea de Codex espera a que termine el motor'
      )
      assert.deepEqual(activeRunsFor(project.id), [first.runId, second.runId])
      // Detener solo la segunda: la primera sigue.
      cancelRun(second.runId)
      assert.deepEqual(activeRunsFor(project.id), [first.runId])
      assert.equal(finished(first.runId), undefined)
      release()
      await waitFor(() => !!finished(first.runId), 5000, 'la primera termina')
      const fin = finished(first.runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
      workBehaviour = () => null
      delete codexOne.maxInstances
    })

    await check('L: memoria del proyecto — el coordinador anota lo que decides, los agentes lo que descubren, y todos la leen', async () => {
      __clearBlocksForChecks()
      initSkills(join(root, 'workspace'))
      // Las tareas de las pruebas anteriores dejaron su resumen («Hecho en …»): se empieza con la memoria vacía.
      assert.ok(memoryOf(project.id).some((e) => e.kind === 'fact' && e.status === 'provisional' && e.text.startsWith('Hecho en «')), 'cada tarea deja su resumen')
      store.getProject(project.id).memory = []
      setInstructions(project.id, 'Antes de terminar, ejecuta npm test.')
      const codeDir = join(root, 'codigo-ai-cowork')
      setGuideEnv({ codeDir, webUrls: () => ['http://100.64.0.9:8787'] })
      workBehaviour = (o) =>
        o.prompt.includes('## Tu tarea: Base de datos')
          ? Promise.resolve({
              ok: true,
              text:
                'Hecho.\n\n## Para la memoria\n- decisión: Las reservas se guardan en SQLite.\n- pendiente: Falta validar el solape.\n\n## Habilidad nueva\n---\nname: Migrar la base\ndescription: Cómo migrar la base de reservas de SQLite sin perder datos\n---\n\n1. Copia reservas.db.\n2. Ejecuta las migraciones en orden y comprueba que las cuentas cuadran.\n',
              usage: { input: 10, output: 5 }
            })
          : null
      const p = plan(
        'Vale',
        [{ key: 'b', title: 'Base de datos', description: 'Crea la base', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' }],
        undefined,
        [{ kind: 'preference', text: 'Todo en TypeScript' }]
      )
      planResponses = { hermes: p, claude: p }
      const fromCalls = calls.length
      const fromEv = events.length
      const r1 = await sendMessage({ projectId: project.id, text: 'Prepara la base de datos; todo en TypeScript, por favor', filePaths: [] })
      await waitFor(() => !!finished(r1.runId), 8000, 'run L1')
      assert.deepEqual(
        memoryOf(project.id).map((e) => [e.id, e.kind, e.status, e.by, e.text]),
        [
          ['m1', 'preference', 'confirmed', 'user', 'Todo en TypeScript'],
          ['m2', 'decision', 'provisional', 'claude', 'Las reservas se guardan en SQLite.'],
          ['m3', 'pending', 'provisional', 'claude', 'Falta validar el solape.']
        ]
      )
      assert.ok(events.slice(fromEv).some((e) => e.kind === 'memory.updated' && e.projectId === project.id && e.memory.length === 3))
      // El procedimiento queda como habilidad provisional de este proyecto y el chat lo dice (sin pegar la sección).
      const learnedFile = join(skillsDir(), 'migrar-la-base', 'SKILL.md')
      assert.match(readFileSync(learnedFile, 'utf8'), new RegExp(`estado: provisional\\nproyecto: ${project.id}\\norigen: Claude, «Base de datos»`))
      const doneMsg = events
        .slice(fromEv)
        .filter((e): e is Extract<CoworkEvent, { kind: 'message.upsert' }> => e.kind === 'message.upsert' && e.message.runId === r1.runId)
        .map((e) => e.message.text)
        .find((m) => m.includes('Habilidad nueva por revisar'))
      assert.ok(doneMsg && doneMsg.includes('«migrar-la-base»') && !doneMsg.includes('## Habilidad nueva'), 'el chat avisa de la habilidad nueva')
      rmSync(join(skillsDir(), 'migrar-la-base'), { recursive: true, force: true })
      const planMsg = events
        .slice(fromEv)
        .find((e): e is Extract<CoworkEvent, { kind: 'message.upsert' }> => e.kind === 'message.upsert' && e.message.runId === r1.runId && !!e.message.taskIds?.length)!
      assert.match(planMsg.message.text, /\*Anotado en la memoria del proyecto:\* preferencia «Todo en TypeScript»/)
      // La tarea leyó las instrucciones y la memoria, y sabe cómo dejar sus notas.
      const task1 = calls.slice(fromCalls).find((c) => c.prompt.includes('## Tu tarea: Base de datos'))!
      assert.match(task1.prompt, /## Instrucciones del proyecto[^\n]*\nAntes de terminar, ejecuta npm test\./)
      assert.match(task1.prompt, /## Memoria del proyecto[\s\S]*- m1 · preferencia · fijado por el usuario, [^:]+: Todo en TypeScript/)
      assert.match(task1.prompt, /Termina SIEMPRE con una sección «## Para la memoria»[^\n]*Hecho en «Base de datos»/)
      // Lo que sabe de kywai: el coordinador, la guía entera; cada tarea, que no toque su código.
      assert.ok(task1.prompt.includes(`No modifiques nada en ${codeDir}: es el código de kywai`))
      const planner1 = calls.slice(fromCalls).find((c) => isPlanCall(c))!
      assert.match(planner1.prompt, /## Cómo funciona kywai[\s\S]*Ahora los agentes tienen acceso completo/)
      // La petición no habla de kywai: la lista de funciones de la app (con el enlace del acceso web) no va en el prompt.
      assert.ok(!planner1.prompt.includes('### Funciones de kywai') && !planner1.prompt.includes('Ahora mismo: http://100.64.0.9:8787'), 'sin la lista de funciones de la app')
      // La siguiente petición la ve entera.
      workBehaviour = () => null
      const p2 = plan('Decidimos SQLite y TypeScript.', [])
      planResponses = { hermes: p2, claude: p2 }
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: project.id, text: '¿Qué decidimos?', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 8000, 'run L2')
      const planner2 = calls.slice(from2).find((c) => isPlanCall(c))!
      assert.match(planner2.prompt, /- m1 · preferencia · fijado por el usuario/)
      assert.match(planner2.prompt, /- m2 · decisión · Claude \(«Base de datos»\), [^:]+: Las reservas se guardan en SQLite\./)
      assert.match(planner2.prompt, /- m3 · pendiente · Claude/)
      assert.match(planner2.prompt, /"memory": \[\{"kind"/)
      // Si la conversación habla de kywai, sí lleva la lista de funciones (con el enlace del acceso web).
      const from3 = calls.length
      const r3 = await sendMessage({ projectId: project.id, text: '¿Cómo entro desde el móvil?', filePaths: [] })
      await waitFor(() => !!finished(r3.runId), 8000, 'run L3')
      const planner3 = calls.slice(from3).find((c) => isPlanCall(c))!
      assert.match(planner3.prompt, /### Funciones de kywai[\s\S]*Ahora mismo: http:\/\/100\.64\.0\.9:8787\./)
    })

    await check('M: cada tarea con su criterio de aceptación y sus archivos; si toca los de otra, se avisa', async () => {
      workBehaviour = (o) => {
        const write = (rel: string, text: string): void => {
          mkdirSync(join(o.cwd, rel, '..'), { recursive: true })
          writeFileSync(join(o.cwd, rel), text)
          o.onFile?.(join(o.cwd, rel))
        }
        if (o.prompt.includes('## Tu tarea: Motor')) {
          write('artifacts/app/motor/reglas.js', 'export const evaluar = () => 1\n')
          return Promise.resolve({ ok: true, text: 'Motor listo', usage: { input: 10, output: 5 } })
        }
        if (o.prompt.includes('## Tu tarea: Interfaz')) {
          return (async () => {
            await sleep(150)
            write('artifacts/app/ui/index.html', '<html></html>\n')
            write('artifacts/app/motor/reglas.js', '// pisado por la interfaz, más largo que el original\n')
            return { ok: true, text: 'Interfaz lista', usage: { input: 10, output: 5 } }
          })()
        }
        return null
      }
      const p = plan(
        'En equipo',
        [
          { key: 'm', title: 'Motor', description: 'reglas', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file', acceptance: 'node --test pasa', files: ['artifacts/app/motor/'] },
          { key: 'u', title: 'Interfaz', description: 'html', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file', acceptance: 'la página carga sin errores', files: ['./artifacts/app/ui/'] }
        ],
        'motor/ exporta evaluar()'
      )
      planResponses = { hermes: p, claude: p }
      const fromCalls = calls.length
      const fromEv = events.length
      const r = await sendMessage({ projectId: project.id, text: 'Haz la app en equipo', filePaths: [] })
      await waitFor(() => !!finished(r.runId), 8000, 'run M')
      const ui = calls.slice(fromCalls).find((c) => c.prompt.includes('## Tu tarea: Interfaz'))!
      assert.match(ui.prompt, /## Criterio de aceptación\nLa tarea está hecha cuando: la página carga sin errores\nAntes de terminar, compruébalo tú mismo/)
      assert.match(ui.prompt, /## Tus archivos\nSolo puedes crear o modificar: artifacts\/app\/ui\/\./)
      const planMsg = events
        .slice(fromEv)
        .find((e): e is Extract<CoworkEvent, { kind: 'message.upsert' }> => e.kind === 'message.upsert' && e.message.runId === r.runId && !!e.message.taskIds?.length)!
      assert.equal(planMsg.message.contract, 'motor/ exporta evaluar()')
      const warn = events
        .slice(fromEv)
        .find((e): e is Extract<CoworkEvent, { kind: 'message.upsert' }> => e.kind === 'message.upsert' && e.message.text.startsWith('Aviso:'))
      assert.ok(warn, 'se avisa en el chat')
      assert.equal(warn.message.text, 'Aviso: Claude cambió archivos que no eran de su tarea «Interfaz»: `artifacts/app/motor/reglas.js` (de «Motor»). Revísalos si algo no encaja.')
      const ts = [...lastTasks(fromEv).values()]
      const iface = ts.find((t) => t.title === 'Interfaz')!
      assert.deepEqual(iface.outOfScope, ['artifacts/app/motor/reglas.js'])
      assert.equal(iface.acceptance, 'la página carga sin errores')
      assert.deepEqual(iface.files, ['artifacts/app/ui/'])
      assert.equal(ts.find((t) => t.title === 'Motor')!.outOfScope, undefined)
      assert.ok(getTaskTrace(iface.id).some((e) => e.kind === 'error' && e.title.startsWith('Cambió archivos fuera de su tarea')))
      workBehaviour = () => null
    })

    await check('N: reanudar lo que se quedó a medias al cerrar la app (sin repetir lo terminado)', async () => {
      workBehaviour = (o) =>
        o.prompt.includes('## Tu tarea: Segunda') && !o.prompt.includes('## Tarea retomada')
          ? (async () => {
              await new Promise((r) => o.signal.addEventListener('abort', r))
              return { ok: false, text: '', usage: { input: 5, output: 1 }, errorKind: 'cancelled', errorMessage: 'Cancelada' }
            })()
          : null
      const p = plan('Ok', [
        { key: 'a', title: 'Primera', description: 'uno', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' },
        { key: 'b', title: 'Segunda', description: 'dos', agent: 'claude', difficulty: 'medium', dependsOn: ['a'], deliverable: 'text' }
      ])
      planResponses = { hermes: p, claude: p }
      const fromEv = events.length
      const r = await sendMessage({ projectId: project.id, text: 'Dos pasos', filePaths: [] })
      await waitFor(() => [...lastTasks(fromEv).values()].some((t) => t.title === 'Segunda' && t.status === 'running'), 8000, 'segunda en marcha')
      await waitFor(() => calls.some((c) => c.prompt.includes('## Tu tarea: Segunda')), 5000, 'segunda lanzada')
      cancelRun(r.runId, 'quit') // como al cerrar la app
      await sleep(50)
      const before = [...lastTasks(fromEv).values()]
      assert.equal(before.find((t) => t.title === 'Primera')!.status, 'done')
      assert.deepEqual([before.find((t) => t.title === 'Segunda')!.status, before.find((t) => t.title === 'Segunda')!.error], ['cancelled', INTERRUPTED_ERROR])

      const fromCalls = calls.length
      const fromEv2 = events.length
      await resumeRun(project.id, r.runId)
      await waitFor(() => events.slice(fromEv2).some((e) => e.kind === 'run.finished' && e.runId === r.runId), 8000, 'reanudada termina')
      const again = calls.slice(fromCalls).filter((c) => c.mode === 'work')
      assert.equal(again.length, 1, 'solo se repite lo que quedó a medias')
      assert.match(again[0].prompt, /## Tu tarea: Segunda[\s\S]*## Tarea retomada/)
      assert.match(again[0].prompt, /## Resultados de las tareas previas\n### Primera \(Claude\)/)
      const fin = events.slice(fromEv2).find((e) => e.kind === 'run.finished' && e.runId === r.runId)!
      assert.equal(fin.kind === 'run.finished' && fin.ok, true)
      const usage = usageRuns().find((u) => u.runId === r.runId)!
      assert.equal(usage.status, 'ok')
      assert.ok((usage.pausedMs ?? 0) >= 40, `tiempo parado: ${usage.pausedMs}`)
      assert.equal(usage.calls.filter((c) => c.kind === 'task').length, 3)
      await assert.rejects(resumeRun(project.id, r.runId), /No hay tareas interrumpidas/)
      workBehaviour = () => null
    })

    await check('O: a la vez, los archivos que crea el comando de otra tarea no se los apunta el modelo local que termina antes', async () => {
      const offlineHermes = async (a: { provider: string }): Promise<string | null> => (a.provider === 'hermes' && !hermesOnline ? 'Hermes no disponible (prueba)' : null)
      __setBackendsForChecks({ run: fakeRun, presence: offlineHermes })
      await refreshPresence()
      let release: () => void = () => undefined
      const hold = new Promise<void>((r) => (release = r))
      workBehaviour = (o) =>
        o.prompt.includes('## Tu tarea: App Android')
          ? (async () => {
              // Como «npx cap add android»: muchos archivos y ninguno se informa.
              mkdirSync(join(o.cwd, 'android', 'app'), { recursive: true })
              for (const f of ['build.gradle', 'app/AndroidManifest.xml', 'gradlew']) writeFileSync(join(o.cwd, 'android', f), f)
              await Promise.race([hold, new Promise((r) => o.signal.addEventListener('abort', r))])
              return { ok: true, text: 'APK lista', usage: { input: 10, output: 5 } }
            })()
          : o.prompt.includes('## Tu tarea: Música')
            ? (async () => {
                await sleep(80)
                return { ok: true, text: '# Pistas\nDo Re Mi', usage: { input: 10, output: 5 } }
              })()
            : null
      const p = plan('Ok', [
        { key: 'a', title: 'App Android', description: 'apk', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
        { key: 'm', title: 'Música', description: 'notas', agent: 'qwen', difficulty: 'easy', dependsOn: [], deliverable: 'file' }
      ])
      planResponses = { hermes: p, claude: p }
      const fromEv = events.length
      const r = await sendMessage({ projectId: project.id, text: 'APK y música', filePaths: [] })
      await waitFor(() => [...lastTasks(fromEv).values()].some((t) => t.title === 'Música' && t.status === 'done'), 8000, 'música hecha')
      release()
      await waitFor(() => !!finished(r.runId), 8000, 'run O')
      const paths = new Map<string, string>()
      for (const e of events.slice(fromEv)) if (e.kind === 'artifact.created') paths.set(e.artifact.id, e.artifact.relPath)
      const ts = [...lastTasks(fromEv).values()]
      const music = ts.find((t) => t.title === 'Música')!
      const android = ts.find((t) => t.title === 'App Android')!
      assert.equal(music.agentId, 'qwen')
      assert.deepEqual(music.artifactIds.map((id) => paths.get(id)).filter((p) => !p?.startsWith('artifacts/')), [], 'la música solo se lleva su archivo')
      assert.equal(music.artifactIds.length, 1)
      assert.deepEqual(android.artifactIds.map((id) => paths.get(id)).sort(), ['android/app/AndroidManifest.xml', 'android/build.gradle', 'android/gradlew'])
      workBehaviour = () => null
      __setBackendsForChecks({
        run: fakeRun,
        presence: async (a) => (a.provider === 'ollama' ? 'Modelo local no descargado: ejecuta `ollama pull qwen3:14b`' : offlineHermes(a))
      })
      await refreshPresence()
    })

    await check('Q: visto bueno — el plan espera; cambios replanifican con el plan anterior; «sí» lo aprueba; sobrevive a un reinicio', async () => {
      const qp = store.createProject('Visto bueno')
      getConfig().planApproval = true
      try {
        const p1 = plan('He entendido que quieres una web. Codex la programa y Claude diseña la portada.', [
          { key: 'web', title: 'Programar la web', description: 'Crea artifacts/index.html', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
          { key: 'portada', title: 'Diseñar la portada', description: 'Crea artifacts/portada.md', agent: 'claude', difficulty: 'easy', dependsOn: ['web'], deliverable: 'file' }
        ], '', [{ kind: 'preference', text: 'Todo en HTML sin frameworks' }])
        planResponses = { hermes: p1, claude: p1 }
        const proposals = (): ChatMessage[] => store.getProject(qp.id).messages.filter((m) => !!m.proposal)
        const fromEv = events.length
        const fromCalls = calls.length
        const memoryBefore = memoryOf(qp.id).length
        const r1 = await sendMessage({ projectId: qp.id, text: 'Hazme una web', filePaths: [] })
        await waitFor(() => !!finished(r1.runId), 5000, 'plan propuesto')
        const first = proposals().at(-1)!
        assert.equal(first.proposal!.status, 'pending')
        assert.deepEqual(first.proposal!.tasks.map((t) => [t.title, t.agentId, t.dependsOn]), [['Programar la web', 'codex', []], ['Diseñar la portada', 'claude', ['web']]])
        assert.equal(first.taskIds, undefined)
        assert.equal(lastTasks(fromEv).size, 0, 'nada empieza sin tu visto bueno')
        assert.ok(!calls.slice(fromCalls).some((c) => c.mode === 'work'))
        assert.equal(memoryOf(qp.id).length, memoryBefore, 'la memoria se anota al aprobar')
        assert.equal(activeRunsFor(qp.id).length, 0)
        assert.ok(calls.slice(fromCalls).find((c) => isPlanCall(c))!.prompt.includes('Nadie empieza hasta que el usuario aprueba tu plan'))
        // Antes de enseñarlo, uno o dos agentes de otra familia que el coordinador lo revisan sin la conversación.
        const reviews = calls.slice(fromCalls).filter((c) => c.prompt.includes('No has visto la conversación'))
        assert.ok(reviews.length >= 1 && reviews.length <= 2, 'el plan lo revisan uno o dos agentes')
        assert.ok(reviews.every((c) => isPlanCall(c) && c.agentId !== 'hermes'), 'solo lectura y no el coordinador')
        assert.match(reviews[0].prompt, /Programar la web \(Codex, medium\)/)
        assert.match(first.text, /Revisado con ojos nuevos .*no ven huecos/)

        // Cambios: se planifica otra vez con el plan anterior y su respuesta; el anterior queda «revised».
        const p2 = plan('Vale: lo hace todo Codex.', [
          { key: 'web', title: 'Programar la web y la portada', description: 'Crea artifacts/index.html con la portada', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' }
        ])
        planResponses = { hermes: p2, claude: p2 }
        const callsBefore = calls.length
        const r2 = await sendMessage({ projectId: qp.id, text: 'Mejor que lo haga todo Codex', filePaths: [] })
        assert.equal(proposals().find((m) => m.id === first.id)!.proposal!.status, 'revised')
        await waitFor(() => !!finished(r2.runId), 5000, 'plan cambiado')
        const replan = calls.slice(callsBefore).find((c) => isPlanCall(c))!.prompt
        assert.match(replan, /## Petición del usuario\nHazme una web\n/)
        assert.match(replan, /- web: «Programar la web» → Codex \(medium\): Crea artifacts\/index\.html/)
        assert.match(replan, /- portada: «Diseñar la portada» → Claude \(easy\), después de web/)
        assert.match(replan, /## Su respuesta a ese plan\nMejor que lo haga todo Codex/)
        const second = proposals().at(-1)!
        assert.equal(second.proposal!.status, 'pending')
        // Un plan de una sola tarea media no se revisa: no merece la pena.
        assert.ok(!calls.slice(callsBefore).some((c) => c.prompt.includes('No has visto la conversación')))
        assert.equal(second.proposal!.request, 'Hazme una web\n\nCambios que pidió al revisar el plan: Mejor que lo haga todo Codex')

        // Reinicio de la app: el plan sigue guardado en su mensaje y se aprueba igual. «Sí, adelante» lo aprueba sin replanificar.
        store.flushAll()
        const callsBeforeYes = calls.length
        const fromYes = events.length
        const yes = await sendMessage({ projectId: qp.id, text: 'Sí, adelante', filePaths: [] })
        assert.equal(yes.runId, second.runId)
        // La misma petición vuelve a empezar (run.started) y termina cuando acaba su trabajo.
        assert.ok(events.slice(fromYes).some((e) => e.kind === 'run.started' && e.runId === second.runId))
        await waitFor(() => !!events.slice(fromYes).find((e) => e.kind === 'run.finished' && e.runId === second.runId && e.ok), 8000, 'plan aprobado y terminado')
        assert.ok([...lastTasks(fromYes).values()].every((t) => t.status === 'done'))
        assert.ok(!calls.slice(callsBeforeYes).some((c) => isPlanCall(c) && !c.prompt.includes('«VEREDICTO: CUMPLE»')), 'aprobar no vuelve a planificar')
        const work = calls.slice(callsBeforeYes).find((c) => c.mode === 'work')!
        assert.equal(work.agentId, 'codex')
        assert.match(work.prompt, /Cambios que pidió al revisar el plan: Mejor que lo haga todo Codex/)
        const approved = store.getProject(qp.id).messages.find((m) => m.id === second.id)!
        assert.equal(approved.proposal!.status, 'approved')
        assert.equal(approved.taskIds?.length, 1)
        assert.match(approved.text, /Anotado en la memoria del proyecto/)
        assert.ok(memoryOf(qp.id).length > memoryBefore || approved.text.includes('Anotado'), 'la memoria se anota al aprobar')
        await assert.rejects(approvePlan(qp.id, second.id), /ya está en marcha|ya no está pendiente/)
        await assert.rejects(approvePlan(qp.id, first.id), /ya no está pendiente/)

        // Descartar: no se hace nada.
        planResponses = { hermes: p1, claude: p1 }
        planReviews.push('Lo he mirado.\n- [aviso] La portada depende de la web sin motivo\n- [grave] Nadie prueba la web antes de entregarla', '- [grave] nadie prueba la web antes de entregarla')
        const r3 = await sendMessage({ projectId: qp.id, text: 'Ahora otra web', filePaths: [] })
        await waitFor(() => !!finished(r3.runId), 5000, 'tercer plan')
        const third = proposals().at(-1)!
        // Lo que encuentran sale debajo del plan, lo grave primero y sin repetir.
        assert.match(third.text, /Esto es lo que ven:\*\n- \*\*Importante:\*\* Nadie prueba la web antes de entregarla\n- Ojo: La portada depende de la web sin motivo\n/)
        assert.equal(third.text.match(/prueba la web/gi)?.length, 1)
        planReviews.length = 0
        const fromReject = events.length
        rejectPlan(qp.id, third.id)
        assert.equal(store.getProject(qp.id).messages.find((m) => m.id === third.id)!.proposal!.status, 'rejected')
        await sleep(100)
        assert.equal(lastTasks(fromReject).size, 0)
        assert.throws(() => rejectPlan(qp.id, third.id), /ya no está pendiente/)

        // Lo que se aprueba es lo que se ve: si kywai ajusta el plan del coordinador, el mensaje lo dice.
        const p4 = plan('Claude diseña la API y Codex la programa.', [
          { key: 'd', title: 'Diseñar la API', description: 'Rutas y formatos', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' },
          { key: 'p', title: 'Programar la API', description: 'Crea server.js', agent: 'codex', difficulty: 'medium', dependsOn: ['d'], deliverable: 'file' }
        ])
        planResponses = { hermes: p4, claude: p4 }
        const r4 = await sendMessage({ projectId: qp.id, text: 'Hazme una API', filePaths: [] })
        await waitFor(() => !!finished(r4.runId), 5000, 'plan ajustado')
        const fourth = proposals().at(-1)!
        assert.deepEqual(fourth.proposal!.tasks.map((t) => t.title), ['Programar la API'])
        assert.match(fourth.text, /\*Ajustes de kywai al plan:\* «Diseñar la API» lo hace quien construye \(«Programar la API»\)\./)
        rejectPlan(qp.id, fourth.id)
      } finally {
        getConfig().planApproval = false
      }
    })

    await check('R: con capturas adjuntas planifica quien puede verlas (Hermes solo lee texto)', async () => {
      const rp = store.createProject('Capturas')
      __clearBlocksForChecks()
      hermesOnline = true
      await refreshPresence()
      planResponses = { hermes: plan('Respuesta de Hermes', []), claude: plan('En la captura se ve la pestaña Memoria: sí se recordará.', []) }
      const img = join(root, 'captura-001525.png')
      writeFileSync(img, 'png')
      const from = calls.length
      const r1 = await sendMessage({ projectId: rp.id, text: '¿Esto aquí está bien? ¿Se recordará?', filePaths: [img] })
      await waitFor(() => !!finished(r1.runId), 5000, 'respuesta con captura')
      const withImage = calls.slice(from).filter((c) => isPlanCall(c))
      assert.deepEqual(withImage.map((c) => c.agentId), ['claude'], 'la mira Claude, no Hermes')
      assert.match(withImage[0].prompt, /Hay imágenes adjuntas \(capturas, fotos\): ábrelas y míralas/)
      assert.match(withImage[0].prompt, /captura-001525\.png/)
      // Sin capturas, coordina Hermes como siempre.
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: rp.id, text: '¿Y sin captura?', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 5000, 'respuesta sin captura')
      assert.deepEqual(calls.slice(from2).filter((c) => isPlanCall(c)).map((c) => c.agentId), ['hermes'])
    })

    await check('S: cada tarea cuenta en el chat lo que hace (frases cortas y herramientas en una línea) y acaba con su resultado', async () => {
      const sp = store.createProject('Avisos')
      hermesOnline = false
      await refreshPresence()
      const p = plan('Ok', [{ key: 'f', title: 'Arreglar el formulario', description: 'validar el correo', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      planResponses = { claude: p, codex: p }
      workBehaviour = (o) =>
        o.mode === 'work'
          ? (async () => {
              o.onTrace?.({ type: 'text', text: 'Reviso cómo valida el formulario.' })
              o.onTrace?.({ type: 'tool', id: 'r1', tool: 'read', title: 'Leyendo src/form.ts' })
              o.onTrace?.({ type: 'tool', id: 'c1', tool: 'command', title: 'Ejecutando: npm test' })
              o.onTrace?.({ type: 'result', id: 'c1', ok: false, output: '1 failing' })
              await sleep(1300)
              o.onTrace?.({ type: 'text', text: 'Falla la prueba del correo: añado la comprobación.' })
              o.onTrace?.({ type: 'tool', id: 'e1', tool: 'edit', title: 'Editando src/form.ts' })
              o.onTrace?.({ type: 'text', text: 'Listo: ya valida el correo.' })
              return { ok: true, text: 'Listo: ya valida el correo.', usage: { input: 1, output: 1 } }
            })()
          : null
      const fromEv = events.length
      const from = calls.length
      const { runId } = await sendMessage({ projectId: sp.id, text: 'Arregla el formulario', filePaths: [] })
      // Mientras trabaja, su mensaje ya cuenta lo que hace.
      await waitFor(
        () => events.slice(fromEv).some((e) => e.kind === 'message.upsert' && e.message.work?.status === 'running' && e.message.work.steps.length >= 2),
        5000,
        'avisos mientras trabaja'
      )
      await waitFor(() => !!finished(runId), 10000, 'run S')
      assert.ok(calls.slice(from).some((c) => c.mode === 'work' && c.prompt.includes('cuenta lo que haces en frases cortas')), 'se le pide que lo cuente')
      const works = store.snapshotProject(sp.id).messages.filter((m) => m.work)
      assert.equal(works.length, 1, 'un mensaje por tarea, con el resultado dentro')
      const m = works[0]
      assert.equal(m.author.type === 'agent' && m.author.agentId, 'codex')
      assert.equal(m.work!.status, 'done')
      assert.equal(m.text, 'Listo: ya valida el correo.')
      // La última frase es el resultado: no se repite en los pasos.
      assert.deepEqual(m.work!.steps, [
        { kind: 'note', text: 'Reviso cómo valida el formulario.' },
        {
          kind: 'tools',
          summary: 'Ejecutó un comando y leyó un archivo',
          items: ['Leyendo src/form.ts', 'Ejecutando: npm test'],
          refs: [
            { id: '1-3', tool: 'read' },
            { id: '1-4', ok: false, tool: 'command' }
          ],
          failed: 1
        },
        { kind: 'note', text: 'Falla la prueba del correo: añado la comprobación.' },
        { kind: 'tools', summary: 'Editó un archivo', items: ['Editando src/form.ts'], refs: [{ id: '1-6', tool: 'edit' }] }
      ])

      // Si no puede, su mensaje lo dice; el compañero que la retoma tiene el suyo.
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex'
          ? Promise.resolve({ ok: false, text: '', errorKind: 'failed', errorMessage: 'npm devuelve EACCES.', usage: { input: 1, output: 1 } })
          : null
      const r2 = await sendMessage({ projectId: sp.id, text: 'Otra vez', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 10000, 'run S2')
      const second = store.snapshotProject(sp.id).messages.filter((x) => x.work && x.runId === r2.runId)
      assert.deepEqual(second.map((x) => [x.work!.status, x.tone ?? 'normal']), [['failed', 'error'], ['done', 'normal']])
      assert.match(second[0].text, /^No pude completar «Arreglar el formulario»: npm devuelve EACCES\. Se la paso a /)
    })

    await check('U: el resultado lo comprueba otro agente de otra familia; si ve fallos, el autor corrige una vez', async () => {
      hermesOnline = false
      await refreshPresence()
      const up = store.createProject('Verificado')
      planResponses = {
        claude: plan('Codex lo hace.', [
          { key: 't1', title: 'Formulario de alta', description: 'Crea artifacts/alta.html con validación.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'el correo se valida' }
        ])
      }
      verdicts = ['VEREDICTO: FALLOS\n- artifacts/alta.html: no valida el correo (falta la expresión regular).']
      workBehaviour = () => null
      const from = calls.length
      const { runId } = await sendMessage({ projectId: up.id, text: 'Haz el formulario de alta', filePaths: [] })
      await waitFor(() => !!finished(runId), 15000, 'run U')
      const seq = calls.slice(from).map((c) => `${c.mode}:${c.agentId}`)
      // Codex trabaja → Claude (otra familia) verifica en modo plan → Codex corrige → Claude vuelve a verificar.
      assert.deepEqual(seq, ['plan:claude', 'work:codex', 'plan:claude', 'work:codex', 'plan:claude'])
      const fix = calls.slice(from)[3]
      assert.ok(fix.prompt.includes('## Corrección pedida por el verificador') && fix.prompt.includes('falta la expresión regular'), 'el autor recibe los fallos')
      // Corrige en la misma sesión del CLI con la que hizo el trabajo (la primera vez no hay nada que retomar).
      assert.equal(calls.slice(from)[1].resume, undefined)
      assert.match(fix.resume ?? '', /^codex-sess-\d+$/)
      assert.ok(fix.prompt.includes('## Retomas tu sesión anterior'), 'se le dice que retoma su sesión')
      const verify = calls.slice(from)[2]
      assert.ok(verify.prompt.includes('## Petición original del usuario') && verify.prompt.includes('Formulario de alta'), 'el verificador ve la petición y la tarea')
      const msgs = store.snapshotProject(up.id).messages
      // El ir y venir de la revisión no sale en el chat (queda en el registro de la tarea): un solo bloque, sin
      // mensaje del verificador ni la línea «✔ … comprobó el resultado».
      assert.ok(!msgs.some((m) => m.text.includes('vio fallos')), 'la revisión no sale en el chat')
      const blocks = msgs.filter((m) => m.work && m.runId === runId)
      assert.equal(blocks.length, 1, 'un solo bloque para la tarea y su corrección')
      const done = msgs.find((m) => m.work?.status === 'done')!
      assert.ok(!done.text.includes('comprobó el resultado'), done.text)
      const task = store.snapshotProject(up.id).tasks.find((t) => t.runId === runId)!
      assert.equal(task.status, 'done')
      assert.deepEqual([task.verification?.by, task.verification?.ok, task.verification?.fixes], ['claude', true, 1])
      const usage = usageRuns().find((r) => r.runId === runId)!
      assert.deepEqual(usage.calls.map((c) => c.kind), ['plan', 'task', 'verify', 'task', 'verify'])

      // «Sin revisión» se lo salta; y una tarea de solo texto no se verifica.
      verdicts = []
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: up.id, text: 'Haz el formulario de alta, sin revisión', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 15000, 'run U2')
      assert.deepEqual(calls.slice(from2).map((c) => `${c.mode}:${c.agentId}`), ['plan:claude', 'work:codex'])
      // La segunda petición no era continuación: empieza de cero. Y queda guardada la última sesión del proyecto.
      assert.equal(calls.slice(from2)[1].resume, undefined)
      assert.ok(existsSync(join(root, 'workspace', 'agent-sessions', `${up.id}.json`)), 'agent-sessions/<proyecto>.json')

      // Una continuación («continues»: true) retoma la última sesión de ese agente en el proyecto.
      planResponses = {
        claude: plan('Codex sigue.', [
          { key: 't1', title: 'Añadir el teléfono al formulario', description: 'Amplía artifacts/alta.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'pide teléfono', continues: true }
        ])
      }
      const from3 = calls.length
      const r3 = await sendMessage({ projectId: up.id, text: 'Ahora añade el teléfono, sin revisión', filePaths: [] })
      await waitFor(() => !!finished(r3.runId), 15000, 'run U3')
      const cont = calls.slice(from3).find((c) => c.mode === 'work')!
      assert.match(cont.resume ?? '', /^codex-sess-\d+$/)
      assert.ok(cont.prompt.includes('## Retomas tu sesión anterior'))
      const t3 = store.snapshotProject(up.id).tasks.find((t) => t.runId === r3.runId)!
      assert.equal(t3.continues, true)

      // Si la tarea toca una web, el verificador recibe capturas a tamaño de escritorio y de móvil, y los errores al abrirla.
      const shotPages: string[] = []
      __setUiCapturerForChecks(async (_dir, pages, _out, tag) => {
        shotPages.push(...pages)
        return { shots: [{ path: `.ai-cowork/verificacion/${tag}-1-escritorio.png`, page: pages[0], view: 'escritorio' }, { path: `.ai-cowork/verificacion/${tag}-1-movil.png`, page: pages[0], view: 'móvil' }], errors: ['[móvil] consola: boom is not defined (app.js:3)'], problems: ['[móvil] La página mide 700 px de ancho y la pantalla 390'], outline: '- encabezado 1 «Tienda»' }
      })
      planResponses = {
        claude: plan('Codex hace la web.', [
          { key: 't1', title: 'Página de la tienda', description: 'Crea web/index.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'se ve en el móvil' }
        ])
      }
      workBehaviour = (o) => {
        if (o.mode !== 'work') return null
        mkdirSync(join(o.cwd, 'web'), { recursive: true })
        writeFileSync(join(o.cwd, 'web', 'index.html'), '<h1>Tienda</h1>')
        o.onFile?.(join(o.cwd, 'web', 'index.html'))
        return Promise.resolve({ ok: true, text: 'Hecho: web/index.html', usage: { input: 10, output: 5 } })
      }
      try {
        const from4 = calls.length
        const r4 = await sendMessage({ projectId: up.id, text: 'Haz la página de la tienda', filePaths: [] })
        await waitFor(() => !!finished(r4.runId), 15000, 'run U4')
        const v4 = calls.slice(from4).find(isVerifyCall)!
        assert.deepEqual(shotPages, ['web/index.html'])
        assert.equal(v4.images.length, 2)
        assert.match(v4.images[1], /^\.ai-cowork\/verificacion\/.+-movil\.png$/)
        assert.ok(v4.prompt.includes('## Cómo se ve') && v4.prompt.includes('boom is not defined'), 'el verificador sabe qué mirar y ve los errores')
        assert.ok(v4.prompt.includes('Fallos que midió kywai') && v4.prompt.includes('700 px de ancho'), 'el verificador recibe los fallos medidos')
        assert.ok(v4.prompt.includes('encabezado 1 «Tienda»'), 'y el esquema de la página')
      } finally {
        __setUiCapturerForChecks(null)
        workBehaviour = () => null
      }
    })

    await check('U2: sin veredicto se pide otra vez y si no llega queda «sin verificar»; con fallos, 2 correcciones, un relevo y «requiere intervención»', async () => {
      hermesOnline = false
      await refreshPresence()
      const pr = store.createProject('Revisión estricta')
      planResponses = {
        claude: plan('Codex lo hace.', [
          { key: 't1', title: 'Formulario de pago', description: 'Crea artifacts/pago.html con validación.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'la tarjeta se valida' }
        ])
      }
      workBehaviour = () => null
      const go = async (text: string) => {
        const from = calls.length
        const { runId } = await sendMessage({ projectId: pr.id, text, filePaths: [] })
        await waitFor(() => !!finished(runId), 20000, text)
        const task = store.snapshotProject(pr.id).tasks.find((t) => t.runId === runId)!
        const done = store.snapshotProject(pr.id).messages.filter((m) => m.runId === runId && m.work?.status === 'done').pop()
        return { runId, task, done: done?.text ?? '', seq: calls.slice(from).map((c) => `${c.mode}:${c.agentId}`), calls: calls.slice(from) }
      }
      const verdictsOf = (runId: string) => usageRuns().find((r) => r.runId === runId)!.calls.filter((c) => c.kind === 'verify').map((c) => c.verdict ?? '-')

      // 1. Responde sin veredicto: no se da por buena. Se le pide a OTRO verificador desde cero (insistir al mismo
      //    suele dar lo mismo); si tampoco da veredicto, queda sin verificar y ese no vuelve a verificar.
      verdicts = ['Lo revisé y parece que está bien.', 'Sí, está bien.']
      const a = await go('Haz el formulario de pago')
      assert.deepEqual(a.seq, ['plan:claude', 'work:codex', 'plan:claude', 'plan:gemini'])
      assert.ok(!a.calls[3].prompt.includes('## Tu respuesta anterior') && a.calls[3].prompt.includes('Formulario de pago'), 'el segundo revisa desde cero')
      assert.equal(a.task.status, 'done', 'la ejecución terminó: los archivos se quedan')
      assert.deepEqual([a.task.verification?.status, a.task.verification?.ok, a.task.verification?.by], ['unverified', false, 'gemini'])
      assert.ok(a.done.includes('⚠ Sin verificar') && !a.done.includes('cumple'), a.done)
      assert.deepEqual(verdictsOf(a.runId), ['-', 'unverified'])


      // 2. Sin veredicto y el otro verificador, «CUMPLE»: aprobada (Gemini tiene más revisiones con veredicto, sigue siendo fiable).
      verdicts = ['Todo correcto.', 'VEREDICTO: CUMPLE\nValida la tarjeta.']
      const b = await go('Haz el formulario de pago otra vez')
      assert.deepEqual(b.seq.slice(2), ['plan:claude', 'plan:gemini'])
      assert.deepEqual(b.task.verification?.status, 'passed')
      assert.ok(!b.done.includes('comprobó el resultado'), b.done)

      // 3. Dos correcciones y a la tercera revisión cumple: no hay relevo.
      verdicts = ['VEREDICTO: FALLOS\n- falta el CVV', 'VEREDICTO: FALLOS\n- el CVV acepta letras', 'VEREDICTO: CUMPLE\nok']
      const c = await go('Haz el formulario de pago con CVV')
      assert.deepEqual(c.seq, ['plan:claude', 'work:codex', 'plan:claude', 'work:codex', 'plan:claude', 'work:codex', 'plan:claude'])
      assert.deepEqual([c.task.verification?.status, c.task.verification?.fixes, c.task.verification?.relayedTo], ['passed', 2, undefined])
      assert.ok(!c.done.includes('comprobó el resultado') && verificationLine(c.task.verification!).includes('tras 2 correcciones: cumple'), c.done)
      assert.ok(!store.snapshotProject(pr.id).messages.some((m) => m.runId === c.runId && m.text.includes('(corrección 2 de 2)')), 'la revisión no sale en el chat')
      assert.ok(getTaskTrace(c.task.id).some((e) => JSON.stringify(e).includes('(corrección 2 de 2)')), 'la revisión queda en el registro de la tarea')

      // 4. Sigue fallando: un relevo a otro agente fuerte con las notas, y si tampoco pasa, «requiere intervención».
      verdicts = ['VEREDICTO: FALLOS\n- uno', 'VEREDICTO: FALLOS\n- dos', 'VEREDICTO: FALLOS\n- tres', 'VEREDICTO: FALLOS\n- cuatro: sigue sin validar']
      const d = await go('Haz el formulario de pago con todo')
      const works = d.calls.filter((x) => x.mode === 'work')
      assert.deepEqual(works.slice(0, 3).map((x) => x.agentId), ['codex', 'codex', 'codex'], 'el autor corrige dos veces')
      assert.equal(works.length, 4, 'un solo relevo y ninguna corrección más: el límite es por tarea')
      const relay = works[3]
      assert.ok(relay.agentId !== 'codex' && !relay.agentId.startsWith('qwen'), `relevo a otro agente fuerte: ${relay.agentId}`)
      assert.equal(relay.resume, undefined, 'otro CLI: no retoma la sesión del autor')
      assert.ok(relay.prompt.includes('- tres') && relay.prompt.includes('### Archivos que cambió Codex') && relay.prompt.includes('Hecho por codex'), 'el relevo recibe notas, cambios y lo que contó el autor')
      assert.equal(d.calls.filter(isVerifyCall).length, 4)
      assert.equal(d.task.status, 'done', 'los archivos se conservan')
      assert.deepEqual([d.task.verification?.status, d.task.verification?.fixes, d.task.verification?.needsAttention], ['failed', 2, true])
      assert.ok(d.task.verification?.relayedTo, 'se sabe que hubo relevo')
      assert.ok(d.done.includes('⚠ Requiere intervención') && d.done.includes('cuatro: sigue sin validar'), d.done)
      const item = listInbox().find((i) => i.taskId === d.task.id && i.kind === 'verify-failed')
      assert.ok(item && item.title.startsWith('Requiere intervención') && item.detail?.includes('cuatro'), 'queda en «Te necesita» con las notas')
      assert.deepEqual(verdictsOf(d.runId), ['fail', 'fail', 'fail', 'fail'])
      verdicts = []
    })

    await check('U3: las pruebas cuentan solo si se ejecutaron de verdad; si faltan, kywai las ejecuta antes de verificar', async () => {
      hermesOnline = false
      await refreshPresence()
      const tp = store.createProject('Con pruebas')
      writeFileSync(join(store.workRoot(tp.id), 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'vitest run' } }))
      planResponses = {
        claude: plan('Codex lo hace.', [
          { key: 't1', title: 'Validar el CVV', description: 'Crea artifacts/cvv.js y su prueba.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'npm test pasa' }
        ])
      }
      const hostRuns: string[] = []
      let hostResult: 'passed' | 'failed' | 'unavailable' = 'passed'
      __setProjectCheckRunnerForChecks(async (_dir, command) => {
        hostRuns.push(command)
        const status = hostResult
        return { status, command, ms: 5, output: status === 'failed' ? 'FAIL cvv.test.js > acepta letras' : 'ok', ...(status === 'unavailable' ? { reason: 'falta el programa o las dependencias para ejecutarlas' } : {}) }
      })
      // El agente edita y, según el caso, ejecuta «npm test» después (pasa) o no prueba nada.
      let agentTests: 'pass' | 'none' | 'pipe' = 'pass'
      workBehaviour = (o) =>
        o.mode === 'work'
          ? (async () => {
              const r = await defaultWork(o)
              o.onTrace?.({ type: 'tool', id: 'e1', tool: 'edit', title: 'Editando artifacts/cvv.js' })
              o.onTrace?.({ type: 'result', id: 'e1', ok: true })
              if (agentTests !== 'none') {
                const cmd = agentTests === 'pipe' ? 'npm test | tail -3' : 'npm test'
                o.onTrace?.({ type: 'tool', id: 'c1', tool: 'command', title: `Ejecutando: ${cmd}`, body: cmd })
                o.onTrace?.({ type: 'result', id: 'c1', ok: true, output: 'Tests 3 passed' })
              }
              return { ...r, text: `${r.text}. Las pruebas pasan.` }
            })()
          : null
      const go = async (text: string) => {
        const from = calls.length
        const { runId } = await sendMessage({ projectId: tp.id, text, filePaths: [] })
        await waitFor(() => !!finished(runId), 20000, text)
        const task = store.snapshotProject(tp.id).tasks.find((t) => t.runId === runId)!
        const done = store.snapshotProject(tp.id).messages.filter((m) => m.runId === runId && m.work?.status === 'done').pop()
        return { task, done: done?.text ?? '', verifies: calls.slice(from).filter(isVerifyCall) }
      }
      try {
        // 1. El agente pasó «npm test» después de su cambio: vale eso y kywai no lo repite.
        const a = await go('Valida el CVV')
        assert.deepEqual(hostRuns, [])
        assert.deepEqual(a.task.verification?.tests, { status: 'passed', by: 'agent', commands: ['npm test'] })
        assert.ok(a.verifies[0].prompt.includes('Codex ejecutó «npm test» después del último cambio y pasaron.'), 'el verificador sabe qué se probó')
        assert.ok(!a.done.includes('comprobó el resultado') && verificationLine(a.task.verification!).includes('cumple; las pruebas pasan (npm test)'), a.done)

        // 2. Con «| tail» el resultado queda escondido: no cuenta. kywai ejecuta las pruebas, fallan, y la tarea vuelve
        //    con la salida sin gastar una revisión; en la corrección el agente las pasa y entonces se revisa.
        agentTests = 'pipe'
        hostResult = 'failed'
        const fixWork = workBehaviour
        let round = 0
        workBehaviour = (o) => {
          if (o.mode === 'work' && round++ === 1) agentTests = 'pass'
          return fixWork(o)
        }
        const b = await go('Valida el CVV sin letras')
        assert.deepEqual(hostRuns, ['npm test'], 'solo la primera revisión necesitó ejecutarlas')
        assert.equal(b.verifies.length, 1, 'con las pruebas en rojo no se llama al verificador')
        assert.ok(b.verifies[0].prompt.includes('Codex ejecutó «npm test» después del último cambio y pasaron.'))
        const fix = calls.filter((c) => c.mode === 'work' && c.prompt.includes('FAIL cvv.test.js'))
        assert.equal(fix.length, 1, 'la corrección lleva la salida de las pruebas')
        assert.deepEqual([b.task.verification?.status, b.task.verification?.tests?.status, b.task.verification?.tests?.by], ['passed', 'passed', 'agent'])

        // 3. No prueba nada y las pruebas no se pueden ejecutar: «cumple, sin pruebas ejecutadas», nunca «pasan».
        workBehaviour = fixWork
        agentTests = 'none'
        hostResult = 'unavailable'
        hostRuns.length = 0
        const c = await go('Valida el CVV otra vez')
        assert.deepEqual(hostRuns, ['npm test'])
        assert.equal(c.task.verification?.tests?.status, 'none')
        assert.ok(c.verifies[0].prompt.includes('No se ejecutó ninguna prueba') && c.verifies[0].prompt.includes('no digas que las pruebas pasan'))
        assert.ok(verificationLine(c.task.verification!).includes('cumple, sin pruebas ejecutadas (no se pudieron ejecutar «npm test»'), c.done)
      } finally {
        __setProjectCheckRunnerForChecks(null)
        workBehaviour = () => null
        verdicts = []
      }
    })

    await check('U4: un agente libre empieza su siguiente tarea mientras se verifica la anterior', async () => {
      hermesOnline = false
      await refreshPresence()
      const up = store.createProject('Cola sin esperas')
      planResponses = {
        claude: plan('Codex hace las dos.', [
          { key: 't1', title: 'Página de alta', description: 'Crea artifacts/alta.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'existe' },
          { key: 't2', title: 'Página de baja', description: 'Crea artifacts/baja.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'existe' }
        ])
      }
      verdicts = []
      verifyDelay = 400
      // Con una tarea a la vez (Ajustes): sin copias, Codex hace las dos una tras otra.
      const codexCfg = getConfig().agents.find((a) => a.id === 'codex')!
      codexCfg.maxInstances = 1
      const seenVerifying: number[] = []
      // Mientras Codex hace la segunda, la primera termina su revisión: Codex debe seguir «trabajando», no «disponible».
      let busyAfterFirst: string | undefined
      workBehaviour = (o) => {
        if (o.agent.id !== 'codex') return null
        seenVerifying.push(verifying)
        if (seenVerifying.length !== 2) return null
        return (async () => {
          o.onActivity?.('Creando baja.html', 'tool')
          await waitFor(() => [...lastTasks(0).values()].some((x) => x.title === 'Página de alta' && x.status === 'done'), 5000, 'alta revisada')
          await sleep(30)
          const rt = runtimeSnapshot().find((r) => r.agentId === 'codex')!
          busyAfterFirst = `${rt.activity}:${rt.lastActivity}`
          return defaultWork(o)
        })()
      }
      try {
        const { runId } = await sendMessage({ projectId: up.id, text: 'Haz las páginas de alta y baja', filePaths: [] })
        await waitFor(() => !!finished(runId), 15000, 'run U4')
        assert.equal(seenVerifying.length, 2, 'Codex hace las dos tareas')
        // El coordinador sabe que lo que no se necesita entre sí va sin dependencias y, si puede, a agentes distintos.
        const planPrompt = calls.find((c) => isPlanCall(c) && c.prompt.includes('Haz las páginas de alta y baja'))!.prompt
        assert.ok(planPrompt.includes('así empiezan a la vez') && planPrompt.includes('no encadenes tareas solo «por orden»'))
        assert.equal(seenVerifying[1], 1, 'la segunda empieza mientras Claude verifica la primera')
        assert.equal(busyAfterFirst, 'working:Creando baja.html', 'al cerrar la primera no se pisa el estado de la segunda')
        const ts = store.snapshotProject(up.id).tasks.filter((t) => t.runId === runId)
        assert.deepEqual(ts.map((t) => [t.status, t.verification?.ok]), [['done', true], ['done', true]])
      } finally {
        verifyDelay = 0
        workBehaviour = () => null
        delete codexCfg.maxInstances
      }
    })

    await check('Q: consulta rápida → becario con modelo rápido y encargo corto, sin cola, sin visto bueno y sin tocar archivos', async () => {
      hermesOnline = false
      await refreshPresence()
      __clearBlocksForChecks()
      // Otra comprobación pudo dejar marcado como roto el modelo rápido de Codex.
      await resetAgent('codex')
      const up = store.createProject('Consulta rápida')
      const cfg = getConfig()
      const prevParallel = cfg.maxParallel
      cfg.maxParallel = 1
      cfg.planApproval = true
      let release = (): void => {}
      const gate = new Promise<void>((r) => (release = r))
      let quickDoneWhileBusy = false
      workBehaviour = (o) =>
        o.mode !== 'work'
          ? null
          : o.prompt.includes('consulta rápida')
            ? (async () => {
                await sleep(20)
                return { ok: true, text: 'Usa Vite 5 (package.json).', usage: { input: 10, output: 5 } }
              })()
            : (async () => {
                await gate
                return defaultWork(o)
              })()
      try {
        // Una tarea larga de Codex ocupa el único hueco (maxParallel 1).
        planResponses = {
          claude: plan('Codex la hace.', [{ key: 't1', title: 'Página larga', description: 'Crea artifacts/larga.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'existe' }])
        }
        const long = await sendMessage({ projectId: up.id, text: 'Haz la página larga', filePaths: [] })
        const proposal = (): string | undefined => store.snapshotProject(up.id).messages.find((m) => m.runId === long.runId && m.proposal)?.id
        await waitFor(() => !!proposal(), 5000, 'plan propuesto')
        await approvePlan(up.id, proposal()!)
        await waitFor(() => runtimeSnapshot().some((r) => r.agentId === 'codex' && r.taskId), 5000, 'Codex trabajando')
        // La consulta: mismo agente ocupado, tope de tareas lleno y visto bueno encendido. Aun así sale ya.
        planResponses = {
          claude: plan('Lo miro.', [
            { key: 'q', title: 'Versión de Vite', description: 'Mira package.json.', agent: 'codex', difficulty: 'hard', deliverable: 'text', quick: true, acceptance: 'x', files: ['src/'] }
          ])
        }
        const from = calls.length
        const { runId } = await sendMessage({ projectId: up.id, text: '¿Qué versión de Vite usa?', filePaths: [] })
        await waitFor(() => !!finished(runId), 8000, 'consulta terminada')
        quickDoneWhileBusy = runtimeSnapshot().some((r) => r.agentId === 'codex' && r.taskId)
        assert.ok(quickDoneWhileBusy, 'la consulta acaba mientras Codex sigue con la tarea larga')
        const st = store.snapshotProject(up.id)
        assert.ok(!st.messages.some((m) => m.runId === runId && m.proposal), 'un plan de solo consultas no pide visto bueno')
        const t = st.tasks.find((x) => x.runId === runId)!
        assert.equal(t.quick, true)
        assert.equal(t.difficulty, 'easy', 'va como fácil aunque el plan dijera difícil')
        assert.equal(t.status, 'done')
        assert.equal(t.result, 'Usa Vite 5 (package.json).')
        assert.ok(!t.verification, 'sin verificador')
        assert.ok(!t.files && !t.acceptance, 'sin archivos ni criterio de aceptación')
        const c = calls.slice(from).find((x) => x.mode === 'work' && x.prompt.includes('consulta rápida'))!
        assert.ok(c.agentId.startsWith('codex-becario-'), `la hace un becario: ${c.agentId}`)
        assert.equal(c.model, getConfig().agents.find((a) => a.id === 'codex')!.lightModel, 'con el modelo rápido')
        assert.match(c.prompt, /consulta rápida[\s\S]*## Pregunta del usuario\n¿Qué versión de Vite usa\?[\s\S]*## Qué mirar[\s\S]*Mira package\.json\.[\s\S]*solo lee/)
        assert.ok(!c.prompt.includes('lista de 3 a 6 pasos') && !c.prompt.includes('## Para la memoria') && !c.prompt.includes('## Tu tarea'), 'encargo corto')
        assert.ok(c.prompt.length < 4000, `encargo corto: ${c.prompt.length}`)
      } finally {
        release()
        await waitFor(() => !runtimeSnapshot().some((r) => r.agentId === 'codex' && r.taskId), 10000, 'Codex libre')
        await waitFor(() => !runtimeSnapshot().some((r) => r.agentId.startsWith('codex-becario-')), 10000, 'el becario se va')
        workBehaviour = () => null
        cfg.maxParallel = prevParallel
        cfg.planApproval = false
      }
    })

    await check('W: dos becarios a la vez → el segundo en un puesto temporal que se va con él', async () => {
      hermesOnline = false
      await refreshPresence()
      __clearBlocksForChecks()
      const up = store.createProject('Dos becarios')
      planResponses = {
        claude: plan('Dos cosas fáciles.', [
          { key: 't1', title: 'Resumen corto A', description: 'Resume A.', agent: 'codex', difficulty: 'easy', deliverable: 'text' },
          { key: 't2', title: 'Resumen corto B', description: 'Resume B.', agent: 'codex', difficulty: 'easy', deliverable: 'text' }
        ])
      }
      const fromEv = events.length
      const spawnedNow = (): string[] => events.slice(fromEv).flatMap((e) => (e.kind === 'agent.spawned' ? [e.agent.stationId] : []))
      // Cada becario espera a que esté el otro: así trabajan a la vez.
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id.startsWith('codex-becario-')
          ? (async () => {
              await waitFor(() => spawnedNow().length >= 2, 5000, 'los dos becarios')
              return defaultWork(o)
            })()
          : null
      try {
        const { runId } = await sendMessage({ projectId: up.id, text: 'Resume A y B', filePaths: [] })
        await waitFor(() => !!finished(runId), 15000, 'run W')
        assert.deepEqual(spawnedNow().sort(), ['st-sub-1', 'st-sub-tmp-1'], 'el fijo y uno temporal')
        await waitFor(() => events.slice(fromEv).filter((e) => e.kind === 'agent.removed').length >= 2, 8000, 'se van los dos')
        assert.ok(!runtimeSnapshot().some((r) => r.agentId.startsWith('codex-becario-')), 'no queda ningún becario')
      } finally {
        workBehaviour = () => null
      }
    })

    await check('U5: mientras otro revisa su tarea, el autor libre sale «esperando la revisión»', async () => {
      hermesOnline = false
      await refreshPresence()
      const up = store.createProject('Esperando revisión')
      planResponses = {
        claude: plan('Codex la hace.', [
          { key: 't1', title: 'Página de contacto', description: 'Crea artifacts/contacto.html.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'existe' }
        ])
      }
      verdicts = []
      verifyDelay = 300
      try {
        const { runId } = await sendMessage({ projectId: up.id, text: 'Haz la página de contacto', filePaths: [] })
        await waitFor(() => verifying > 0, 10000, 'revisión en marcha')
        const rt = runtimeSnapshot().find((r) => r.agentId === 'codex')!
        assert.equal(rt.activity, 'waiting')
        assert.ok(rt.waitingFor && rt.waitingFor !== 'codex', 'espera a quien revisa')
        assert.ok(rt.lastActivity?.startsWith('Esperando la revisión de '), String(rt.lastActivity))
        await waitFor(() => !!finished(runId), 15000, 'run U5')
        const after = runtimeSnapshot().find((r) => r.agentId === 'codex')!
        assert.equal(after.activity, 'idle', 'al acabar la revisión vuelve a estar libre')
      } finally {
        verifyDelay = 0
      }
    })

    await check('V: «a dos manos» — otra familia hace la misma tarea en su carpeta y una tercera elige', async () => {
      hermesOnline = false
      await refreshPresence()
      const vp = store.createProject('Dos manos')
      planResponses = {
        claude: plan('Codex hace la landing.', [
          { key: 't1', title: 'Landing de la panadería', description: 'Crea una landing en artifacts/landing/.', agent: 'codex', difficulty: 'medium', deliverable: 'file', acceptance: 'carga sin errores' }
        ])
      }
      verdicts = []
      workBehaviour = (o) =>
        o.prompt.includes('## Tu tarea: Elegir la mejor opción')
          ? Promise.resolve({ ok: true, text: 'GANA: B\n\nLa B respeta mejor la petición.', usage: { input: 10, output: 5 } })
          : null
      const from = calls.length
      const { runId } = await sendMessage({ projectId: vp.id, text: 'Hazme la landing de la panadería a dos manos, sin revisión', filePaths: [] })
      await waitFor(() => !!finished(runId), 15000, 'run V')
      const ts = store.snapshotProject(vp.id).tasks.filter((t) => t.runId === runId)
      assert.deepEqual(
        ts.map((t) => [t.agentId, t.title, t.files ?? [], t.deliverable, t.status]),
        [
          ['codex', 'Landing de la panadería (opción A)', ['artifacts/opcion-a/'], 'file', 'done'],
          ['claude', 'Landing de la panadería (opción B)', ['artifacts/opcion-b/'], 'file', 'done'],
          ['gemini', 'Elegir la mejor opción de «Landing de la panadería»', [], 'text', 'done']
        ]
      )
      const work = calls.slice(from).filter((c) => c.mode === 'work')
      assert.deepEqual(work.map((c) => c.agentId).sort(), ['claude', 'codex', 'gemini'])
      assert.equal(work[2].agentId, 'gemini', 'el juez va el último, cuando las dos opciones están')
      assert.ok(work[2].prompt.includes('opción A en artifacts/opcion-a/ (de Codex)') && work[2].prompt.includes('GANA: A'), 'el juez sabe qué comparar')
      assert.ok(work[0].prompt.includes('Crea TODO dentro de artifacts/opcion-') && work[1].prompt.includes('Crea TODO dentro de artifacts/opcion-'))
      assert.match(ts[2].result ?? '', /^GANA: B/)
    })

    await check('T: «Reiniciar agente» tras un fallo — olvida el bloqueo, vuelve a estar disponible y recibe tareas', async () => {
      const tp = store.createProject('Reiniciar')
      __clearBlocksForChecks()
      const p = plan('Ok', [{ key: 'g', title: 'Resumir', description: 'resume el documento', agent: 'gemini', difficulty: 'medium', dependsOn: [], deliverable: 'text' }])
      planResponses = { claude: p, gemini: p }
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'gemini'
          ? Promise.resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'quota', errorMessage: '[API Error: An unknown error occurred.]' })
          : null
      const r1 = await sendMessage({ projectId: tp.id, text: 'Resume', filePaths: [] })
      await waitFor(() => !!finished(r1.runId), 10000, 'run T1')
      const gemini = (): ReturnType<typeof runtimeSnapshot>[number] => runtimeSnapshot().find((r) => r.agentId === 'gemini')!
      assert.equal(gemini().activity, 'error')
      workBehaviour = () => null
      const after = await resetAgent('gemini')
      assert.deepEqual([after.activity, after.reason, after.lastActivity], ['idle', undefined, 'Reiniciado'])
      // Ya no está bloqueado: lo siguiente que es suyo lo hace él.
      const from = calls.length
      const r2 = await sendMessage({ projectId: tp.id, text: 'Resume otra vez', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 10000, 'run T2')
      assert.deepEqual(calls.slice(from).filter((c) => c.mode === 'work').map((c) => c.agentId), ['gemini'])
      await assert.rejects(resetAgent('nadie'), /No existe ese agente/)
    })

    await check('P: eliminar un proyecto — se va lo suyo (y su .ai-cowork), nunca la carpeta del usuario ni otros proyectos', async () => {
      const userDir = join(root, 'carpeta-del-usuario')
      mkdirSync(join(userDir, '.ai-cowork', 'entregables'), { recursive: true })
      writeFileSync(join(userDir, 'codigo.js'), 'mío')
      const p = store.createProject('Para borrar')
      store.setWorkDir(p.id, userDir)
      const st = store.getProject(p.id)
      writeFileSync(join(st.project.dir, 'artifacts', 'resultado.md'), '# r')
      store.upsertTask({ id: 'tarea-de-p', projectId: p.id, runId: 'r', title: 't', description: '', agentId: 'codex', dependsOn: [], status: 'done', difficulty: 'easy', createdAt: 1, artifactIds: [] })
      store.scheduleSave(p.id) // guardado pendiente: no debe volver a crear la carpeta después de borrarla
      const { dirs, taskIds } = store.forgetProject(p.id)
      assert.deepEqual(dirs, [st.project.dir, join(userDir, '.ai-cowork')])
      assert.deepEqual(taskIds, ['tarea-de-p'])
      for (const d of dirs) rmSync(d, { recursive: true, force: true })
      await sleep(600)
      assert.equal(store.listProjects().some((x) => x.id === p.id), false)
      assert.equal(existsSync(st.project.dir), false, 'el guardado pendiente no la recrea')
      assert.equal(readFileSync(join(userDir, 'codigo.js'), 'utf8'), 'mío')
      assert.ok(store.listProjects().some((x) => x.id === project.id), 'los demás proyectos siguen')
      assert.throws(() => store.getProject(p.id), /no encontrado/)
    })

    await check('X: conversaciones en paralelo — cambias de chat mientras trabaja, lanzas otra y cada una recibe lo suyo', async () => {
      const xp = store.createProject('Paralelo')
      const st = store.getProject(xp.id)
      __clearBlocksForChecks()
      let release: () => void = () => undefined
      const gate = new Promise<void>((r) => (release = r))
      let started = false
      workBehaviour = (o) =>
        o.mode === 'work' && o.prompt.includes('Escribe el guion largo')
          ? (async () => {
              started = true
              await gate
              return defaultWork(o)
            })()
          : null
      const pa = plan('Vale, empiezo', [{ key: 'a', title: 'Guion largo', description: 'Escribe el guion largo', agent: 'gemini', difficulty: 'medium', dependsOn: [], deliverable: 'file' }])
      planResponses = { claude: pa, gemini: pa }
      const r1 = await sendMessage({ projectId: xp.id, text: 'Haz el guion largo', filePaths: [] })
      await waitFor(() => started, 10000, 'tarea A trabajando')
      const idA = conversationOfRun(xp.id, r1.runId)
      // Antes esto fallaba con «El equipo está trabajando en este proyecto…».
      const idB = newConversation(xp.id)
      assert.notEqual(idB, idA)
      assert.equal(st.messages.length, 0)
      const pb = plan('Hecho enseguida', [{ key: 'b', title: 'Nota corta', description: 'Escribe una nota corta', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'file' }])
      planResponses = { claude: pb, gemini: pb }
      const r2 = await sendMessage({ projectId: xp.id, text: 'Y una nota corta', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 10000, 'petición B')
      assert.equal(conversationOfRun(xp.id, r2.runId), idB)
      assert.ok(st.messages.length > 1)
      assert.ok(st.messages.every((m) => m.runId === r2.runId), 'en B solo hay mensajes de B')
      const shownBefore = events.length
      release()
      await waitFor(() => !!finished(r1.runId), 10000, 'petición A')
      assert.ok(st.messages.every((m) => m.runId === r2.runId), 'lo de A no entra en B')
      assert.equal(events.slice(shownBefore).filter((e) => e.kind === 'message.upsert' && e.message.runId === r1.runId).length, 0, 'el chat abierto no enseña lo de A')
      const startedA = events.find((e) => e.kind === 'run.started' && e.runId === r1.runId)
      assert.equal(startedA?.kind === 'run.started' ? startedA.conversationId : undefined, idA)
      // Al volver a A está todo lo que hizo mientras tanto, con su tarea terminada.
      openConversation(xp.id, idA)
      assert.ok(st.messages.length > 2)
      assert.ok(st.messages.every((m) => !m.runId || m.runId === r1.runId))
      assert.ok(st.messages.some((m) => m.author.type === 'user' && m.text === 'Haz el guion largo'))
      const ta = st.tasks.find((t) => t.runId === r1.runId)
      assert.equal(ta?.status, 'done')
      assert.ok(st.messages.some((m) => m.work && m.text.includes('Hecho por gemini')), 'el resultado de la tarea llegó a A')
      openConversation(xp.id, idB)
      assert.ok(st.messages.every((m) => m.runId === r2.runId))
      assert.equal(st.tasks.some((t) => t.runId === r1.runId), false, 'la tarea de A no se guarda con B')
      workBehaviour = () => null
    })

    await check('X2: tras reiniciar, Quitar y Reanudar de «Te necesita» encuentran la petición en pausa de otra conversación', async () => {
      const xp = store.createProject('Pausa en otra')
      const st = store.getProject(xp.id)
      __clearBlocksForChecks()
      let started = false
      workBehaviour = (o) =>
        o.mode === 'work' && o.prompt.includes('Haz el vídeo largo')
          ? (async () => {
              started = true
              await new Promise((r) => o.signal.addEventListener('abort', r))
              return { ok: false, text: '', usage: { input: 5, output: 1 }, errorKind: 'cancelled', errorMessage: 'Cancelada' }
            })()
          : null
      const pv = plan('Empiezo', [
        { key: 'a', title: 'Vídeo 1 de 2', description: 'Haz el vídeo largo', agent: 'gemini', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
        { key: 'b', title: 'Vídeo 2 de 2', description: 'Haz el vídeo largo también', agent: 'gemini', difficulty: 'medium', dependsOn: ['a'], deliverable: 'file' }
      ])
      planResponses = { claude: pv, gemini: pv }
      const ra = await sendMessage({ projectId: xp.id, text: 'Dos vídeos', filePaths: [] })
      await waitFor(() => started, 10000, 'vídeo en marcha')
      cancelRun(ra.runId, 'pause')
      await waitFor(() => !!finished(ra.runId), 5000, 'detenida')
      const pausedFor = (runId: string): ReturnType<typeof listInbox>[number] | undefined => listInbox().find((i) => i.kind === 'paused' && i.runId === runId && !i.resolvedAt)
      assert.ok(pausedFor(ra.runId), 'sale en «Te necesita»')
      // Abres otra conversación y kywai se reinicia: ya no recuerda dónde empezó la petición.
      newConversation(xp.id)
      __forgetRunConversationsForChecks()
      assert.equal(st.tasks.some((t) => t.runId === ra.runId), false)
      const res = await actInbox(pausedFor(ra.runId)!.id, 'discard')
      assert.equal(res.message, 'Quitado: no se reanudará')
      assert.equal(pausedFor(ra.runId), undefined, 'la tarjeta se cierra')
      // Las tareas que quedaban en su conversación ya no se ofrecen para reanudar.
      __forgetRunConversationsForChecks()
      await assert.rejects(resumeRun(xp.id, ra.runId), /No hay tareas interrumpidas/)

      // Otra petición en pausa en una conversación que luego no queda: Quitar cierra la tarjeta sin error.
      started = false
      const rb = await sendMessage({ projectId: xp.id, text: 'Otros dos vídeos', filePaths: [] })
      await waitFor(() => started, 10000, 'vídeo B en marcha')
      cancelRun(rb.runId, 'pause')
      await waitFor(() => !!finished(rb.runId), 5000, 'B detenida')
      for (const t of st.tasks.filter((x) => x.runId === rb.runId)) store.upsertTask({ ...t, error: 'Cancelada por el usuario' })
      __forgetRunConversationsForChecks()
      const res2 = await actInbox(pausedFor(rb.runId)!.id, 'discard')
      assert.equal(res2.message, 'Ya no quedaba nada en pausa')
      assert.equal(pausedFor(rb.runId), undefined)
      workBehaviour = () => null
    })

    await check('project.json persisted (debounced) with messages/tasks/artifacts/attachments', async () => {
      await sleep(600)
      store.flushAll()
      const saved = JSON.parse(readFileSync(join(project.dir, 'project.json'), 'utf8')) as ProjectState
      assert.equal(saved.project.id, project.id)
      assert.ok(saved.messages.length >= 10)
      assert.ok(saved.tasks.length >= 8)
      assert.ok(saved.artifacts.length >= 3)
      assert.deepEqual(saved.attachments.map((a) => a.relPath), ['attachments/Mi-foto.png'])
      assert.equal((saved.project as { dir?: string }).dir, undefined)
      // La memoria y las instrucciones van con el proyecto (y «Limpiar el chat» no las toca).
      // (las de después de la prueba L son los resúmenes «Hecho en …» de las tareas siguientes)
      assert.deepEqual(saved.memory?.slice(0, 3).map((e) => e.id), ['m1', 'm2', 'm3'])
      assert.ok(saved.memory!.slice(3).every((e) => e.text.startsWith('Hecho en «')))
      assert.equal(saved.instructions, 'Antes de terminar, ejecuta npm test.')
      const usage = JSON.parse(readFileSync(join(root, 'workspace', 'usage.json'), 'utf8')) as { records: { g: string }[] }
      assert.ok(usage.records.some((r) => r.g === 'openai'))
    })

    await check('Z: dos tareas a la vez → la segunda en una copia aparte, se integran las dos y una se deshace', async () => {
      __clearBlocksForChecks()
      const dir = store.workRoot(project.id)
      writeFileSync(join(dir, 'comun.txt'), 'a\nb\nc\nd\ne\nf\n')
      let arribaStarted: () => void = () => undefined
      const arribaGo = new Promise<void>((r) => (arribaStarted = r))
      let release: () => void = () => undefined
      const hold = new Promise<void>((r) => (release = r))
      const edit = (cwd: string, from: string, to: string): string => {
        const f = join(cwd, 'comun.txt')
        writeFileSync(f, readFileSync(f, 'utf8').replace(from, to))
        return f
      }
      workBehaviour = (o) => {
        if (o.mode !== 'work') return null
        if (o.prompt.includes('## Tu tarea: Arriba'))
          return (async () => {
            o.onFile?.(edit(o.cwd, 'a\n', 'A\n'))
            arribaStarted()
            await hold
            return { ok: true, text: 'Arriba hecho', usage: { input: 10, output: 5 } }
          })()
        if (o.prompt.includes('## Tu tarea: Abajo'))
          return (async () => {
            await arribaGo
            o.onFile?.(edit(o.cwd, 'f\n', 'F\n'))
            writeFileSync(join(o.cwd, 'abajo.txt'), 'nuevo\n')
            o.onFile?.(join(o.cwd, 'abajo.txt'))
            release()
            return { ok: true, text: 'Abajo hecho', usage: { input: 10, output: 5 } }
          })()
        return null
      }
      const p = plan('Ok', [
        { key: 'u', title: 'Arriba', description: 'primera línea', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['comun.txt'] },
        { key: 'd', title: 'Abajo', description: 'última línea', agent: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['comun.txt', 'abajo.txt'] }
      ], 'Arriba toca la primera línea de comun.txt; Abajo la última y crea abajo.txt')
      planResponses = { hermes: p, claude: p }
      const fromEv = events.length
      const r = await sendMessage({ projectId: project.id, text: 'Cambia las dos puntas de comun.txt en equipo', filePaths: [] })
      await waitFor(() => events.slice(fromEv).some((e) => e.kind === 'run.finished' && e.runId === r.runId), 15000, 'las dos terminan')
      assert.equal(readFileSync(join(dir, 'comun.txt'), 'utf8'), 'A\nb\nc\nd\ne\nF\n')
      assert.equal(readFileSync(join(dir, 'abajo.txt'), 'utf8'), 'nuevo\n')
      const ts = [...lastTasks(fromEv).values()]
      const arriba = ts.find((t) => t.title === 'Arriba')!
      const abajo = ts.find((t) => t.title === 'Abajo')!
      assert.equal([arriba, abajo].filter((t) => t.changes?.isolated).length, 1, 'una trabajó en una copia aparte')
      assert.ok(arriba.changes && abajo.changes)
      assert.equal(arriba.changes!.files, 1, 'lo integrado de la otra no cuenta como suyo')
      assert.ok(!existsSync(join(root, 'workspace', 'aislado', abajo.id)) && !existsSync(join(root, 'workspace', 'aislado', arriba.id)), 'las copias se borran')
      const diff = await getTaskChanges(project.id, abajo.id)
      assert.deepEqual(diff.files.map((f) => `${f.status} ${f.path}`).sort(), ['A abajo.txt', 'M comun.txt'])
      assert.match(diff.patch, /\+F/)
      // Deshacer la de arriba no toca lo que hizo la de abajo.
      const msg = await undoTask(project.id, arriba.id)
      assert.match(msg, /^Deshecha «Arriba»/)
      assert.equal(readFileSync(join(dir, 'comun.txt'), 'utf8'), 'a\nb\nc\nd\ne\nF\n')
      assert.ok(existsSync(join(dir, 'abajo.txt')))
      assert.match(await undoTask(project.id, arriba.id), /ya se deshizo/)
      workBehaviour = () => null
    })

    await check('Y: Claude ocupado → otra tarea suya la hace a la vez «Claude 2», con su mismo modelo y en una copia aparte', async () => {
      __clearBlocksForChecks()
      const dir = store.workRoot(project.id)
      const claude = getConfig().agents.find((a) => a.id === 'claude')!
      const seen: { title: string; id: string; name: string; model: string; cwd: string; prompt: string }[] = []
      let release: () => void = () => undefined
      const hold = new Promise<void>((r) => (release = r))
      workBehaviour = (o) => {
        if (o.mode !== 'work') return null
        const m = /## Tu tarea: (Cara [AB])/.exec(o.prompt)
        if (!m) return null
        seen.push({ title: m[1], id: o.agent.id, name: o.agent.name, model: o.model, cwd: o.cwd, prompt: o.prompt })
        if (seen.length === 2) release()
        return (async () => {
          // Las dos esperan a que la otra haya empezado: solo terminan si de verdad van a la vez.
          await Promise.race([hold, sleep(4000)])
          const f = join(o.cwd, m[1] === 'Cara A' ? 'cara-a.txt' : 'cara-b.txt')
          writeFileSync(f, `${m[1]}\n`)
          o.onFile?.(f)
          return { ok: true, text: `${m[1]} hecha`, usage: { input: 10, output: 5 } }
        })()
      }
      const p = plan('Ok', [
        { key: 'a', title: 'Cara A', description: 'crea cara-a.txt', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['cara-a.txt'] },
        { key: 'b', title: 'Cara B', description: 'crea cara-b.txt', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'file', files: ['cara-b.txt'] }
      ])
      planResponses = { hermes: p, claude: p }
      const fromEv = events.length
      try {
        const r = await sendMessage({ projectId: project.id, text: 'Haz las dos caras', filePaths: [] })
        await waitFor(() => events.slice(fromEv).some((e) => e.kind === 'run.finished' && e.runId === r.runId), 15000, 'las dos caras terminan')
        assert.equal(seen.length, 2, 'las dos tareas se lanzan')
        const main = seen.find((x) => x.id === 'claude')
        const twin = seen.find((x) => x.id !== 'claude')
        assert.ok(main && twin, 'una la hace Claude y la otra una copia suya')
        assert.match(twin.id, /^claude-becario-\d+$/)
        assert.equal(twin.name, 'Claude 2')
        assert.equal(twin.model, main.model, 'la copia usa el mismo modelo que Claude (no el ligero)')
        assert.equal(twin.model, claude.model)
        assert.notEqual(twin.cwd, main.cwd, 'la copia trabaja en una copia aparte de la carpeta')
        assert.match(twin.prompt, /Eres Claude 2 \(otra instancia de Claude: Claude lleva otra tarea a la vez\)/)
        // Las dos se integran en la carpeta del proyecto.
        assert.equal(readFileSync(join(dir, 'cara-a.txt'), 'utf8'), 'Cara A\n')
        assert.equal(readFileSync(join(dir, 'cara-b.txt'), 'utf8'), 'Cara B\n')
        // La copia aparece en el espacio con el color de Claude y se va al terminar.
        const spawned = events.slice(fromEv).find((e) => e.kind === 'agent.spawned' && e.agent.id === twin.id)
        assert.ok(spawned && spawned.kind === 'agent.spawned' && spawned.agent.twin === true && spawned.agent.color === claude.color && spawned.agent.color !== SUBAGENT_COLOR)
        await waitFor(() => events.slice(fromEv).some((e) => e.kind === 'agent.removed' && e.agentId === twin.id), 8000, 'la copia se va')
        // En el chat, el bloque de la tarea es de Claude y dice que la hizo «Claude 2».
        const msgs = store.snapshotProject(project.id).messages
        const work = msgs.find((m) => m.work?.title === twin.title)
        assert.equal(work?.author.type === 'agent' && work.author.agentId, 'claude')
        assert.equal(work?.work?.by, 'Claude 2')
      } finally {
        workBehaviour = () => null
      }
    })

    await check('mensaje directo: «@Codex …» llega tal cual, sin Hermes, sin verificador y sin relevo', async () => {
      __clearBlocksForChecks()
      // Respuesta que en una tarea normal contaría como fallo y pasaría a otro agente.
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex' ? Promise.resolve({ ok: true, text: 'BLOQUEADA: respuesta tal cual', usage: { input: 5, output: 5 } }) : null
      planResponses = {}
      const fromCalls = calls.length
      const fromEv = events.length
      const r = await sendMessage({ projectId: project.id, text: '  @codex: hola, ¿qué tal?  ', filePaths: [] })
      await waitFor(() => !!finished(r.runId), 10000, 'directo a Codex')
      const mine = calls.slice(fromCalls)
      assert.deepEqual(mine.map((c) => `${c.agentId}:${c.mode}`), ['codex:work'], 'solo trabaja Codex: ni plan ni verificación')
      assert.ok(mine[0].prompt.startsWith('hola, ¿qué tal?\n\n(Nota de kywai'), 'el texto llega sin la mención; solo con la nota de cómo preguntar')
      assert.ok(mine[0].prompt.includes('```preguntas'), 'sabe dejar sus dudas como tarjeta')
      const t = [...lastTasks(fromEv).values()].find((x) => x.runId === r.runId)!
      assert.ok(t.direct && t.status === 'done' && t.agentId === 'codex')
      assert.equal(t.result, 'BLOQUEADA: respuesta tal cual')
      const msgs = store.getProject(project.id).messages.filter((m) => m.runId === r.runId)
      assert.deepEqual(msgs.find((m) => m.author.type === 'user')?.direct, { agentId: 'codex', name: 'Codex' })
      assert.ok(msgs.some((m) => m.author.type === 'agent' && m.text.includes('BLOQUEADA: respuesta tal cual')), 'la respuesta sale sin retocar')

      // Si falla, no se le pasa a otro agente.
      workBehaviour = (o) =>
        o.mode === 'work' ? Promise.resolve({ ok: false, text: '', usage: { input: 0, output: 0 }, errorKind: 'failed', errorMessage: 'se cayó' }) : null
      const fromCalls2 = calls.length
      const fromEv2 = events.length
      const r2 = await sendMessage({ projectId: project.id, text: '/directo Gemini cuéntame algo', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 10000, 'directo a Gemini')
      assert.deepEqual(calls.slice(fromCalls2).map((c) => c.agentId), ['gemini'], 'nadie más lo intenta')
      assert.equal([...lastTasks(fromEv2).values()].find((x) => x.runId === r2.runId)!.status, 'failed')

      // Un agente apagado no recibe nada y tampoco se reparte a otro.
      const fromCalls3 = calls.length
      const fromEv3 = events.length
      const r3 = await sendMessage({ projectId: project.id, text: '@Qwen hola', filePaths: [] })
      await waitFor(() => !!finished(r3.runId), 10000, 'directo a Qwen apagado')
      assert.equal(calls.length, fromCalls3, 'no se llama a ningún agente')
      const t3 = [...lastTasks(fromEv3).values()].find((x) => x.runId === r3.runId)!
      assert.equal(t3.status, 'failed')
      assert.match(t3.error ?? '', /Qwen no está disponible/)

      // «/directo» con un agente que no existe es un error; «@algo» que no es un agente va al equipo como siempre.
      await assert.rejects(sendMessage({ projectId: project.id, text: '/directo Nadie hola', filePaths: [] }), /No hay ningún agente «Nadie»/)
      await assert.rejects(sendMessage({ projectId: project.id, text: '@Codex', filePaths: [] }), /Escribe el mensaje para Codex/)
      workBehaviour = () => null
    })

    await check('«Te necesita» solo para lo importante: una pregunta suelta al final del texto no avisa', async () => {
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex'
          ? Promise.resolve({ ok: true, text: 'Listo, el servidor ya está arriba.\n\n¿Quieres que te deje preparado un mensaje para avisar a Olber?', usage: { input: 5, output: 5 } })
          : null
      planResponses = {}
      const r = await sendMessage({ projectId: project.id, text: '@Codex levanta el servidor', filePaths: [] })
      await waitFor(() => !!finished(r.runId), 10000, 'Codex termina con un ofrecimiento')
      const mine = listInbox().filter((i) => i.runId === r.runId && !i.resolvedAt)
      assert.ok(!mine.some((i) => i.kind === 'question'), 'un ofrecimiento no sale en «Te necesita»')
      assert.ok(mine.some((i) => i.kind === 'done'), 'va a Resultados como terminado')
      workBehaviour = () => null
    })

    await check('preguntas con opciones: salen como tarjeta y la respuesta vuelve al agente (o al coordinador)', async () => {
      __clearBlocksForChecks()
      const block = '```preguntas\n[{"pregunta": "¿Qué sedes?", "opciones": [{"titulo": "Todas", "detalle": "Cualquier sede"}, {"titulo": "Solo la suya", "detalle": "La sede del agente", "recomendada": true}]}, {"pregunta": "¿Puede cancelar?", "opciones": ["Sí", "No"]}]\n```'
      let round = 0
      workBehaviour = (o) =>
        o.mode === 'work' && o.agent.id === 'codex'
          ? Promise.resolve({ ok: true, text: ++round === 1 ? `Lo miré. Te dejo 2 preguntas.\n\n${block}` : 'Hecho con tus respuestas.', usage: { input: 5, output: 5 } })
          : null
      planResponses = {}
      const r = await sendMessage({ projectId: project.id, text: '@Codex revisa los permisos', filePaths: [] })
      await waitFor(() => !!finished(r.runId), 10000, 'Codex pregunta')
      const asked = store.getProject(project.id).messages.find((m) => m.runId === r.runId && m.author.type === 'agent' && !!m.questions)
      assert.ok(asked, 'el mensaje lleva la tarjeta')
      assert.equal(asked!.text, 'Lo miré. Te dejo 2 preguntas.', 'el bloque no se ve en el texto')
      assert.equal(asked!.questions!.items[0].options[1].recommended, true)
      assert.ok(listInbox().some((i) => i.kind === 'question' && i.messageId === asked!.id && !i.resolvedAt), '«Te necesita» avisa de las preguntas')

      const fromCalls = calls.length
      const r2 = await sendMessage({ projectId: project.id, text: '', filePaths: [], answers: { messageId: asked!.id, answers: [{ choice: 1 }, { text: 'Solo si avisa' }] } })
      await waitFor(() => !!finished(r2.runId), 10000, 'respuestas a Codex')
      const mine = calls.slice(fromCalls)
      assert.deepEqual(mine.map((c) => `${c.agentId}:${c.mode}`), ['codex:work'], 'las respuestas van al mismo agente, sin Hermes')
      assert.match(mine[0].prompt, /¿Qué sedes\?\n {3}→ Solo la suya \(La sede del agente\)/)
      assert.match(mine[0].prompt, /¿Puede cancelar\?\n {3}→ Solo si avisa/)
      const st = store.getProject(project.id)
      assert.deepEqual(st.messages.find((m) => m.id === asked!.id)!.questions!.answered!.answers, [{ choice: 1 }, { text: 'Solo si avisa' }])
      const userMsg = st.messages.find((m) => m.runId === r2.runId && m.author.type === 'user')!
      assert.equal(userMsg.replyTo?.messageId, asked!.id)
      assert.match(userMsg.text, /^Mis respuestas a tus preguntas:/)
      assert.ok(!listInbox().some((i) => i.kind === 'question' && i.messageId === asked!.id && !i.resolvedAt), 'el aviso se cierra')
      await assert.rejects(
        sendMessage({ projectId: project.id, text: '', filePaths: [], answers: { messageId: asked!.id, answers: [] } }),
        /ya están contestadas/
      )

      // El coordinador pregunta en "questions": la respuesta vuelve a planificarse con él.
      workBehaviour = () => null
      hermesOnline = true
      refreshPresence()
      planResponses = {
        hermes: { ok: true, text: '```json\n' + JSON.stringify({ reply: '¿Para qué plataforma?', tasks: [], questions: [{ question: '¿Para qué plataforma?', options: [{ label: 'Web', recommended: true }, { label: 'Android' }] }] }) + '\n```', usage: { input: 5, output: 5 } },
        claude: { ok: true, text: '```json\n' + JSON.stringify({ reply: '¿Para qué plataforma?', tasks: [], questions: [{ question: '¿Para qué plataforma?', options: [{ label: 'Web', recommended: true }, { label: 'Android' }] }] }) + '\n```', usage: { input: 5, output: 5 } }
      }
      const r3 = await sendMessage({ projectId: project.id, text: 'hazme una app', filePaths: [] })
      await waitFor(() => !!finished(r3.runId), 10000, 'el coordinador pregunta')
      const hq = store.getProject(project.id).messages.find((m) => m.runId === r3.runId && !!m.questions)
      assert.ok(hq, 'la pregunta del coordinador sale como tarjeta')
      const fromCalls4 = calls.length
      planResponses = {
        hermes: { ok: true, text: '```json\n' + JSON.stringify({ reply: 'Vale, web.', tasks: [] }) + '\n```', usage: { input: 5, output: 5 } },
        claude: { ok: true, text: '```json\n' + JSON.stringify({ reply: 'Vale, web.', tasks: [] }) + '\n```', usage: { input: 5, output: 5 } }
      }
      const r4 = await sendMessage({ projectId: project.id, text: '', filePaths: [], answers: { messageId: hq!.id, answers: [{ choice: 0 }] } })
      await waitFor(() => !!finished(r4.runId), 10000, 'respuesta al coordinador')
      const planned = calls.slice(fromCalls4).find((c) => isPlanCall(c))
      assert.ok(planned && planned.prompt.includes('¿Para qué plataforma?\n   → Web'), 'el coordinador planifica con la respuesta')
      assert.ok(!store.getProject(project.id).messages.find((m) => m.runId === r4.runId && m.author.type === 'user')!.replyTo, 'no va directo a un agente')
    })

    await check('registro de consumo: cada petición con sus llamadas (planificar y tareas), tiempo y resultado', async () => {
      const list = usageRuns()
      assert.ok(list.length >= 5, `peticiones registradas: ${list.length}`)
      assert.ok(list.every((r) => r.status !== 'running'), 'ninguna se queda «en marcha»')
      const ok = list.find((r) => r.status === 'ok' && r.calls.some((c) => c.kind === 'plan') && r.calls.some((c) => c.kind === 'task'))
      assert.ok(ok, 'hay una petición completada con planificación y tareas')
      assert.ok(ok.finishedAt! >= ok.startedAt && ok.tasks > 0 && ok.tasksDone === ok.tasks)
      assert.ok(ok.calls.every((c) => c.durationMs >= 0 && c.input >= 0 && c.output >= 0 && c.agentName))
      assert.ok(list.some((r) => r.status === 'cancelled'), 'las canceladas también quedan registradas')
      assert.ok(list.some((r) => r.calls.some((c) => !c.ok)), 'las llamadas fallidas también cuentan')
    })

    await check('B: un agente en mala racha no recibe lo que no es fácil (salvo que lo nombres)', async () => {
      hermesOnline = false
      await refreshPresence()
      // Gemini suspendió diez tareas en los últimos días (registro de consumo): casi todas las suyas.
      const old = 'racha-gemini'
      startRunUsage({ runId: old, projectId: 'x', projectName: 'X', request: 'antes' })
      for (const k of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10']) {
        const base = { ts: Date.now() - 3600_000, taskId: k, input: 1, output: 1, cached: 0, durationMs: 200_000 }
        recordCall(old, { ...base, kind: 'task', agentId: 'gemini', agentName: 'Gemini', provider: 'gemini', ok: true, difficulty: 'medium' })
        recordCall(old, { ...base, kind: 'verify', agentId: 'claude', agentName: 'Claude', provider: 'claude', ok: true, verdict: 'fail' })
      }
      finishRunUsage(old, 'ok', 10, 10)
      const up = store.createProject('Racha')
      planResponses = {
        claude: plan('Gemini lo hace.', [
          { key: 't1', title: 'Página de contacto', description: 'Crea artifacts/contacto.html.', agent: 'gemini', difficulty: 'medium', deliverable: 'file', acceptance: 'existe' }
        ])
      }
      verdicts = []
      const from = calls.length
      const { runId } = await sendMessage({ projectId: up.id, text: 'Haz la página de contacto, sin revisión', filePaths: [] })
      await waitFor(() => !!finished(runId), 15000, 'run B')
      const work = calls.slice(from).find((c) => c.mode === 'work')!
      assert.notEqual(work.agentId, 'gemini', 'pasa a otro agente')
      const msgs = store.snapshotProject(up.id).messages
      assert.ok(msgs.some((m) => /Gemini no superó la revisión o falló en \d+ de sus \d+ últimas tareas/.test(m.text)), 'el plan dice por qué')
      // La ficha del coordinador lo avisa.
      assert.match(calls.slice(from)[0].prompt, /⚠ mala racha: \d+ de \d+ tareas/, 'el coordinador lo ve')

      // Si lo nombras, se respeta.
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: up.id, text: 'Que lo haga Gemini, sin revisión', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 15000, 'run B2')
      assert.equal(calls.slice(from2).find((c) => c.mode === 'work')!.agentId, 'gemini')
    })

    // ---------- Plan en prosa: el mismo coordinador lo pasa al formato, sin pasarle la petición a otro ----------
    await check('plan sin JSON: una llamada corta de reparación al mismo coordinador', async () => {
      __clearBlocksForChecks()
      await refreshPresence()
      workBehaviour = () => null
      const p = store.createProject('Plan en prosa')
      const fixedPlan = plan('Lo hace Codex', [{ key: 't1', title: 'Script de build', description: 'Crea build.py', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'text' }])
      const prose: RunAgentResult = { ok: true, text: 'Claro. Tarea 1: que Codex cree build.py con el script de build.', usage: { input: 50, output: 10 } }
      // La primera llamada de planificar devuelve prosa; la segunda (la de reparación) ya trae el JSON.
      let asked = 0
      Object.defineProperty(planResponses = {}, 'claude', { get: () => (asked++ === 0 ? prose : fixedPlan), enumerable: true })
      const from = calls.length
      const e0 = events.length
      const { runId } = await sendMessage({ projectId: p.id, text: 'Prepara el script de build', filePaths: [] })
      await waitFor(() => !!finished(runId), 15000, 'fin de la petición reparada')
      const plans = calls.slice(from).filter((c) => isPlanCall(c) && !isVerifyCall(c) && !c.prompt.includes('Redacta la respuesta final'))
      assert.deepEqual(plans.map((c) => c.agentId), ['claude', 'claude'], 'planifica y repara el mismo; no pasa a otro coordinador')
      assert.match(plans[1].prompt, /Tu respuesta anterior no llegó en el formato pedido/)
      assert.ok(plans[1].prompt.includes('que Codex cree build.py'), 'la reparación lleva su propio texto')
      assert.ok(!plans[1].prompt.includes('## Equipo'), 'y nada del proyecto: es corta')
      assert.equal(plans[1].effort, 'low')
      const tasks = [...lastTasks(e0).values()]
      // Lo fácil puede hacerlo un becario de Codex: lo que importa es que la tarea del plan reparado se hizo.
      assert.deepEqual(tasks.map((t) => `${t.title}:${t.agentId.split('-')[0]}:${t.status}`), ['Script de build:codex:done'])
      const log = usageRuns().find((r) => r.runId === runId)!.calls.filter((c) => c.kind === 'plan')
      assert.deepEqual(log.slice(0, 2).map((c) => [c.planValid, !!c.repair]), [[false, false], [true, true]], 'el registro dice qué plan no valía y cuál fue la reparación')

      // Si tampoco lo da al pedírselo otra vez, sigue como antes: planifica el siguiente de la lista.
      const proseAgain: RunAgentResult = { ok: true, text: 'Pues eso, que lo haga Codex.', usage: { input: 5, output: 5 } }
      planResponses = { claude: proseAgain, gemini: fixedPlan, codex: fixedPlan }
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: p.id, text: 'Prepara otro script de build', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 15000, 'fin de la petición sin reparar')
      const plans2 = calls.slice(from2).filter((c) => isPlanCall(c) && !isVerifyCall(c) && !c.prompt.includes('Redacta la respuesta final'))
      assert.deepEqual(plans2.slice(0, 2).map((c) => c.agentId), ['claude', 'claude'])
      assert.notEqual(plans2[2]?.agentId, 'claude', 'tras una reparación fallida planifica otro')
      __clearBlocksForChecks()
    })

    // ---------- Respuesta al momento: lo sencillo no espera a un plan ----------
    await check('respuesta al momento: un mensaje sencillo lo contesta el coordinador con un encargo corto, sin plan', async () => {
      __clearBlocksForChecks()
      await refreshPresence()
      workBehaviour = () => null
      const p = store.createProject('Charla')
      planResponses = { claude: plan('No debería planificar', []) }
      quickResponses = { claude: { ok: true, text: '¡Hola! Aquí estoy, dime qué necesitas.', usage: { input: 20, output: 8 } } }
      const from = calls.length
      const { runId } = await sendMessage({ projectId: p.id, text: 'hola, ¿qué tal?', filePaths: [] })
      await waitFor(() => !!finished(runId), 8000, 'fin de la respuesta al momento')
      const mine = calls.slice(from)
      assert.equal(mine.length, 1, 'una sola llamada')
      assert.equal(mine[0].agentId, 'claude')
      assert.equal(mine[0].effort, 'low')
      assert.equal(mine[0].model, getConfig().agents.find((a) => a.id === 'claude')!.lightModel, 'con su modelo ligero')
      assert.ok(mine[0].prompt.length < 9000 && !mine[0].prompt.includes('## Equipo'), 'el encargo es corto: sin fichas ni reglas del plan')
      const st = store.snapshotProject(p.id)
      const answer = st.messages.find((m) => m.runId === runId && m.author.type === 'agent')!
      assert.equal(answer.text, '¡Hola! Aquí estoy, dime qué necesitas.')
      assert.ok(!st.tasks.some((t) => t.runId === runId), 'sin tareas')
      const log = usageRuns().find((r) => r.runId === runId)!.calls
      assert.deepEqual(log.map((c) => [c.kind, !!c.quick, c.planValid]), [['plan', true, true]])

      // Si quien contesta ve que hace falta trabajo, dice PLAN y la petición sigue el camino de siempre.
      quickResponses = { claude: { ok: true, text: 'PLAN', usage: { input: 20, output: 1 } } }
      planResponses = { claude: plan('Te lo explico con el equipo.', []) }
      const from2 = calls.length
      const r2 = await sendMessage({ projectId: p.id, text: '¿y eso por qué pasa?', filePaths: [] })
      await waitFor(() => !!finished(r2.runId), 8000, 'fin de la petición devuelta al plan')
      const mine2 = calls.slice(from2).filter((c) => c.mode === 'plan')
      assert.equal(mine2.length, 2)
      assert.ok(mine2[1].prompt.includes('## Equipo') || mine2[1].prompt.length > 3000, 'la segunda es el plan completo')
      assert.ok(store.snapshotProject(p.id).messages.some((m) => m.runId === r2.runId && m.text.includes('Te lo explico con el equipo.')))
      assert.ok(!store.snapshotProject(p.id).messages.some((m) => m.runId === r2.runId && m.text.trim() === 'PLAN'), '«PLAN» nunca llega al chat')

      // Lo que pide trabajo ni lo intenta: va directo al plan.
      const from3 = calls.length
      const r3 = await sendMessage({ projectId: p.id, text: 'Crea una landing', filePaths: [] })
      await waitFor(() => !!finished(r3.runId), 8000, 'fin de la petición con trabajo')
      assert.ok(!calls.slice(from3).some((c) => c.prompt.includes('Antes de nada decides cómo atender')))
      quickResponses = {}
    })

    // ---------- Plan en directo: lo que el coordinador lleva escrito se ve mientras lo escribe ----------
    await check('plan en directo: su mensaje y los títulos de las tareas salen mientras escribe, nunca el JSON', async () => {
      __clearBlocksForChecks()
      await refreshPresence()
      workBehaviour = () => null
      const p = store.createProject('Plan a la vista')
      planResponses = {
        claude: plan('Lo reparto en dos partes: el script y la portada.', [
          { key: 't1', title: 'Script de build', description: 'Crea build.py', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'text' }
        ])
      }
      draftChunk = 12
      draftDelay = 60
      const e0 = events.length
      try {
        const { runId } = await sendMessage({ projectId: p.id, text: 'Prepara el script de build y la portada', filePaths: [] })
        await waitFor(() => !!finished(runId), 20000, 'fin de la petición con plan en directo')
      } finally {
        draftChunk = 4000
        draftDelay = 0
      }
      const drafts = events
        .slice(e0)
        .flatMap((e) => (e.kind === 'agent.runtime' && e.runtime.agentId === 'claude' && e.runtime.draft ? [e.runtime.draft] : []))
      assert.ok(drafts.length >= 3, `va saliendo por partes (${drafts.length})`)
      assert.ok(drafts[0].length < drafts[drafts.length - 1].length && 'Lo reparto en dos partes: el script y la portada.'.startsWith(drafts[0]), 'empieza por el principio de su mensaje')
      assert.equal(drafts[drafts.length - 1], 'Lo reparto en dos partes: el script y la portada.\n1. Script de build')
      assert.ok(!drafts.some((d) => /[{}]|"reply"|```/.test(d)), 'nunca se ve el JSON')
      assert.equal(runtimeSnapshot().find((r) => r.agentId === 'claude')!.draft, undefined, 'al acabar el plan, el borrador se quita')
    })

    // ---------- Plan en directo sin trozos: se ve en qué piensa (Codex no da el texto a medias) ----------
    await check('plan en directo: quien no da el texto a trozos enseña lo que piensa, y lo escrito para ti manda', async () => {
      __clearBlocksForChecks()
      await refreshPresence()
      workBehaviour = () => null
      const p = store.createProject('Plan pensado')
      planResponses = { claude: plan('Lo hace Codex.', [{ key: 't1', title: 'Script de build', description: 'Crea build.py', agent: 'codex', difficulty: 'easy', dependsOn: [], deliverable: 'text' }]) }
      planThoughts = ['**Leyendo la petición**\n\nVeo qué agentes sirven.', 'Reparto el trabajo en una tarea.']
      const draftsFrom = (e0: number): string[] =>
        events.slice(e0).flatMap((e) => (e.kind === 'agent.runtime' && e.runtime.agentId === 'claude' && e.runtime.draft ? [e.runtime.draft] : []))
      try {
        // Sin trozos (como Codex): solo pensamientos, y al acabar se quitan.
        draftChunk = 0
        const e0 = events.length
        const r1 = await sendMessage({ projectId: p.id, text: 'Prepara el script de build', filePaths: [] })
        await waitFor(() => !!finished(r1.runId), 20000, 'fin del plan pensado')
        assert.deepEqual([...new Set(draftsFrom(e0))], ['Pensando: Veo qué agentes sirven.', 'Pensando: Reparto el trabajo en una tarea.'])
        assert.equal(runtimeSnapshot().find((r) => r.agentId === 'claude')!.draft, undefined)

        // Con trozos: primero lo que piensa, luego su mensaje, y un pensamiento tardío no lo tapa.
        draftChunk = 4000
        const e1 = events.length
        const r2 = await sendMessage({ projectId: p.id, text: 'Prepara otro script de build', filePaths: [] })
        await waitFor(() => !!finished(r2.runId), 20000, 'fin del plan pensado y escrito')
        const seen = [...new Set(draftsFrom(e1))]
        assert.equal(seen[0], 'Pensando: Veo qué agentes sirven.')
        assert.equal(seen[seen.length - 1], 'Lo hace Codex.\n1. Script de build')
        assert.ok(!seen.some((d) => d.includes('tardío')))
      } finally {
        planThoughts = []
        draftChunk = 4000
      }
    })

    // ---------- Tras un reinicio, lo que quedó a medias sigue solo (una vez) ----------
    await check('tras un reinicio: el trabajo a medias sigue solo una vez; lo que pausaste tú espera; un plan cortado se vuelve a planificar', async () => {
      __clearBlocksForChecks()
      await refreshPresence()
      const p = store.createProject('Reinicio')
      const hang = (o: RunAgentOptions): Promise<RunAgentResult> | null =>
        o.prompt.includes('## Tu tarea: Segunda') && !o.prompt.includes('## Tarea retomada')
          ? (async () => {
              await new Promise((r) => o.signal.addEventListener('abort', r))
              return { ok: false, text: '', usage: { input: 5, output: 1 }, errorKind: 'cancelled' as const, errorMessage: 'Cancelada' }
            })()
          : null
      const twoSteps = plan('Ok', [
        { key: 'a', title: 'Primera', description: 'uno', agent: 'claude', difficulty: 'medium', dependsOn: [], deliverable: 'text' },
        { key: 'b', title: 'Segunda', description: 'dos', agent: 'claude', difficulty: 'medium', dependsOn: ['a'], deliverable: 'text' }
      ])
      const launch = async (): Promise<string> => {
        workBehaviour = hang
        planResponses = { hermes: twoSteps, claude: twoSteps }
        const from = calls.length
        const r = await sendMessage({ projectId: p.id, text: 'Prepara los dos pasos del informe', filePaths: [] })
        await waitFor(() => calls.slice(from).some((c) => c.prompt.includes('## Tu tarea: Segunda')), 8000, 'segunda lanzada')
        return r.runId
      }
      const mineOf = (runId: string): { title: string; status: string }[] => store.snapshotProject(p.id).tasks.filter((t) => t.runId === runId)

      // Se cierra con la segunda tarea en marcha: sigue apuntada y, al volver, se retoma sola.
      const run1 = await launch()
      assert.ok(journalEntries().some((e) => e.runId === run1 && !e.planning), 'apuntada mientras trabaja')
      cancelRun(run1, 'quit')
      await sleep(50)
      assert.ok(journalEntries().some((e) => e.runId === run1), 'el cierre no la borra del registro')
      const fromCalls = calls.length
      const ev0 = events.length
      assert.equal(await resumeAfterRestart(), 1)
      await waitFor(() => events.slice(ev0).some((e) => e.kind === 'run.finished' && e.runId === run1 && e.ok), 8000, 'retomada sola y terminada')
      const again = calls.slice(fromCalls).filter((c) => c.mode === 'work')
      assert.equal(again.length, 1, 'solo se repite lo que quedó a medias')
      assert.match(again[0].prompt, /## Tu tarea: Segunda[\s\S]*## Tarea retomada/)
      assert.ok(store.snapshotProject(p.id).messages.some((m) => m.runId === run1 && m.text.startsWith('kywai se reinició con este trabajo a medias')))
      assert.ok(!journalEntries().some((e) => e.runId === run1), 'al terminar sale del registro')

      // Se retoma sola hasta tres veces; si se corta otra más, espera a que tú decidas.
      const run2 = await launch()
      cancelRun(run2, 'quit')
      await sleep(50)
      const ev1 = events.length
      assert.equal(await resumeAfterRestart(), 1)
      await waitFor(() => events.slice(ev1).some((e) => e.kind === 'run.finished' && e.runId === run2), 8000, 'segunda vuelta')
      const run3 = await launch()
      cancelRun(run3, 'quit')
      await sleep(50)
      for (let i = 1; i <= 3; i++) {
        assert.equal(await resumeAfterRestart(), 1, `vez ${i}: se retoma sola`)
        await sleep(50)
        cancelRun(run3, 'quit') // otro reinicio en plena reanudación
        await sleep(50)
      }
      assert.equal(await resumeAfterRestart(), 0, 'la cuarta vez no se retoma sola')
      assert.ok(mineOf(run3).some((t) => t.title === 'Segunda' && t.status === 'cancelled'), 'se queda en pausa')
      await resumeRun(p.id, run3) // tú sí puedes
      await waitFor(() => !mineOf(run3).some((t) => t.status !== 'done'), 8000, 'reanudada a mano')

      // Lo que detuviste tú no vuelve solo.
      const run4 = await launch()
      cancelRun(run4, 'pause')
      await sleep(50)
      assert.equal(await resumeAfterRestart(), 0)
      assert.ok(mineOf(run4).some((t) => t.status === 'cancelled'))

      // Cortada mientras se preparaba el plan: se vuelve a planificar con el mismo mensaje.
      workBehaviour = () => null
      planResponses = { hermes: plan('Aquí tienes el resumen.', []), claude: plan('Aquí tienes el resumen.', []) }
      const r5 = await sendMessage({ projectId: p.id, text: 'Prepara el resumen del informe', filePaths: [] })
      cancelRun(r5.runId, 'quit')
      await sleep(80)
      assert.ok(journalEntries().some((e) => e.runId === r5.runId && e.planning && e.plain))
      assert.ok(!store.snapshotProject(p.id).messages.some((m) => m.runId === r5.runId && m.author.type === 'agent'))
      const ev5 = events.length
      assert.equal(await resumeAfterRestart(), 1)
      await waitFor(() => events.slice(ev5).some((e) => e.kind === 'run.finished' && e.runId === r5.runId), 8000, 'replanificada')
      const msgs = store.snapshotProject(p.id).messages.filter((m) => m.runId === r5.runId)
      assert.ok(msgs.some((m) => m.text.startsWith('kywai se reinició mientras preparaba el plan')))
      assert.ok(msgs.some((m) => m.author.type === 'agent' && m.text.includes('Aquí tienes el resumen.')))
      assert.equal(msgs.filter((m) => m.author.type === 'user').length, 1, 'el mensaje del usuario no se duplica')
      // Todo lo que terminó, se canceló o pausaste sale del registro (la respuesta final de una petición llega un poco después).
      await waitFor(() => journalEntries().length === 0, 8000, 'registro vacío')
    })

    console.log(`\n${passed} orchestrator checks passed`)
  } finally {
    cancelAll()
    store.flushAll()
    await sleep(100)
    rmSync(root, { recursive: true, force: true })
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
