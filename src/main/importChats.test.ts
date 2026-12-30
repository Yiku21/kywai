// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentConfig } from '@shared/types'
import * as store from './projects'
import { exportSessions, initAgentSessions, lastSession } from './agentSessions'
import { listConversations, openConversation } from './conversations'
import { DatabaseSync } from 'node:sqlite'
import { exportLocal, guessClaudeProject, hermesImages, isSystemDir, importArchive, importedIds, importLocal, initImports, isAutomaticSession, parseChatGpt, parseClaudeAi, parseClaudeCode, parseCodex, parsePi, previewArchive, readHermesDb, readOpencodeDb, readOpencodeSessionFile, scanImports, ZipReader } from './importChats'

let root = ''
let home = ''
let work = ''
const SID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const TID = '0b6f1c2e-3d4a-4f5b-8c6d-7e8f9a0b1c2d'

const agents = [
  { id: 'claude', name: 'Claude', provider: 'claude' },
  { id: 'codex', name: 'Codex', provider: 'codex' }
] as AgentConfig[]

const jsonl = (lines: unknown[]): string => lines.map((l) => JSON.stringify(l)).join('\n') + '\n'

function claudeSession(cwd: string): string {
  return jsonl([
    { type: 'summary', summary: 'Arreglar el login', leafUuid: 'x' },
    { type: 'user', cwd, sessionId: SID, timestamp: '2026-10-01T10:00:00Z', message: { role: 'user', content: '<command-name>/clear</command-name>' } },
    { type: 'user', cwd, sessionId: SID, timestamp: '2026-10-01T10:00:01Z', message: { role: 'user', content: 'El login falla <system-reminder>interno</system-reminder>con tildes' } },
    { type: 'assistant', cwd, timestamp: '2026-10-01T10:00:05Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Miro el código.' }, { type: 'tool_use', name: 'Read', input: {} }] } },
    { type: 'user', cwd, timestamp: '2026-10-01T10:00:06Z', message: { role: 'user', content: [{ type: 'tool_result', content: 'archivo' }] } },
    { type: 'assistant', cwd, timestamp: '2026-10-01T10:00:09Z', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Edit' }, { type: 'tool_use', name: 'Edit' }] } },
    { type: 'assistant', cwd, isSidechain: true, timestamp: '2026-10-01T10:00:10Z', message: { role: 'assistant', content: [{ type: 'text', text: 'sub-agente' }] } },
    { type: 'assistant', cwd, timestamp: '2026-10-01T10:00:12Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Arreglado.' }] } }
  ]) + '{"type":"user","cwd'
}

function codexSession(cwd: string): string {
  return jsonl([
    { timestamp: '2026-10-02T09:00:00Z', type: 'session_meta', payload: { id: TID, timestamp: '2026-10-02T09:00:00Z', cwd } },
    { timestamp: '2026-10-02T09:00:00Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n<cwd>/x</cwd>\n</environment_context>' }] } },
    { timestamp: '2026-10-02T09:00:01Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Añade pruebas' }] } },
    { timestamp: '2026-10-02T09:00:01Z', type: 'event_msg', payload: { type: 'user_message', message: 'Añade pruebas' } },
    { timestamp: '2026-10-02T09:00:03Z', type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{}' } },
    { timestamp: '2026-10-02T09:00:05Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Hechas.' }] } }
  ])
}

const chatGpt = [
  {
    id: 'gpt-1',
    title: 'Receta de pan',
    create_time: 1_760_000_000.5,
    update_time: 1_760_000_100,
    current_node: 'c',
    mapping: {
      root: { id: 'root', parent: null, children: ['a'], message: null },
      a: { id: 'a', parent: 'root', children: ['b', 'old'], message: { author: { role: 'user' }, create_time: 1_760_000_001, content: { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://file-ABC123' }, '¿Cómo hago pan?'] } } },
      old: { id: 'old', parent: 'a', children: [], message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Rama descartada'] } } },
      b: { id: 'b', parent: 'a', children: ['c'], message: { author: { role: 'assistant' }, recipient: 'python', content: { content_type: 'code', text: 'print(1)' } } },
      c: { id: 'c', parent: 'b', children: [], message: { author: { role: 'assistant' }, recipient: 'all', create_time: 1_760_000_050, content: { content_type: 'text', parts: ['Harina, agua y sal.'] } } }
    }
  }
]

const claudeConvs = [
  {
    uuid: 'conv-1',
    name: 'Plan del libro',
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-09-01T11:00:00Z',
    project_uuid: 'proj-1',
    chat_messages: [
      { sender: 'human', text: 'Ayúdame con el índice', created_at: '2026-09-01T10:00:00Z', attachments: [{ file_name: 'notas.txt', extracted_content: '…' }] },
      { sender: 'assistant', text: '', content: [{ type: 'text', text: 'Propongo 10 capítulos.' }], created_at: '2026-09-01T10:01:00Z' }
    ]
  },
  { uuid: 'conv-2', name: '', created_at: '2026-09-02T10:00:00Z', chat_messages: [{ sender: 'human', text: 'Suelta' }] }
]
const claudeProjects = [
  { uuid: 'proj-1', name: 'Mi libro', prompt_template: 'Escribe en tono cercano', docs: [{ filename: 'estilo.md', content: '# Estilo' }] },
  { uuid: 'starter', name: 'How to use Claude', is_starter_project: true, docs: [] }
]


// Como la exportación real de Claude.ai: sin proyecto en las conversaciones, con ramas (respuesta regenerada),
// adjuntos con su texto, archivos solo con el nombre (repetidos) y archivos que crea el asistente.
const ROOT = '00000000-0000-4000-8000-000000000000'
const realProjects = [
  { uuid: 'p-hl', name: 'Huerto', prompt_template: '', docs: [{ filename: 'mapa_de_red.md', content: '# Red' }] },
  { uuid: 'p-rec', name: 'Recetas', prompt_template: '', docs: [] },
  { uuid: 'p-inv', name: 'Inventario Taller', prompt_template: 'Lleva el inventario', docs: [] }
]
const realConvs = [
  {
    uuid: 'c-hl',
    name: 'Montar el proxy',
    summary: 'Configurar el Huerto con un proxy inverso',
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-10-01T10:02:00Z',
    chat_messages: [
      {
        uuid: 'm1',
        parent_message_uuid: ROOT,
        sender: 'human',
        text: 'Monta el proxy',
        content: [{ type: 'text', text: 'Monta el proxy' }],
        created_at: '2026-10-01T10:00:00Z',
        attachments: [{ file_name: 'notas.txt', file_size: 7, file_type: 'txt', extracted_content: 'puertos' }],
        files: [
          { file_uuid: 'f1', file_name: 'foto.png' },
          { file_uuid: 'f1', file_name: 'foto.png' }
        ]
      },
      { uuid: 'm2', parent_message_uuid: 'm1', sender: 'assistant', text: '', content: [{ type: 'text', text: 'Respuesta descartada' }], created_at: '2026-10-01T10:01:00Z', attachments: [], files: [] },
      {
        uuid: 'm3',
        parent_message_uuid: 'm1',
        sender: 'assistant',
        text: '',
        content: [
          { type: 'thinking', thinking: 'pensando' },
          { type: 'text', text: 'Hecho.' },
          { type: 'tool_use', name: 'create_file', input: { path: '/mnt/user-data/outputs/proxy.md', file_text: '# Proxy\nviejo', description: '' } },
          { type: 'tool_result', name: 'create_file', content: [] },
          { type: 'tool_use', name: 'str_replace', input: { path: '/mnt/user-data/outputs/proxy.md', old_str: 'viejo', new_str: 'nuevo', description: '' } },
          { type: 'tool_use', name: 'bash_tool', input: { command: 'ls' } },
          { type: 'tool_use', name: 'present_files', input: { filepaths: ['/mnt/user-data/outputs/proxy.md'] } }
        ],
        created_at: '2026-10-01T10:02:00Z',
        attachments: [],
        files: [{ file_uuid: 'f2', file_name: 'proxy.md' }]
      }
    ]
  },
  {
    uuid: 'c-docs',
    name: 'Revisar la red',
    summary: '',
    created_at: '2026-10-02T10:00:00Z',
    updated_at: '2026-10-02T10:01:00Z',
    chat_messages: [
      { uuid: 'd1', parent_message_uuid: ROOT, sender: 'human', text: 'Mira el mapa_de_red.md', content: [{ type: 'text', text: 'Mira el mapa_de_red.md' }], created_at: '2026-10-02T10:00:00Z', attachments: [], files: [] },
      { uuid: 'd2', parent_message_uuid: 'd1', sender: 'assistant', text: '', content: [{ type: 'text', text: 'Visto.' }], created_at: '2026-10-02T10:01:00Z', attachments: [], files: [] }
    ]
  },
  {
    uuid: 'c-loose',
    name: 'Receta de pan',
    summary: '',
    created_at: '2026-10-03T10:00:00Z',
    updated_at: '2026-10-03T10:00:00Z',
    chat_messages: [{ uuid: 'l1', parent_message_uuid: ROOT, sender: 'human', text: '¿Pan?', content: [{ type: 'text', text: '¿Pan?' }], created_at: '2026-10-03T10:00:00Z', attachments: [], files: [] }]
  }
]

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kywai-importar-test-'))
  home = join(root, 'home')
  work = join(root, 'obras', 'web')
  mkdirSync(work, { recursive: true })
  mkdirSync(join(root, 'ws'), { recursive: true })
  store.initProjects(join(root, 'ws'))
  initAgentSessions(join(root, 'ws'))
  initImports(join(root, 'ws'), home)
  vi.stubEnv('CLAUDE_CONFIG_DIR', '')
  vi.stubEnv('CODEX_HOME', '')
  vi.stubEnv('HERMES_HOME', join(home, '.hermes'))
  vi.stubEnv('XDG_DATA_HOME', '')
  vi.stubEnv('PI_CODING_AGENT_DIR', '')
  vi.stubEnv('XDG_CONFIG_HOME', join(home, '.config'))
  vi.stubEnv('APPDATA', join(home, 'AppData', 'Roaming'))
  vi.stubEnv('LOCALAPPDATA', join(home, 'AppData', 'Local'))
  const cdir = join(home, '.claude', 'projects', work.replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(cdir, { recursive: true })
  writeFileSync(join(cdir, `${SID}.jsonl`), claudeSession(work))
  writeFileSync(join(cdir, 'agent-1234.jsonl'), claudeSession(work))
  const xdir = join(home, '.codex', 'sessions', '2026', '10', '02')
  mkdirSync(xdir, { recursive: true })
  writeFileSync(join(xdir, `rollout-2026-10-02T09-00-00-${TID}.jsonl`), codexSession(work))
})

afterEach(() => {
  vi.unstubAllEnvs()
  store.flushAll()
  rmSync(root, { recursive: true, force: true })
})

describe('leer cada app', () => {
  it('Claude Code: solo lo que escribió el usuario y las respuestas, con las herramientas contadas', () => {
    const c = parseClaudeCode(claudeSession('/w'), SID)
    expect(c.title).toBe('Arreglar el login')
    expect(c.cwd).toBe('/w')
    expect(c.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'El login falla con tildes'],
      ['assistant', 'Miro el código.\n\nArreglado.']
    ])
    expect(c.turns[1].tools).toEqual({ Read: 1, Edit: 2 })
  })

  it('Codex: sin el contexto del entorno ni los eventos repetidos', () => {
    const c = parseCodex(codexSession('/w'))
    expect(c.sourceId).toBe(TID)
    expect(c.cwd).toBe('/w')
    expect(c.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'Añade pruebas'],
      ['assistant', 'Hechas.']
    ])
    expect(c.turns[1].tools).toEqual({ shell: 1 })
  })

  it('ChatGPT: la rama visible, sin llamadas a herramientas, con las imágenes', () => {
    const [c] = parseChatGpt(chatGpt)
    expect(c.title).toBe('Receta de pan')
    expect(c.createdAt).toBe(1_760_000_000_500)
    expect(c.turns.map((t) => t.text)).toEqual(['¿Cómo hago pan?', 'Harina, agua y sal.'])
    expect(c.turns[0].images).toEqual(['file-ABC123'])
  })

  it('Claude.ai: mensajes, adjuntos nombrados y proyectos (sin el de ejemplo)', () => {
    const r = parseClaudeAi(claudeConvs, claudeProjects)
    expect(r.conversations[0].turns.map((t) => t.text)).toEqual(['Ayúdame con el índice', 'Propongo 10 capítulos.'])
    expect(r.conversations[0].turns[0].files).toEqual([{ name: 'notas.txt', content: '…' }])
    expect(r.conversations[0].sourceProject).toBe('proj-1')
    expect(r.conversations[1].title).toBe('Suelta')
    expect(r.projects).toEqual([{ uuid: 'proj-1', name: 'Mi libro', instructions: 'Escribe en tono cercano', docs: [{ name: 'estilo.md', content: '# Estilo' }] }])
  })


  it('Claude.ai real: la rama que quedó, sin herramientas, archivos sin repetir y lo que creó el asistente', () => {
    const { conversations } = parseClaudeAi(realConvs, realProjects)
    const c = conversations[0]
    expect(c.summary).toBe('Configurar el Huerto con un proxy inverso')
    expect(c.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'Monta el proxy'],
      ['assistant', 'Hecho.']
    ])
    expect(c.turns[0].files).toEqual([{ name: 'notas.txt', content: 'puertos' }, { name: 'foto.png', content: undefined }])
    expect(c.turns[1].files).toEqual([{ name: 'proxy.md', content: '# Proxy\nnuevo' }])
  })

  it('Claude.ai: deduce el proyecto por el nombre o por sus documentos; si no, suelta', () => {
    const parsed = parseClaudeAi(realConvs, realProjects)
    const [hl, docs, loose] = parsed.conversations
    expect(guessClaudeProject(hl, parsed.projects)).toEqual({ uuid: 'p-hl', reason: 'name' })
    expect(guessClaudeProject(docs, parsed.projects)).toEqual({ uuid: 'p-hl', reason: 'docs' })
    expect(guessClaudeProject(loose, parsed.projects)).toBeUndefined()
    // Dos proyectos empatados: no se adivina.
    const both = { ...hl, title: 'Huerto e Inventario Taller', summary: '' }
    expect(guessClaudeProject(both, parsed.projects)).toBeUndefined()
  })

  it('lee zips comprimidos y sin comprimir', () => {
    const file = join(root, 'a.zip')
    writeFileSync(file, zipSync({ 'x/conversations.json': strToU8('[1]'), 'plano.txt': [strToU8('hola'), { level: 0 }] }))
    const z = new ZipReader(file)
    expect(z.data(z.find((n) => n.endsWith('conversations.json'))!).toString()).toBe('[1]')
    expect(z.data(z.find((n) => n === 'plano.txt')!).toString()).toBe('hola')
    z.close()
  })
})

describe('importar', () => {
  it('encuentra las sesiones de este equipo por carpeta (sin los sub-agentes)', () => {
    const scan = scanImports()
    const cc = scan.sources.find((s) => s.kind === 'claude-code')!
    expect(cc.folders).toHaveLength(1)
    expect(cc.folders[0]).toMatchObject({ cwd: work, name: 'web', exists: true })
    expect(cc.folders[0].sessions.map((s) => s.id)).toEqual([`claude-code:${SID}`])
    expect(scan.sources.find((s) => s.kind === 'codex')!.folders[0].sessions[0].id).toBe(`codex:${TID}`)
  })

  it('crea un proyecto con esa carpeta, la conversación se retoma con la sesión real y no se duplica', () => {
    scanImports()
    const r = importLocal([`claude-code:${SID}`, `codex:${TID}`], agents)
    expect(r).toMatchObject({ conversations: 2, projectsCreated: 1, resumable: 2 })
    const [projectId] = r.projectIds
    expect(store.getProject(projectId).project.workDir).toBe(work)
    const convs = listConversations(projectId).filter((c) => !c.current)
    expect(convs.map((c) => c.importedFrom).sort()).toEqual(['Claude Code', 'Codex'])
    const cc = convs.find((c) => c.importedFrom === 'Claude Code')!
    openConversation(projectId, cc.id)
    const st = store.getProject(projectId)
    // Sin la línea de herramientas al final de la respuesta: es ruido para leerla.
    expect(st.messages.map((m) => m.text)).toEqual(['El login falla con tildes', 'Miro el código.\n\nArreglado.'])
    expect(st.messages[1].author).toEqual({ type: 'agent', agentId: 'claude' })
    expect(exportSessions(projectId).claude.sessionId).toBe(SID)
    // Se retoma aunque tenga más de 14 días.
    expect(lastSession(projectId, 'claude', { provider: 'claude', cwd: work }, Date.parse('2026-11-30'))?.sessionId).toBe(SID)

    expect(scanImports().sources[0].folders[0].sessions[0].imported).toBe(true)
    expect(importLocal([`claude-code:${SID}`], agents)).toMatchObject({ conversations: 0, skipped: 1, projectsCreated: 0 })
  })

  it('usa el proyecto que ya trabaja en esa carpeta y, sin agente de ese programa, solo se puede leer', () => {
    const p = store.createProject('Mi web')
    store.setWorkDir(p.id, work)
    const scan = scanImports()
    expect(scan.sources[0].folders[0].projectId).toBe(p.id)
    const r = importLocal([`claude-code:${SID}`], [])
    expect(r).toMatchObject({ conversations: 1, projectsCreated: 0, resumable: 0, projectIds: [p.id] })
    const conv = listConversations(p.id).find((c) => c.importedFrom)!
    openConversation(p.id, conv.id)
    expect(store.getProject(p.id).messages[1]).toMatchObject({ author: { type: 'agent', agentId: 'Claude Code' }, importedFrom: 'Claude Code' })
  })

  it('rechaza tamaños declarados enormes y rutas fuera del ZIP antes de reservar memoria', () => {
    const file = join(root, 'limites.zip')
    const bytes = Buffer.from(zipSync({ 'conversations.json': strToU8('[]') }))
    const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
    bytes.writeUInt32LE(512 * 1024 * 1024, central + 24)
    writeFileSync(file, bytes)
    const zip = new ZipReader(file)
    try {
      expect(() => zip.data(zip.entries[0])).toThrow(/límites/)
      expect(() => zip.data({ ...zip.entries[0], size: 2, offset: 2 ** 50 })).toThrow(/zip válido/)
    } finally { zip.close() }
    // Directorio central falsificado: no se reserva el tamaño indicado por el archivo.
    const end = bytes.length - 22
    bytes.writeUInt32LE(1024 * 1024 * 1024, end + 12)
    writeFileSync(file, bytes)
    expect(() => new ZipReader(file)).toThrow(/límites/)
  })

  it('ChatGPT: zip con imágenes a un proyecto «ChatGPT», y otra vez no duplica', () => {
    const file = join(root, 'chatgpt.zip')
    writeFileSync(file, zipSync({ 'conversations.json': strToU8(JSON.stringify(chatGpt)), 'file-ABC123-foto.png': new Uint8Array([137, 80, 78, 71]) }))
    const r = importArchive(file, agents)
    expect(r).toMatchObject({ kind: 'chatgpt', conversations: 1, projectsCreated: 1 })
    const pid = r.projectIds[0]
    expect(store.getProject(pid).project.name).toBe('ChatGPT')
    const conv = listConversations(pid).find((c) => c.importedFrom === 'ChatGPT')!
    openConversation(pid, conv.id)
    const m = store.getProject(pid).messages
    expect(m[0].attachments?.[0].relPath).toMatch(/^attachments\/imp-file-ABC123-/)
    expect(existsSync(join(store.projectDir(pid), m[0].attachments![0].relPath))).toBe(true)
    expect(m[1]).toMatchObject({ importedFrom: 'ChatGPT', text: 'Harina, agua y sal.' })
    expect(importArchive(file, agents)).toMatchObject({ conversations: 0, skipped: 1, projectsCreated: 0 })
    // Su ID de sesión se da al importarla y no cambia al abrirla ni al volver a importar.
    expect(conv.chatSessionId).toMatch(/^[0-9a-f-]{36}$/)
    expect(listConversations(pid).find((c) => c.id === conv.id)?.chatSessionId).toBe(conv.chatSessionId)
  })

  it('conserva mensajes de más de 40.000 caracteres sin recortarlos al guardar', () => {
    const text = 'Texto de ejemplo '.repeat(4000) + 'Final conservado'
    const file = join(root, 'largo.json')
    writeFileSync(file, JSON.stringify([{ id: 'long-example', title: 'Texto completo', current_node: 'message', mapping: { message: { parent: null, message: { author: { role: 'user' }, content: { content_type: 'text', parts: [text] } } } } }]))
    const result = importArchive(file, agents)
    const projectId = result.projectIds[0]
    const conversation = listConversations(projectId).find(c => c.importedFrom)!
    openConversation(projectId, conversation.id)
    expect(store.getProject(projectId).messages[0].text).toBe(text)
  })

  it('Claude.ai: sus proyectos con instrucciones y documentos; lo suelto a «Claude.ai»', () => {
    const file = join(root, 'claude.zip')
    writeFileSync(file, zipSync({ 'conversations.json': strToU8(JSON.stringify(claudeConvs)), 'projects.json': strToU8(JSON.stringify(claudeProjects)) }))
    const r = importArchive(file, agents)
    expect(r).toMatchObject({ kind: 'claude-ai', conversations: 2, projectsCreated: 2, documents: 1 })
    const book = store.listProjects().find((p) => p.name === 'Mi libro')!
    const st = store.getProject(book.id)
    expect(st.instructions).toBe('Escribe en tono cercano')
    expect(readFileSync(join(st.project.dir, 'documentos', 'estilo.md'), 'utf8')).toBe('# Estilo')
    expect(st.artifacts.map((a) => a.relPath)).toContain('documentos/estilo.md')
    expect(listConversations(book.id).some((c) => c.title === 'Plan del libro')).toBe(true)
    expect(store.listProjects().some((p) => p.name === 'Claude.ai')).toBe(true)
    expect(store.listProjects().some((p) => p.name === 'How to use Claude')).toBe(false)
  })


  it('Claude.ai: cada conversación a su proyecto, sin proyectos vacíos, con sus archivos y revisable antes', () => {
    const file = join(root, 'claude-real.zip')
    writeFileSync(file, zipSync({ 'conversations.json': strToU8(JSON.stringify(realConvs)), 'projects/p.json': strToU8(JSON.stringify(realProjects)) }))
    const preview = previewArchive(file)
    expect(preview.projects.map((p) => p.name)).toEqual(['Huerto', 'Recetas', 'Inventario Taller'])
    expect(preview.conversations.map((c) => [c.id, c.project, c.reason ?? ''])).toEqual([
      ['c-loose', '', ''],
      ['c-docs', 'p-hl', 'docs'],
      ['c-hl', 'p-hl', 'name']
    ])
    // El usuario pone la suelta en Inventario Taller.
    const r = importArchive(file, agents, { 'c-loose': 'p-inv' })
    expect(r).toMatchObject({ conversations: 3, projectsCreated: 2 })
    const names = store.listProjects().map((p) => p.name)
    expect(names).toContain('Huerto')
    expect(names).toContain('Inventario Taller')
    // Sin conversaciones, instrucciones ni documentos no se crea; y no hace falta el proyecto «Claude.ai».
    expect(names).not.toContain('Recetas')
    expect(names).not.toContain('Claude.ai')
    const hl = store.listProjects().find((p) => p.name === 'Huerto')!
    const convs = listConversations(hl.id).filter((c) => c.messageCount > 0)
    expect(convs.map((c) => c.title).sort()).toEqual(['Montar el proxy', 'Revisar la red'])
    openConversation(hl.id, convs.find((c) => c.title === 'Montar el proxy')!.id)
    const st = store.getProject(hl.id)
    expect(st.messages[0].text).toBe('Monta el proxy\n\n_📎 foto.png_')
    expect(st.messages[0].attachments?.map((a) => a.name)).toEqual(['notas.txt'])
    const made = st.messages[1].attachments![0]
    expect(made).toMatchObject({ name: 'proxy.md', mime: 'text/markdown' })
    expect(readFileSync(join(st.project.dir, made.relPath), 'utf8')).toBe('# Proxy\nnuevo')
    expect(st.messages[1].text).toBe('Hecho.')
  })

  it('reimportar ordena lo importado antes sin duplicar, respeta lo que siguió el usuario y quita lo vacío', () => {
    const file = join(root, 'claude-real.zip')
    writeFileSync(file, zipSync({ 'conversations.json': strToU8(JSON.stringify(realConvs)), 'projects/p.json': strToU8(JSON.stringify(realProjects)) }))
    // Como la importación de antes: todo suelto en «Claude.ai», sin versión, y un proyecto vacío que creó.
    importArchive(file, agents, { 'c-hl': '', 'c-docs': '', 'c-loose': '' })
    const ixFile = join(root, 'ws', 'importados.json')
    const ix = JSON.parse(readFileSync(ixFile, 'utf8'))
    const dgx = store.createProject('Recetas')
    ix.projects['claude-ai-project:p-rec'] = dgx.id
    for (const v of Object.values(ix.conversations) as { v?: number }[]) delete v.v
    writeFileSync(ixFile, JSON.stringify(ix))
    const old = store.listProjects().find((p) => p.name === 'Claude.ai')!
    // El usuario siguió escribiendo en una (la deja abierta).
    const docs = listConversations(old.id).find((c) => c.title === 'Revisar la red')!
    openConversation(old.id, docs.id)
    store.getProject(old.id).messages.push({ id: 'm-nuevo', projectId: old.id, author: { type: 'user' }, text: 'Y ahora el DNS', createdAt: Date.now() + 1000 })

    const r = importArchive(file, agents, { 'c-loose': 'p-inv' })
    expect(r).toMatchObject({ conversations: 0, reordered: 3 })
    expect(r.emptyProjectIds?.sort()).toEqual([dgx.id, old.id].sort())
    const hl = store.listProjects().find((p) => p.name === 'Huerto')!
    const hlConvs = listConversations(hl.id).filter((c) => c.messageCount > 0)
    expect(hlConvs.map((c) => c.title).sort()).toEqual(['Montar el proxy', 'Revisar la red'])
    // La que siguió el usuario se movió con su mensaje nuevo (no se reescribió).
    expect(hlConvs.find((c) => c.title === 'Revisar la red')!.messageCount).toBe(3)
    expect(listConversations(old.id).filter((c) => c.messageCount > 0)).toEqual([])
    // Otra vez: nada que hacer.
    expect(importArchive(file, agents, { 'c-loose': 'p-inv' })).toMatchObject({ conversations: 0, skipped: 3 })
  })

  it('un archivo que no es una exportación se rechaza con un motivo claro', () => {
    const file = join(root, 'otro.zip')
    writeFileSync(file, zipSync({ 'leeme.txt': strToU8('x') }))
    expect(() => importArchive(file, agents)).toThrow(/conversations-000\.zip/)
    const json = join(root, 'conversations.json')
    writeFileSync(json, JSON.stringify([{ foo: 1 }]))
    expect(() => importArchive(json, agents)).toThrow(/No reconozco.*campos: foo/)
  })

  it('Claude.ai partida en varios zips: elegidos a la vez, por su manifiesto o solo el de conversaciones', () => {
    const dir = join(root, 'descargas')
    mkdirSync(dir, { recursive: true })
    const convZip = join(dir, 'conversations-000.zip')
    const projZip = join(dir, 'projects-000.zip')
    // Las conversaciones en una carpeta, una por archivo; los proyectos en un projects.json.
    writeFileSync(convZip, zipSync({ 'conversations/conv-1.json': strToU8(JSON.stringify(claudeConvs[0])), 'conversations/conv-2.json': strToU8(JSON.stringify(claudeConvs[1])) }))
    writeFileSync(projZip, zipSync({ 'projects.json': strToU8(JSON.stringify(claudeProjects)), 'projects/proj-1/docs/estilo.json': strToU8('{}') }))
    writeFileSync(join(dir, 'memories-000.zip'), zipSync({ 'memories.json': strToU8('[]') }))
    const manifest = join(dir, 'manifest-x.json')
    const files = ['conversations-000.zip', 'projects-000.zip', 'memories-000.zip', 'frames-000.zip'].map((filename, i) => ({ batch_index: i, export_url: 'https://claude.ai/export/x', filename }))
    writeFileSync(manifest, JSON.stringify({ version: '1.0', total_files: 4, data_files: files }))
    // Por el manifiesto (los zips al lado; el que falta se ignora).
    expect(importArchive(manifest, agents)).toMatchObject({ kind: 'claude-ai', conversations: 2, projectsCreated: 2, documents: 1 })
    expect(store.listProjects().some((p) => p.name === 'Mi libro')).toBe(true)
    // Elegidos a la vez, otra vez: no duplica.
    expect(importArchive([convZip, projZip], agents)).toMatchObject({ conversations: 0, skipped: 2 })
    // Un zip que no lleva conversaciones dice cuál elegir; el manifiesto solo, también.
    expect(() => importArchive(join(dir, 'memories-000.zip'), agents)).toThrow(/conversations-000\.zip/)
    const lone = join(root, 'manifest-solo.json')
    writeFileSync(lone, JSON.stringify({ data_files: files }))
    expect(() => importArchive(lone, agents)).toThrow(/misma carpeta que el manifiesto/)
  })
})

describe('Hermes (también Hermes Desktop)', () => {
  function hermesDb(): string {
    const dir = join(home, '.hermes')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'state.db')
    const db = new DatabaseSync(file)
    db.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT, cwd TEXT, started_at REAL, ended_at REAL, parent_session_id TEXT, end_reason TEXT, hidden INTEGER DEFAULT 0);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT, tool_calls TEXT, tool_name TEXT, timestamp REAL NOT NULL, _compressed_summary INTEGER);`)
    const ses = db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const msg = db.prepare('INSERT INTO messages (session_id, role, content, tool_calls, tool_name, timestamp, _compressed_summary) VALUES (?, ?, ?, ?, ?, ?, ?)')
    // Del usuario, en una carpeta, compactada en dos sesiones.
    ses.run('local-a', 'local', 'Identificar proveedor', work, 1_762_000_000, 1_762_000_100, null, 'compression', 0)
    ses.run('local-a2', 'local', null, work, 1_762_000_101, 1_762_000_200, 'local-a', null, 0)
    msg.run('local-a', 'user', '¿Qué proveedor usas?', null, null, 1_762_000_001, null)
    msg.run('local-a', 'assistant', '', '[{"id":"c1","function":{"name":"skill_view"}}]', null, 1_762_000_002, null)
    msg.run('local-a', 'tool', '{"success": true}', null, 'skill_view', 1_762_000_003, null)
    msg.run('local-a', 'assistant', 'Uso el proveedor custom.', null, null, 1_762_000_004, null)
    msg.run('local-a2', 'user', 'Resumen de lo anterior', null, null, 1_762_000_101, 1)
    msg.run('local-a2', 'user', '¿Y cuál es custom?', null, null, 1_762_000_102, null)
    msg.run('local-a2', 'assistant', 'OmniRoute.', null, null, 1_762_000_103, null)
    // Por Telegram, sin carpeta.
    ses.run('tg-1', 'telegram', 'Lista de la compra', null, 1_762_100_000, null, null, null, 0)
    msg.run('tg-1', 'user', 'Apunta leche', null, null, 1_762_100_001, null)
    msg.run('tg-1', 'assistant', 'Apuntada.', null, null, 1_762_100_002, null)
    // Encargo de kywai: no se importa.
    ses.run('one-1', 'oneshot', 'Planificar coordinación', work, 1_762_200_000, null, null, null, 0)
    msg.run('one-1', 'user', 'Eres Hermes, el coordinador de un equipo de agentes de IA que trabajan juntos en el proyecto "x".', null, null, 1_762_200_001, null)
    // Trabajo en la carpeta interna de un proyecto de kywai, y una oculta: tampoco.
    ses.run('int-1', 'oneshot', 'Interna', join(root, 'ws', 'projects', 'proyecto-x'), 1_762_300_000, null, null, null, 0)
    msg.run('int-1', 'user', 'hola', null, null, 1_762_300_001, null)
    ses.run('hid-1', 'local', 'Oculta', work, 1_762_400_000, null, null, null, 1)
    msg.run('hid-1', 'user', 'secreto', null, null, 1_762_400_001, null)
    db.close()
    return file
  }

  it('junta las sesiones compactadas, cuenta las herramientas y deja fuera lo de kywai y lo oculto', () => {
    const convs = readHermesDb(hermesDb(), true)
    expect(convs.map((c) => c.sourceId).sort()).toEqual(['local-a', 'tg-1'])
    const a = convs.find((c) => c.sourceId === 'local-a')!
    expect(a.cwd).toBe(work)
    expect(a.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', '¿Qué proveedor usas?'],
      ['assistant', 'Uso el proveedor custom.'],
      ['user', '¿Y cuál es custom?'],
      ['assistant', 'OmniRoute.']
    ])
    expect(a.turns[1].tools).toEqual({ skill_view: 1 })
    expect(a.updatedAt).toBe(1_762_000_200_000)
  })

  it('sale en «En este equipo» y lo que no tiene carpeta va a un proyecto «Hermes»', () => {
    hermesDb()
    const src = scanImports().sources.find((x) => x.kind === 'hermes')!
    expect(src.folders.map((f) => f.cwd).sort()).toEqual(['', work])
    const r = importLocal(['hermes:local-a', 'hermes:tg-1'], [...agents, { id: 'hermes', name: 'Hermes', provider: 'hermes' } as AgentConfig])
    expect(r).toMatchObject({ conversations: 2, resumable: 0 })
    const hermesProject = store.listProjects().find((p) => p.name === 'Hermes')!
    const conv = listConversations(hermesProject.id).find((c) => c.importedFrom === 'Hermes')!
    openConversation(hermesProject.id, conv.id)
    expect(store.getProject(hermesProject.id).messages.map((m) => m.text)).toEqual(['Apunta leche', 'Apuntada.'])
    expect(store.getProject(hermesProject.id).messages[1].author).toEqual({ type: 'agent', agentId: 'hermes' })
    expect(importLocal(['hermes:local-a'], agents)).toMatchObject({ conversations: 0, skipped: 1 })
  })
})

describe('Hermes Desktop: imágenes y otro equipo', () => {
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
  function desktopDb(image: string): void {
    const dir = join(home, '.hermes')
    mkdirSync(dir, { recursive: true })
    const db = new DatabaseSync(join(dir, 'state.db'))
    db.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT, cwd TEXT, started_at REAL, ended_at REAL, parent_session_id TEXT, end_reason TEXT, hidden INTEGER DEFAULT 0);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT, tool_calls TEXT, tool_name TEXT, timestamp REAL NOT NULL, _compressed_summary INTEGER);`)
    const ses = db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const msg = db.prepare('INSERT INTO messages (session_id, role, content, tool_calls, tool_name, timestamp, _compressed_summary) VALUES (?, ?, ?, ?, ?, ?, ?)')
    ses.run('desk-1', 'desktop', 'Menús de mejora', work, 1_762_000_000, null, null, null, 0)
    msg.run('desk-1', 'user', `quiero que los menús se vean así\n@image:${image}\n[screenshot]`, null, null, 1_762_000_001, null)
    msg.run('desk-1', 'assistant', 'Hecho.', null, null, 1_762_000_002, null)
    // La prueba de «¿responde?» de kywai, en su carpeta temporal.
    ses.run('probe-1', 'oneshot', null, join(root, 'Temp', 'aicw', 'hermes'), 1_762_100_000, null, null, null, 0)
    msg.run('probe-1', 'user', 'Responde SOLO con este JSON, sin texto adicional: {"reply":"ok","tasks":[]}', null, null, 1_762_100_001, null)
    db.close()
  }

  it('la carpeta del sistema o la raíz de un disco no son un proyecto', () => {
    expect(['C:\\WINDOWS\\system32', 'D:\\', '/', 'C:'].map(isSystemDir)).toEqual([true, true, true, true])
    expect(['E:\\Juego', '/Users/yo/proyectos', 'C:\\Users\\yo\\web'].map(isSystemDir)).toEqual([false, false, false])
  })

  it('saca las imágenes pegadas del texto', () => {
    expect(hermesImages('mira esto\n@image:C:\\x\\composer_1.png\n[screenshot]')).toEqual({ text: 'mira esto', images: ['C:\\x\\composer_1.png'] })
    expect(hermesImages('sin nada [screenshot]')).toEqual({ text: 'sin nada [screenshot]', images: [] })
  })

  it('deja fuera las pruebas de kywai y sus carpetas temporales', () => {
    expect(isAutomaticSession(undefined, 'Responde SOLO con este JSON, sin texto adicional: {"reply":"ok"}')).toBe(true)
    expect(isAutomaticSession('C:\\Users\\yo\\AppData\\Local\\Temp\\aicw\\hermes', 'hola')).toBe(true)
    expect(isAutomaticSession('E:\\Juego', 'Responde a este correo de forma amable')).toBe(false)
  })

  it('no confunde rutas de otro equipo con la carpeta desde la que corre kywai', () => {
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(join(root, 'AI Cowork', 'workspace', 'projects', 'revision'))
    try {
      expect(isAutomaticSession('web-personal', 'hola')).toBe(false)
      expect(isAutomaticSession('E:\\Juego', 'hola')).toBe(false)
      expect(isAutomaticSession(join(root, 'ws', 'projects', 'interno'), 'hola')).toBe(true)
      expect(isAutomaticSession('C:\\Users\\yo\\AppData\\Local\\Temp\\aicw\\hermes', 'hola')).toBe(true)
      expect(isAutomaticSession(join(root, 'AI Cowork', 'workspace') + '/../../personal', 'hola')).toBe(false)
    } finally {
      cwd.mockRestore()
    }
  })

  it('importa la conversación con su imagen en los adjuntos', () => {
    const img = join(root, 'composer_1.png')
    writeFileSync(img, PNG)
    desktopDb(img)
    const ids = scanImports().sources.find((x) => x.kind === 'hermes')!.folders.flatMap((f) => f.sessions.map((c) => c.id))
    expect(ids).toEqual(['hermes:desk-1'])
    importLocal(ids, agents)
    const p = store.listProjects().find((x) => x.workDir === work)!
    const conv = listConversations(p.id).find((c) => c.importedFrom === 'Hermes')!
    openConversation(p.id, conv.id)
    const first = store.getProject(p.id).messages[0]
    expect(first.text).toBe('quiero que los menús se vean así')
    expect(first.attachments?.[0]).toMatchObject({ name: 'composer_1.png', mime: 'image/png', size: PNG.length })
    expect(readFileSync(join(store.projectDir(p.id), first.attachments![0].relPath))).toEqual(PNG)
    expect(importedIds(['hermes:desk-1', 'hermes:otra'])).toEqual(['hermes:desk-1'])
  })

  it('desde un PC cliente: se junta con las imágenes dentro y el servidor lo importa sin duplicar', () => {
    const img = join(root, 'composer_2.png')
    writeFileSync(img, PNG)
    desktopDb(img)
    scanImports()
    const bundle = exportLocal(['hermes:desk-1', 'hermes:probe-1'], 'mi-pc')
    expect(bundle.conversations.map((c) => c.conv.sourceId)).toEqual(['desk-1'])
    expect(bundle.conversations[0].conv.turns[0].inlineImages?.[0]).toMatchObject({ name: 'composer_2.png', mime: 'image/png' })
    expect(bundle.conversations[0].conv.turns[0].localImages).toBeUndefined()
    // En el servidor la carpeta del PC no existe: va a un proyecto con su nombre (o al que ya se llame así).
    const web = store.createProject('Web')
    const file = join(root, 'kywai-chats.json')
    writeFileSync(file, JSON.stringify({ ...bundle, conversations: bundle.conversations.map((c) => ({ ...c, conv: { ...c.conv, cwd: 'E:\\Proyectos\\web' } })) }))
    expect(previewArchive([file])).toMatchObject({ kind: 'hermes', conversations: [{ id: 'desk-1', imported: false }] })
    const r = importArchive([file], agents)
    expect(r).toMatchObject({ kind: 'hermes', conversations: 1, projectIds: [web.id], resumable: 0 })
    const conv = listConversations(web.id).find((c) => c.importedFrom === 'Hermes · mi-pc')!
    openConversation(web.id, conv.id)
    expect(store.getProject(web.id).messages[0].attachments?.[0]).toMatchObject({ name: 'composer_2.png', mime: 'image/png' })
    writeFileSync(file, JSON.stringify(bundle))
    expect(importArchive([file], agents)).toMatchObject({ conversations: 0, skipped: 1 })
  })
})

describe('solo lo que empezó el usuario', () => {
  const claudeAt = (cwd: string, id: string, text: string): void => {
    const dir = join(home, '.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'))
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, `${id}.jsonl`),
      jsonl([
        { type: 'user', cwd, sessionId: id, timestamp: '2026-11-01T10:00:00Z', message: { role: 'user', content: text } },
        { type: 'assistant', cwd, timestamp: '2026-11-01T10:00:05Z', message: { role: 'assistant', content: [{ type: 'text', text: 'Vale.' }] } }
      ])
    )
  }
  const desktopIndex = (file: string, o: Record<string, unknown>): void => {
    const config = process.platform === 'darwin'
      ? join(home, 'Library', 'Application Support')
      : process.platform === 'win32' ? process.env.APPDATA! : process.env.XDG_CONFIG_HOME!
    const dir = join(config, 'Claude', 'claude-code-sessions', 'cuenta', 'org')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, file), JSON.stringify(o))
  }
  const listed = (): string[] =>
    scanImports()
      .sources.flatMap((x) => x.folders.flatMap((f) => f.sessions.map((c) => c.id)))
      .sort()

  it('deja fuera los encargos de kywai, el control a distancia, las revisiones automáticas y las pruebas', () => {
    claudeAt(work, 'k1', 'Eres Claude, parte de un equipo de agentes de IA que trabajan juntos en el proyecto "x".')
    claudeAt(work, 'k2', 'Eres Becario (becario de Codex), parte de un equipo de agentes de IA que trabajan juntos.')
    claudeAt(join(root, 'ws', 'aislado', 'abc'), 'k3', 'Comprueba la web')
    claudeAt('/Users/alguien/Library/Application Support/AI Cowork/workspace/projects/borrado-xyz', 'k4', 'Haz la tarea')
    claudeAt(work, 'k5', '<wake reason="mention"><project id="p">hola</project></wake>')
    claudeAt(work, 'k6', 'Responde solo: ok')
    claudeAt(work, 'u1', 'Quiero cambiar el color del botón')
    expect(listed()).toEqual([`claude-code:${SID}`, 'claude-code:u1', `codex:${TID}`])
  })

  it('usa el título y la carpeta de la app Claude, sin las borradas ni las carpetas temporales', () => {
    const scratch = join(root, 'tmp', 'scratch-2026-11-06-5ba214')
    mkdirSync(scratch, { recursive: true })
    claudeAt(scratch, 'd1', 'Hazme un logo')
    desktopIndex('local_a.json', { sessionId: 'local_a', cliSessionId: 'd1', cwd: work, originCwd: work, title: 'Logo de colibrí' })
    claudeAt(scratch, 'd2', 'Una pregunta suelta')
    desktopIndex('local_b.json', { sessionId: 'local_b', cliSessionId: 'd2', cwd: scratch, title: 'Pregunta suelta' })
    claudeAt(work, 'd3', 'Esto lo borré')
    desktopIndex('deleted_c.json', { sessionId: 'local_c', cliSessionId: 'd3', cwd: work, title: 'Borrada' })
    const folders = scanImports().sources.find((x) => x.kind === 'claude-code')!.folders
    const byCwd = Object.fromEntries(folders.map((f) => [f.cwd, f.sessions.map((c) => c.title).sort()]))
    expect(byCwd).toEqual({ [work]: ['Arreglar el login', 'Logo de colibrí'], '': ['Pregunta suelta'] })
    const r = importLocal(['claude-code:d1', 'claude-code:d2'], agents)
    expect(r).toMatchObject({ conversations: 2, resumable: 1 })
    expect(store.listProjects().some((p) => p.name === 'Claude Code')).toBe(true)
  })
})

const PI_ID = '0191a2b3-c4d5-4e6f-8a7b-9c0d1e2f3a4b'

function piSession(cwd: string): string {
  const ts = (n: number): string => `2026-10-05T10:00:${String(n).padStart(2, '0')}.000Z`
  return jsonl([
    { type: 'session', version: 3, id: PI_ID, timestamp: ts(0), cwd },
    { type: 'message', id: 'a1', parentId: null, timestamp: ts(1), message: { role: 'system', content: '', timestamp: 1 } },
    { type: 'message', id: 'a2', parentId: 'a1', timestamp: ts(2), message: { role: 'user', content: 'Crea el README', timestamp: Date.parse(ts(2)) } },
    {
      type: 'message',
      id: 'a3',
      parentId: 'a2',
      timestamp: ts(3),
      message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'pienso' }, { type: 'text', text: 'Miro el proyecto.' }, { type: 'toolCall', id: 't1', name: 'read', arguments: {} }], timestamp: Date.parse(ts(3)) }
    },
    { type: 'message', id: 'a4', parentId: 'a3', timestamp: ts(4), message: { role: 'toolResult', toolCallId: 't1', toolName: 'read', content: [{ type: 'text', text: 'archivo' }], timestamp: Date.parse(ts(4)) } },
    // Una rama que se dejó: el usuario volvió atrás y siguió por otro lado.
    { type: 'message', id: 'b1', parentId: 'a3', timestamp: ts(5), message: { role: 'user', content: 'Mejor un CHANGELOG', timestamp: Date.parse(ts(5)) } },
    { type: 'message', id: 'b2', parentId: 'a4', timestamp: ts(6), message: { role: 'user', content: [{ type: 'text', text: 'Sigue con el README' }, { type: 'image', data: 'x' }], timestamp: Date.parse(ts(6)) } },
    { type: 'message', id: 'b3', parentId: 'b2', timestamp: ts(7), message: { role: 'assistant', content: [{ type: 'text', text: 'Hecho.' }], timestamp: Date.parse(ts(7)) } },
    { type: 'compaction', id: 'c1', parentId: 'b3', timestamp: ts(8), summary: 'resumen', firstKeptEntryId: 'a2', tokensBefore: 10 }
  ]) + '{"type":"message","id":"zz'
}

describe('Pi', () => {
  it('sigue la rama activa, sin lo interno ni los resultados de herramientas', () => {
    const c = parsePi(piSession(work))
    expect(c).toMatchObject({ sourceId: PI_ID, cwd: work, title: 'Crea el README' })
    expect(c.turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'Crea el README'],
      ['assistant', 'Miro el proyecto.'],
      ['user', 'Sigue con el README'],
      ['assistant', 'Hecho.']
    ])
    expect(c.turns[1].tools).toEqual({ read: 1 })
  })

  it('una sesión de la primera versión (sin id ni parentId) se lee en orden', () => {
    const c = parsePi(
      jsonl([
        { type: 'session', id: PI_ID, timestamp: '2026-10-05T10:00:00.000Z', cwd: work },
        { type: 'message', message: { role: 'user', content: 'Hola', timestamp: 1_760_000_000_000 } },
        { type: 'message', message: { role: 'assistant', content: [{ type: 'text', text: 'Buenas' }], timestamp: 1_760_000_001_000 } }
      ])
    )
    expect(c.turns.map((t) => t.text)).toEqual(['Hola', 'Buenas'])
  })

  it('sale en «En este equipo», se importa como conversación para leer y no se duplica', () => {
    const dir = join(home, '.pi', 'agent', 'sessions', '--obras-web--')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `2026-10-05T10-00-00-000Z_${PI_ID}.jsonl`), piSession(work))
    const src = scanImports().sources.find((x) => x.kind === 'pi')!
    expect(src.label).toBe('Pi')
    expect(src.folders[0]).toMatchObject({ cwd: work, name: 'web' })
    expect(src.folders[0].sessions.map((x) => x.id)).toEqual([`pi:${PI_ID}`])
    const r = importLocal([`pi:${PI_ID}`], agents)
    expect(r).toMatchObject({ kind: 'pi', conversations: 1, resumable: 0 })
    const [projectId] = r.projectIds
    expect(store.getProject(projectId).project.workDir).toBe(work)
    const conv = listConversations(projectId).find((c) => c.importedFrom === 'Pi')!
    openConversation(projectId, conv.id)
    expect(store.getProject(projectId).messages.map((m) => m.text)).toEqual(['Crea el README', 'Miro el proyecto.', 'Sigue con el README', 'Hecho.'])
    expect(store.getProject(projectId).messages[1]).toMatchObject({ author: { type: 'agent', agentId: 'Pi' }, importedFrom: 'Pi' })
    expect(importLocal([`pi:${PI_ID}`], agents)).toMatchObject({ conversations: 0, skipped: 1 })
  })
})

describe('OpenCode', () => {
  function opencodeDb(): string {
    const dir = join(home, '.local', 'share', 'opencode')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'opencode.db')
    const db = new DatabaseSync(file)
    db.exec('CREATE TABLE session (id TEXT PRIMARY KEY, project_id TEXT, parent_id TEXT, directory TEXT, title TEXT, time_created INTEGER, time_updated INTEGER)')
    db.exec('CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT)')
    db.exec('CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT)')
    const ses = db.prepare('INSERT INTO session VALUES (?, ?, ?, ?, ?, ?, ?)')
    ses.run('ses_1', 'p', null, work, 'Arreglar el login', 1_762_000_000_000, 1_762_000_100_000)
    ses.run('ses_2', 'p', 'ses_1', work, 'Sub-agente (@explore subagent)', 1_762_000_010_000, 1_762_000_020_000)
    ses.run('ses_3', 'p', null, work, 'New session - 2026-11-02T10:00:00.000Z', 1_762_100_000_000, 1_762_100_050_000)
    const msg = db.prepare('INSERT INTO message VALUES (?, ?, ?, ?, ?)')
    const part = db.prepare('INSERT INTO part VALUES (?, ?, ?, ?, ?, ?)')
    const add = (sid: string, mid: string, at: number, role: string, parts: unknown[]): void => {
      msg.run(mid, sid, at, at, JSON.stringify({ role, time: { created: at } }))
      parts.forEach((p, i) => part.run(`${mid}_p${i}`, mid, sid, at, at, JSON.stringify(p)))
    }
    add('ses_1', 'msg_1', 1_762_000_001_000, 'user', [{ type: 'text', text: 'El login falla' }, { type: 'text', text: 'contexto interno', synthetic: true }])
    add('ses_1', 'msg_2', 1_762_000_002_000, 'assistant', [{ type: 'reasoning', text: 'pienso' }, { type: 'tool', tool: 'read', state: {} }, { type: 'text', text: 'Lo miro.' }, { type: 'tool', tool: 'edit', state: {} }])
    add('ses_1', 'msg_3', 1_762_000_003_000, 'assistant', [{ type: 'text', text: 'Arreglado.' }])
    add('ses_2', 'msg_4', 1_762_000_011_000, 'user', [{ type: 'text', text: 'busca algo' }])
    add('ses_3', 'msg_5', 1_762_100_001_000, 'user', [{ type: 'text', text: 'Explícame este proyecto' }])
    db.close()
    return file
  }

  it('lee la base: sin sub-agentes, sin lo sintético y con el título de la primera pregunta si no tiene uno', () => {
    const convs = readOpencodeDb(opencodeDb(), true)
    expect(convs.map((c) => c.sourceId)).toEqual(['ses_1', 'ses_3'])
    expect(convs[0]).toMatchObject({ title: 'Arreglar el login', cwd: work })
    expect(convs[0].turns.map((t) => [t.role, t.text])).toEqual([
      ['user', 'El login falla'],
      ['assistant', 'Lo miro.\n\nArreglado.']
    ])
    expect(convs[0].turns[1].tools).toEqual({ read: 1, edit: 1 })
    expect(convs[1].title).toBe('Explícame este proyecto')
  })

  it('una base sin esas tablas (otra generación) no da conversaciones ni errores', () => {
    const dir = join(home, '.local', 'share', 'opencode')
    mkdirSync(dir, { recursive: true })
    const db = new DatabaseSync(join(dir, 'opencode.db'))
    db.exec('CREATE TABLE session_v2 (id TEXT)')
    db.close()
    expect(readOpencodeDb(join(dir, 'opencode.db'), true)).toEqual([])
    expect(scanImports().sources.find((x) => x.kind === 'opencode')!.folders).toEqual([])
  })

  it('lee también los archivos JSON antiguos', () => {
    const st = join(home, '.local', 'share', 'opencode', 'storage')
    mkdirSync(join(st, 'session', 'proj1'), { recursive: true })
    mkdirSync(join(st, 'message', 'ses_old'), { recursive: true })
    mkdirSync(join(st, 'part', 'msg_o1'), { recursive: true })
    mkdirSync(join(st, 'part', 'msg_o2'), { recursive: true })
    writeFileSync(join(st, 'session', 'proj1', 'ses_old.json'), JSON.stringify({ id: 'ses_old', directory: work, title: 'Vieja', time: { created: 1_761_000_000_000, updated: 1_761_000_050_000 } }))
    writeFileSync(join(st, 'session', 'proj1', 'ses_child.json'), JSON.stringify({ id: 'ses_child', parentID: 'ses_old', directory: work, title: 'hija', time: { created: 1 } }))
    writeFileSync(join(st, 'message', 'ses_old', 'msg_o1.json'), JSON.stringify({ id: 'msg_o1', role: 'user', time: { created: 1_761_000_001_000 } }))
    writeFileSync(join(st, 'message', 'ses_old', 'msg_o2.json'), JSON.stringify({ id: 'msg_o2', role: 'assistant', time: { created: 1_761_000_002_000 } }))
    writeFileSync(join(st, 'part', 'msg_o1', 'prt_1.json'), JSON.stringify({ type: 'text', text: 'Hola OpenCode' }))
    writeFileSync(join(st, 'part', 'msg_o2', 'prt_1.json'), JSON.stringify({ type: 'text', text: 'Hola.' }))
    const c = readOpencodeSessionFile(join(st, 'session', 'proj1', 'ses_old.json'), true)!
    expect(c.turns.map((t) => t.text)).toEqual(['Hola OpenCode', 'Hola.'])
    expect(readOpencodeSessionFile(join(st, 'session', 'proj1', 'ses_child.json'), true)).toBeNull()
    expect(scanImports().sources.find((x) => x.kind === 'opencode')!.folders[0].sessions.map((x) => x.id)).toEqual(['opencode:ses_old'])
  })

  it('sale en «En este equipo» y se importa a un proyecto con esa carpeta sin duplicar', () => {
    opencodeDb()
    const src = scanImports().sources.find((x) => x.kind === 'opencode')!
    expect(src.label).toBe('OpenCode')
    expect(src.folders[0].sessions.map((x) => x.id).sort()).toEqual(['opencode:ses_1', 'opencode:ses_3'])
    const r = importLocal(['opencode:ses_1'], agents)
    expect(r).toMatchObject({ kind: 'opencode', conversations: 1, resumable: 0 })
    const [projectId] = r.projectIds
    const conv = listConversations(projectId).find((c) => c.importedFrom === 'OpenCode')!
    openConversation(projectId, conv.id)
    expect(store.getProject(projectId).messages.map((m) => m.text)).toEqual(['El login falla', 'Lo miro.\n\nArreglado.'])
    expect(importLocal(['opencode:ses_1'], agents)).toMatchObject({ conversations: 0, skipped: 1 })
  })

  it('desde un PC cliente viaja en el paquete y el servidor lo importa', () => {
    opencodeDb()
    scanImports()
    const bundle = exportLocal(['opencode:ses_1'], 'portatil')
    expect(bundle.conversations.map((c) => c.kind)).toEqual(['opencode'])
    expect(JSON.stringify(bundle)).not.toContain('contexto interno')
  })
})
