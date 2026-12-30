// @vitest-environment node
// Un chat nuevo leía los archivos de chats ya borrados (28 dic 2026): ni se enseñan los de otros, ni quedan los del
// que se borra.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ root: '' }))
vi.mock('./sistema', () => ({ app: { getAppPath: () => env.root, getPath: () => env.root } }))
vi.mock('./quota', () => ({ freshQuotaSnapshot: async () => ({}), latestQuotas: () => [], refreshQuotas: async () => [], recordUsage: () => {}, setClaudeRateLimit: () => {} }))

import type { AppConfig, Artifact, Attachment, ChatMessage, MemoryEntry, Task } from '@shared/types'
import { limpiarBorrados, proyectosPorLimpiar } from './borrarChat'
import { loadConfig } from './config'
import { deleteConversation, listConversations, newConversation } from './conversations'
import { initInbox } from './inbox'
import { __setBackendsForChecks, activeRunsFor, sendMessage } from './orchestrator'
import * as store from './projects'
import { initTaskTraces } from './taskTrace'
import { initUsageLog } from './usageLog'

let cfg: AppConfig
let prompts: string[] = []
beforeAll(() => {
  env.root = mkdtempSync(join(tmpdir(), 'aicw-borrar-'))
  cfg = loadConfig()
  cfg.agents = cfg.agents.filter((a) => a.id === 'codex' || a.id === 'claude').map((a) => ({ ...a, enabled: true, lightModel: undefined }))
  cfg.plannerOrder = ['codex']
  cfg.planReview = false
  cfg.planApproval = false
  store.initProjects(cfg.workspaceRoot)
  initUsageLog(cfg.workspaceRoot)
  initTaskTraces(cfg.workspaceRoot)
  initInbox(cfg.workspaceRoot)
  __setBackendsForChecks({
    presence: async () => null,
    run: async (o) => {
      prompts.push(o.prompt)
      const ok = (text: string) => ({ ok: true as const, text, usage: { input: 1, output: 1 }, sessionId: 's' })
      if (o.prompt.includes('Antes de nada decides cómo atender')) return ok('PLAN')
      if (o.prompt.includes('Ahora SOLO tienes que planificar')) return ok(JSON.stringify({ reply: 'Va.', tasks: [{ key: 't1', title: 'Parte', description: 'Hazlo', agent: 'claude', difficulty: 'medium', deliverable: 'text' }] }))
      if (o.prompt.includes('compruebas el resultado con ojos nuevos')) return ok('CUMPLE')
      return ok('Listo.')
    }
  })
})

let n = 0
let pid = ''
let trashed: string[] = []
let busy = false
const deps = { busy: () => busy, trash: async (p: string) => {
  trashed.push(...readdirSync(p, { recursive: true }).map((x) => String(x).replace(/\\/g, '/')))
  rmSync(p, { recursive: true })
} }
beforeEach(() => {
  pid = store.createProject(`Borrar ${++n}`).id
  trashed = []
  prompts = []
  busy = false
})

const st = () => store.getProject(pid)
const at = (rel: string) => join(st().project.dir, rel)
const file = (path: string): void => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, 'x')
}
/** Un chat con una tarea que entregó `files`, y opcionalmente adjuntos; deja abierto uno nuevo. Devuelve su id. */
function chat(key: string, files: string[], extra: { attachments?: string[]; also?: string[] } = {}): string {
  const s = st()
  s.tasks.push({ id: `tarea-${key}`, projectId: pid, runId: `run-${key}`, title: `Tarea ${key}`, status: 'done' } as unknown as Task)
  const atts = (extra.attachments ?? []).map((rel) => ({ id: `adj-${rel}`, name: rel, relPath: rel, size: 1, mime: 'x' }) as unknown as Attachment)
  for (const a of atts) file(at(a.relPath))
  s.attachments.push(...atts)
  for (const rel of files) {
    file(at(rel))
    s.artifacts.push({ id: `art-${rel}`, projectId: pid, taskId: `tarea-${key}`, relPath: rel, name: rel, createdAt: 1 } as unknown as Artifact)
  }
  s.messages.push({ id: `msj-${key}`, projectId: pid, author: { type: 'user' }, text: `Chat ${key}`, createdAt: Date.now(), runId: `run-${key}`, attachments: atts, artifactIds: [...files, ...(extra.also ?? [])].map((f) => `art-${f}`) } as unknown as ChatMessage)
  const id = s.conversation?.id
  newConversation(pid)
  return id ?? listConversations(pid).find((c) => !c.current)!.id
}

describe('borrar un chat se lleva lo que dejó', () => {
  it('archivos, adjuntos, notas, memoria y tareas; lo de los demás se queda', async () => {
    const a = chat('a', ['artifacts/cafe/index.html', 'artifacts/NOTAS.md', 'artifacts/logo.png'], { attachments: ['attachments/foto.png'] })
    chat('b', ['artifacts/flores/index.html'], { also: ['artifacts/logo.png'] })
    file(at('artifacts/cafe/sin-apuntar.css'))
    file(at('.ai-cowork/notas/tarea-a/plan.md'))
    st().memory = [
      { id: 'm1', text: 'Hecho en «Café»', taskId: 'tarea-a', by: 'claude', createdAt: 1 },
      { id: 'm2', text: 'De b', taskId: 'tarea-b', by: 'claude', createdAt: 1 },
      { id: 'm3', text: 'Corregida a mano', taskId: 'tarea-a', by: 'claude', status: 'confirmed', createdAt: 1 }
    ] as unknown as MemoryEntry[]
    deleteConversation(pid, a)
    expect(proyectosPorLimpiar()).toContain(pid)
    expect(await limpiarBorrados(pid, deps)).toBe(false)

    for (const rel of ['artifacts/cafe', 'artifacts/NOTAS.md', 'attachments/foto.png', '.ai-cowork/notas/tarea-a']) expect(existsSync(at(rel)), rel).toBe(false)
    for (const rel of ['artifacts/flores/index.html', 'artifacts/logo.png']) expect(existsSync(at(rel)), rel).toBe(true)
    expect(st().artifacts.map((x) => x.relPath).sort()).toEqual(['artifacts/flores/index.html', 'artifacts/logo.png'])
    expect(st().attachments).toEqual([])
    expect(st().memory!.map((m) => m.id)).toEqual(['m2', 'm3'])
    expect(trashed).toEqual(expect.arrayContaining(['artifacts/cafe/index.html', 'artifacts/cafe/sin-apuntar.css', `${a}.purga.json`]))
    expect(proyectosPorLimpiar()).not.toContain(pid)
  })

  it('una carpeta donde trabajó otro chat se queda entera', async () => {
    const a = chat('a', ['artifacts/web/a.html'])
    chat('b', ['artifacts/web/b.html'])
    deleteConversation(pid, a)
    await limpiarBorrados(pid, deps)
    expect(existsSync(at('artifacts/web/a.html'))).toBe(true)
  })

  it('en la carpeta del usuario, su código no se toca', async () => {
    const work = mkdtempSync(join(tmpdir(), 'aicw-mia-'))
    st().project.workDir = work
    const a = chat('a', ['src/app.ts', '.ai-cowork/entregables/informe.md'])
    file(join(work, 'src/app.ts'))
    file(join(work, '.ai-cowork/entregables/informe.md'))
    deleteConversation(pid, a)
    await limpiarBorrados(pid, deps)
    expect(existsSync(join(work, 'src/app.ts'))).toBe(true)
    expect(existsSync(join(work, '.ai-cowork/entregables/informe.md'))).toBe(false)
  })

  it('con el equipo trabajando los archivos esperan; sin Papelera se borran', async () => {
    const a = chat('a', ['artifacts/x.md'])
    deleteConversation(pid, a)
    busy = true
    expect(await limpiarBorrados(pid, deps)).toBe(true)
    expect(existsSync(at('artifacts/x.md'))).toBe(true)
    busy = false
    expect(await limpiarBorrados(pid, { ...deps, trash: async () => { throw new Error('no hay') } })).toBe(false)
    expect(existsSync(at('artifacts/x.md'))).toBe(false)
    expect(readdirSync(at('conversaciones/borradas'))).toEqual([])
  })

  it('en un proyecto compartido los archivos se quedan', async () => {
    const a = chat('a', ['artifacts/x.md'])
    ;(st().project as { shared?: unknown }).shared = { id: 'x' }
    deleteConversation(pid, a)
    expect(await limpiarBorrados(pid, deps)).toBe(false)
    expect(existsSync(at('artifacts/x.md'))).toBe(true)
  })
})

describe('un chat nuevo no recibe lo de otros', () => {
  const ask = async (text: string): Promise<string> => {
    await sendMessage({ projectId: pid, text, filePaths: [] })
    await vi.waitFor(() => { if (activeRunsFor(pid).length) throw new Error('aún no') }, { timeout: 8000, interval: 10 })
    expect(prompts.some((p) => p.includes('## Tu tarea:'))).toBe(true)
    return prompts.join('\n')
  }
  it('ni en el plan ni en la tarea; si se nombra, sí', async () => {
    chat('a', ['artifacts/mi-rico-cafe-landing.html', 'artifacts/cafe/index.html'])
    const p = await ask('Haz una landing para una floristería')
    expect(p).not.toMatch(/mi-rico-cafe|artifacts\/cafe/)
    expect(p).toContain('archivos de otros chats de este proyecto (2)')
    prompts = []
    expect(await ask('Ponle al de Mi Rico Café otro color')).toContain('artifacts/mi-rico-cafe-landing.html')
  })
})
