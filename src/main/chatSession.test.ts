// @vitest-environment node
// ID de sesión por conversación («Copiar session id»): se da al crearla, no cambia, viaja en cada archivo y copia, y
// va en cada línea de log y en el informe de «Reportar un problema». Ver src/shared/chatSession.ts.
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NO_SESSION, isChatSessionId } from '@shared/chatSession'
import type { ChatMessage, AgentConfig } from '@shared/types'
import * as store from './projects'
import { initAgentSessions } from './agentSessions'
import {
  addImportedConversation,
  chatSessionOf,
  conversationOfRun,
  forkConversation,
  inRunLog,
  listConversations,
  moveConversation,
  newConversation,
  openConversation,
  renameConversation
} from './conversations'
import { installSessionLog, logSession, withLogSession } from './sessionLog'
import { problemDetails, sendProblemReport } from './problemReport'
import { finishTrace, flushTaskTraces, initTaskTraces, startTrace, taskTracesSaved, traceNote } from './taskTrace'
import { __resetHealthLogForChecks, healthEvents, recordHealth } from './healthLog'
import { readBackup, writeBackup } from './copiaLocal'
import { PackReader, collectMove, countWorkspace, openPart, packRecords, partsOf, sealPart, type ManifestFile } from './mudanza'

let dir = ''
let n = 0

function msg(projectId: string, text: string, user = true): ChatMessage {
  n++
  return { id: `m${n}`, projectId, author: user ? { type: 'user' } : { type: 'agent', agentId: 'claude' }, text, createdAt: Date.now() + n }
}

const sessionOf = (projectId: string, cid: string): string => {
  const c = listConversations(projectId).find((x) => x.id === cid)
  expect(c?.chatSessionId).toBeDefined()
  return c!.chatSessionId!
}

/** Como al reiniciar kywai: lo guardado a disco y el proyecto vuelto a leer. */
function reload(projectId: string): void {
  store.flushAll()
  store.forgetProject(projectId)
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sesion-'))
  store.initProjects(dir)
  initAgentSessions(dir)
})

afterEach(() => {
  store.flushAll()
  // Un guardado en «traces» puede llegar mientras se borra (ENOTEMPTY en macOS): se reintenta.
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
})

describe('ID de sesión de cada conversación', () => {
  it('se da al crearla, es único y no cambia al renombrar, abrir otra y volver, ni al reiniciar', () => {
    const p = store.createProject('Sesiones')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Primera'))
    const a = listConversations(p.id)[0]
    expect(isChatSessionId(a.chatSessionId)).toBe(true)
    const idA = a.chatSessionId!
    const b = newConversation(p.id)
    st.messages.push(msg(p.id, 'Segunda'))
    const idB = sessionOf(p.id, b)
    expect(idB).not.toBe(idA)
    expect(sessionOf(p.id, a.id)).toBe(idA)
    renameConversation(p.id, a.id, 'Otro nombre')
    renameConversation(p.id, b, 'Abierta renombrada')
    expect(sessionOf(p.id, a.id)).toBe(idA)
    expect(sessionOf(p.id, b)).toBe(idB)
    openConversation(p.id, a.id)
    expect(store.getProject(p.id).conversation?.chatSessionId).toBe(idA)
    expect(sessionOf(p.id, b)).toBe(idB)
    reload(p.id)
    expect(sessionOf(p.id, a.id)).toBe(idA)
    expect(sessionOf(p.id, b)).toBe(idB)
    openConversation(p.id, b)
    expect(sessionOf(p.id, b)).toBe(idB)
    expect(chatSessionOf(p.id, a.id)).toBe(idA)
  })

  it('las de antes sin ID lo reciben al cargarse, se guarda y ya no cambia', () => {
    const p = store.createProject('Antiguas')
    const st = store.getProject(p.id)
    // La abierta, de antes de los ID de sesión.
    st.conversation = { id: 'c-vieja-abierta', title: '', createdAt: 1 }
    st.messages.push(msg(p.id, 'Abierta de antes'))
    // Una guardada de antes: su archivo y su fila del índice sin ID.
    mkdirSync(join(st.project.dir, 'conversaciones'), { recursive: true })
    const file = join(st.project.dir, 'conversaciones', 'c-vieja-guardada.json')
    writeFileSync(file, JSON.stringify({ id: 'c-vieja-guardada', title: 'Guardada de antes', createdAt: 1, updatedAt: 2, messages: [msg(p.id, 'hola')], tasks: [] }))
    st.conversations = [{ id: 'c-vieja-guardada', projectId: p.id, title: 'Guardada de antes', createdAt: 1, updatedAt: 2, messageCount: 1 }]
    const open = sessionOf(p.id, 'c-vieja-abierta')
    const saved = sessionOf(p.id, 'c-vieja-guardada')
    expect(isChatSessionId(open) && isChatSessionId(saved)).toBe(true)
    // En su archivo, y el resto del archivo igual.
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    expect(raw).toMatchObject({ id: 'c-vieja-guardada', title: 'Guardada de antes', chatSessionId: saved })
    expect(sessionOf(p.id, 'c-vieja-abierta')).toBe(open)
    reload(p.id)
    expect(JSON.parse(readFileSync(join(st.project.dir, 'project.json'), 'utf8')).conversation.chatSessionId).toBe(open)
    expect(sessionOf(p.id, 'c-vieja-abierta')).toBe(open)
    expect(sessionOf(p.id, 'c-vieja-guardada')).toBe(saved)
  })

  it('al moverla a otro proyecto lo conserva (aunque cambie su id); el origen empieza otra con uno nuevo', () => {
    const a = store.createProject('Origen')
    const b = store.createProject('Destino')
    const st = store.getProject(a.id)
    st.messages.push(msg(a.id, 'Me mudo'))
    const cid = listConversations(a.id)[0].id
    const before = sessionOf(a.id, cid)
    // En el destino ya hay un archivo con ese id: la movida cambia de id, no de sesión.
    mkdirSync(join(store.getProject(b.id).project.dir, 'conversaciones'), { recursive: true })
    writeFileSync(join(store.getProject(b.id).project.dir, 'conversaciones', `${cid}.json`), JSON.stringify({ id: cid, title: 'x', createdAt: 1, updatedAt: 1, messages: [], tasks: [] }))
    const moved = moveConversation(a.id, cid, b.id)
    expect(moved).not.toBe(cid)
    expect(sessionOf(b.id, moved)).toBe(before)
    expect(st.conversation?.chatSessionId).toBeDefined()
    expect(st.conversation?.chatSessionId).not.toBe(before)
  })

  it('una bifurcación es otra conversación: recibe un ID nuevo y la original conserva el suyo', () => {
    const p = store.createProject('Bifurcar')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Original'), msg(p.id, 'Respuesta', false))
    const cid = listConversations(p.id)[0].id
    const original = sessionOf(p.id, cid)
    const fork = forkConversation(p.id, cid)
    expect(isChatSessionId(sessionOf(p.id, fork))).toBe(true)
    expect(sessionOf(p.id, fork)).not.toBe(original)
    expect(sessionOf(p.id, cid)).toBe(original)
  })

  it('importada de otra app: recibe el suyo al importarla y lo conserva al abrirla', () => {
    const p = store.createProject('Importadas')
    const cid = addImportedConversation(p.id, { title: 'De ChatGPT', createdAt: 1, updatedAt: 2, messages: [msg(p.id, 'hola')], importedFrom: 'ChatGPT' })
    const id = sessionOf(p.id, cid)
    expect(isChatSessionId(id)).toBe(true)
    openConversation(p.id, cid)
    reload(p.id)
    expect(sessionOf(p.id, cid)).toBe(id)
  })
})

describe('exportaciones: el ID va en cada formato y vuelve igual', () => {
  /** Un proyecto con una guardada y la abierta, y sus ID de sesión. */
  function projectWithChats(): { pid: string; saved: { cid: string; id: string }; open: { cid: string; id: string } } {
    const p = store.createProject('Copia')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Guardada'))
    const savedCid = listConversations(p.id)[0].id
    const openCid = newConversation(p.id)
    st.messages.push(msg(p.id, 'Abierta'))
    const out = { pid: p.id, saved: { cid: savedCid, id: sessionOf(p.id, savedCid) }, open: { cid: openCid, id: sessionOf(p.id, openCid) } }
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ agents: [] }))
    store.flushAll()
    return out
  }

  /** Lo que llega al otro lado: el archivo de la guardada y el project.json con la abierta. */
  function idsIn(workspace: string, pid: string, savedCid: string): { saved: string; open: string } {
    const projectDir = join(workspace, 'projects', store.getProject(pid).project.dir.split(/[\\/]/).pop()!)
    return {
      saved: JSON.parse(readFileSync(join(projectDir, 'conversaciones', `${savedCid}.json`), 'utf8')).chatSessionId,
      open: JSON.parse(readFileSync(join(projectDir, 'project.json'), 'utf8')).conversation.chatSessionId
    }
  }

  it('archivo de la conversación (conversaciones/<id>.json) y project.json: escribir y volver a leer', () => {
    const { pid, saved, open } = projectWithChats()
    expect(idsIn(dir, pid, saved.cid)).toEqual({ saved: saved.id, open: open.id })
    reload(pid)
    expect(sessionOf(pid, saved.cid)).toBe(saved.id)
    expect(sessionOf(pid, open.cid)).toBe(open.id)
  })

  it('copia de seguridad .kywai: hacerla y cargarla', async () => {
    const { pid, saved, open } = projectWithChats()
    const src = { platform: process.platform, home: dir, userData: dir, configDir: dir, workspace: dir, hermes: null, projects: [] }
    const scan = await collectMove(src)
    const file = join(dir, '..', `copia-${randomBytes(4).toString('hex')}.kywai`)
    try {
      await writeBackup({
        file,
        items: scan.entries,
        platform: process.platform,
        host: 'equipo',
        bytes: scan.entries.reduce((s, i) => s + i.size, 0),
        counts: await countWorkspace(dir, join(dir, 'config.json')),
        from: { userData: dir, configDir: dir, workspace: dir, hermes: null },
        workDirs: [],
        secrets: 0
      })
      const tree = join(dir, 'restaurada')
      await readBackup(file, tree, undefined, () => undefined)
      expect(idsIn(join(tree, 'workspace'), pid, saved.cid)).toEqual({ saved: saved.id, open: open.id })
    } finally {
      rmSync(file, { force: true })
    }
  })

  it('mudanza a kywai Cloud: el paquete cifrado por trozos llega con los mismos ID', async () => {
    const { pid, saved, open } = projectWithChats()
    const scan = await collectMove({ platform: process.platform, home: dir, userData: dir, configDir: dir, workspace: dir, hermes: null, projects: [] })
    const key = randomBytes(32)
    const manifest: ManifestFile[] = []
    const sealed: Buffer[] = []
    for await (const part of partsOf(packRecords(scan.entries, manifest), 1024)) sealed.push(sealPart(key, part))
    const tree = join(dir, 'nube')
    const reader = new PackReader(tree, () => undefined)
    for (const s of sealed) await reader.push(openPart(key, s))
    expect(reader.done).toBe(true)
    expect(idsIn(join(tree, 'workspace'), pid, saved.cid)).toEqual({ saved: saved.id, open: open.id })
  })
})

describe('logs', () => {
  function fakeConsole(): { lines: unknown[][]; c: Pick<Console, 'log' | 'info' | 'warn' | 'error' | 'debug'> } {
    const lines: unknown[][] = []
    const push = (...a: unknown[]): void => void lines.push(a)
    return { lines, c: { log: push, info: push, warn: push, error: push, debug: push } }
  }

  it('cada línea lleva «[sesión <id>]» dentro de una conversación y «[sin sesión]» fuera, también tras await y temporizadores', async () => {
    const { lines, c } = fakeConsole()
    installSessionLog(c)
    installSessionLog(c) // una sola vez
    const id = '0b6c1d2e-3f40-4a5b-8c6d-7e8f9a0b1c2d'
    c.log('arranque')
    await withLogSession(id, async () => {
      c.error('fallo', { code: 1 })
      await new Promise((r) => setTimeout(r, 5))
      c.warn({ objeto: true })
      expect(logSession()).toBe(id)
    })
    withLogSession('no es un id', () => c.info('raro'))
    expect(lines).toEqual([['[sin sesión] arranque'], [`[sesión ${id}] fallo`, { code: 1 }], [`[sesión ${id}]`, { objeto: true }], ['[sin sesión] raro']])
  })

  it('el trabajo de una petición lleva la sesión de su conversación, aunque abras otra', async () => {
    const p = store.createProject('Logs')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'Pide algo'))
    const cid = listConversations(p.id)[0].id
    const id = sessionOf(p.id, cid)
    conversationOfRun(p.id, 'run-1')
    newConversation(p.id)
    const seen = await inRunLog(p.id, 'run-1', async () => {
      await new Promise((r) => setTimeout(r, 1))
      return logSession()
    })
    expect(seen).toBe(id)
    // Sin petición: la conversación donde se escribe ahora (la nueva).
    expect(inRunLog(p.id, undefined, () => logSession())).toBe(store.getProject(p.id).conversation?.chatSessionId)
    expect(inRunLog('no-existe', 'x', () => logSession())).toBeUndefined()
  })

  it('el registro de cada tarea (traces/<tarea>.json) guarda el ID de sesión', async () => {
    initTaskTraces(dir)
    const id = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    withLogSession(id, () => startTrace('tarea-1', 'p'))
    traceNote('tarea-1', 'hecho')
    // Como al cerrar la app con la tarea en marcha (guardado al momento).
    flushTaskTraces()
    expect(JSON.parse(readFileSync(join(dir, 'traces', 'tarea-1.json'), 'utf8')).chatSessionId).toBe(id)
    finishTrace('tarea-1')
    // finishTrace guarda en segundo plano: se espera a que acabe antes de borrar la carpeta (ENOTEMPTY en el Mac mini).
    await taskTracesSaved()
  })

  it('el registro de salud (fallos de tareas, vídeos, voces…) apunta la sesión del trabajo; fuera de un chat, ninguna', () => {
    __resetHealthLogForChecks()
    const id = '2b3c4d5e-6f70-4a8b-9cad-1e2f3a4b5c6d'
    withLogSession(id, () => recordHealth('task', false, { why: 'se cayó' }))
    recordHealth('job', false, { why: 'tardaba demasiado' })
    expect(healthEvents().map((e) => e.session)).toEqual([id, undefined])
    __resetHealthLogForChecks()
  })
})

describe('informe de «Reportar un problema»', () => {
  const agents = [{ id: 'claude', name: 'Claude', provider: 'claude', model: 'opus', enabled: true } as AgentConfig]

  it('desde una conversación lleva su ID (en los datos y delante del texto) y nunca sus mensajes ni claves', async () => {
    const p = store.createProject('Fallo')
    const st = store.getProject(p.id)
    st.messages.push(msg(p.id, 'TRAMPA-texto-del-chat sk-ant-api03-CLAVESECRETA'))
    const cid = listConversations(p.id)[0].id
    const id = sessionOf(p.id, cid)
    let body = ''
    const d = {
      version: '9.9.9',
      agents: () => agents,
      language: () => 'es',
      sessionOf: chatSessionOf,
      env: {},
      fetch: async (_u: string, init: { body: string }) => {
        body = init.body
        return { ok: true, status: 200, json: async () => ({ id: 3 }) }
      }
    }
    expect(problemDetails(d, { projectId: p.id, conversationId: cid }).session).toBe(id)
    await sendProblemReport({ text: 'Se queda colgado', projectId: p.id, conversationId: cid }, d)
    const sent = JSON.parse(body)
    expect(sent.texto).toBe(`[sesión ${id}] Se queda colgado`)
    expect(sent.datos.session).toBe(id)
    expect(body).not.toContain('TRAMPA')
    expect(body).not.toContain('CLAVESECRETA')
    // Sin los datos del equipo, el ID sigue yendo.
    await sendProblemReport({ text: 'Otra vez', includeDetails: false, projectId: p.id, conversationId: cid }, d)
    expect(JSON.parse(body)).toEqual({ texto: `[sesión ${id}] Otra vez` })
  })

  it('fuera de una conversación (o con una que no existe) va «sin sesión»', async () => {
    let body = ''
    const d = {
      version: '9.9.9',
      agents: () => agents,
      language: () => 'es',
      sessionOf: chatSessionOf,
      env: {},
      fetch: async (_u: string, init: { body: string }) => {
        body = init.body
        return { ok: true, status: 200, json: async () => ({ id: 4 }) }
      }
    }
    expect(problemDetails(d).session).toBe(NO_SESSION)
    expect(problemDetails(d, { projectId: 'nada', conversationId: 'c-no-existe' }).session).toBe(NO_SESSION)
    // Un ID inventado desde fuera no cuela: solo el que da kywai.
    expect(problemDetails({ ...d, sessionOf: () => 'no-es-un-uuid <script>' }, { projectId: 'a', conversationId: 'b' }).session).toBe(NO_SESSION)
    await sendProblemReport({ text: 'Falla el inicio' }, d)
    expect(JSON.parse(body)).toMatchObject({ texto: '[sin sesión] Falla el inicio', datos: { session: NO_SESSION } })
  })
})
