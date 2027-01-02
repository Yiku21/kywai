import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import type { Artifact, ChatMessage } from '@shared/types'
import { liveInstructions, liveTools, pickReadable, READ_MAX, READ_TOOL, readableText } from '@shared/liveVoice'
import { htmlText, liveRead, officeText, readables } from './liveRead'

const agent = (id: string, text: string, at: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  projectId: 'p',
  author: { type: 'agent', agentId: id.startsWith('c') ? 'claude' : 'codex' } as ChatMessage['author'],
  text,
  createdAt: at,
  ...extra
})
const names = (id: string): string | undefined => ({ claude: 'Claude', codex: 'Codex' })[id]

// La conversación de Noa (18 nov): pidió el borrador de Claude «con detalle» y la voz contestaba de memoria.
const BORRADOR = [
  '# Revisión de las ramas de Luis',
  '- 732: pasa las pruebas; falta quitar el console.log de api.ts.',
  '- 720: pasa; renombrar la variable tmp en el formulario.',
  '- 733: pasa; añadir la prueba del caso vacío.',
  'Antes del merge a main: rebase de la pila sobre main antes del miércoles 18 a las 12:00.'
].join('\n')

describe('leer_del_chat: la voz abre de verdad lo que le piden', () => {
  let dir = ''
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

  it('la herramienta existe y las instrucciones obligan a usarla en vez de contestar de memoria', () => {
    const tools = (liveTools()[0] as { functionDeclarations: { name: string }[] }).functionDeclarations.map((t) => t.name)
    expect(tools).toContain(READ_TOOL)
    const text = liveInstructions({ lang: 'es' })
    expect(text).toContain(READ_TOOL)
    expect(text).toMatch(/Nunca prometas sin hacerlo/)
    expect(text).toMatch(/igual de capaz que escribir en el chat/)
  })

  it('elige el mensaje que encaja con lo que se pide, y si no hay palabras, lo último', () => {
    const items = readables(
      [
        { id: 'u1', projectId: 'p', author: { type: 'user' }, text: 'revisa las ramas de Luis', createdAt: 1 } as ChatMessage,
        agent('c1', BORRADOR, 2, { work: { taskId: 't', title: 'Borrador: revisión de las ramas de Luis', status: 'done', steps: [] } }),
        agent('x1', 'He actualizado el README.', 3)
      ],
      [],
      names
    )
    expect(items.map((i) => i.id)).toEqual(['c1', 'x1']) // lo tuyo no se «lee»
    expect(pickReadable(items, 'el borrador que preparó Claude')?.item.id).toBe('c1')
    expect(pickReadable(items, 'las ramas de Luis')?.item.id).toBe('c1')
    expect(pickReadable(items, 'lo último')?.item.id).toBe('x1')
  })

  it('«¿qué dice el B2?» abre el informe que lo lleva, aunque esté lejos del principio y haya otros más nuevos', () => {
    const items = readables([agent('inf', `${'Introducción. '.repeat(400)}\n- B2 (grave): falta el permiso`, 1), agent('n1', 'He mirado el PR.', 2), agent('n2', 'Listo el B21.', 3)], [], names)
    expect(pickReadable(items, 'qué dice el B2')?.item.id).toBe('inf')
    expect(pickReadable(items, 'el b 2')?.item.id).toBe('inf')
  })

  it('lee el mensaje entero (no 300 letras) y avisa si se cortó', async () => {
    const msgs = [agent('c1', BORRADOR, 2), agent('x1', 'Hola', 3)]
    const r = await liveRead(msgs, [], 'el borrador de Claude', { resolve: () => null, redact: (t) => t, agentName: names })
    expect(r.tipo).toBe('mensaje')
    expect(r.titulo).toMatch(/^Claude: /)
    expect(r.texto).toContain('rebase de la pila sobre main')
    expect(r.texto).toContain('733')
    expect(r.cortado).toBeUndefined()
    const long = readableText('a'.repeat(READ_MAX + 50))
    expect(long.cortado).toBe(true)
    expect(long.texto.length).toBe(READ_MAX + 1)
  })

  it('abre archivos entregados: Markdown, HTML y Word, y tapa secretos', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kywai-leer-'))
    writeFileSync(join(dir, 'borrador.md'), `${BORRADOR}\nclave: sk-SECRETO`)
    writeFileSync(join(dir, 'informe.html'), '<html><style>p{}</style><body><h1>Informe</h1><p>Todo &amp; bien</p></body></html>')
    const docx = zipSync({ 'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>Primer punto</w:t></w:r></w:p><w:p><w:r><w:t>Segundo punto</w:t></w:r></w:p></w:body></w:document>') })
    writeFileSync(join(dir, 'notas.docx'), docx)
    const art = (name: string, at: number): Artifact => ({ id: name, projectId: 'p', name, relPath: name, kind: 'other', size: 1, createdAt: at, agentId: 'claude' })
    const deps = { resolve: (rel: string) => join(dir, rel), redact: (t: string) => t.replace(/sk-\w+/g, '••••'), agentName: names }
    const arts = [art('borrador.md', 1), art('informe.html', 2), art('notas.docx', 3)]
    const md = await liveRead([], arts, 'léeme el borrador', deps)
    expect(md).toMatchObject({ tipo: 'archivo', titulo: 'borrador.md (de Claude)' })
    expect(md.texto).toContain('720')
    expect(md.texto).not.toContain('SECRETO')
    expect((await liveRead([], arts, 'el informe', deps)).texto).toBe('Informe\nTodo & bien')
    expect((await liveRead([], arts, 'el documento de notas', deps)).texto).toBe('Primer punto\nSegundo punto')
    expect(officeText(docx, 'docx')).toBe('Primer punto\nSegundo punto')
    expect(htmlText('<p>a</p><p>b</p>')).toBe('a\nb')
  })

  it('si no hay nada o no se puede leer, lo dice (para que la voz no se lo invente)', async () => {
    const deps = { resolve: () => null, redact: (t: string) => t, agentName: names }
    await expect(liveRead([], [], 'el borrador', deps)).rejects.toThrow(/no hay nada del equipo que leer/)
    const pdf: Artifact = { id: 'a', projectId: 'p', name: 'x.pdf', relPath: 'x.pdf', kind: 'other', size: 1, createdAt: 1 }
    await expect(liveRead([], [pdf], 'x.pdf', deps)).rejects.toThrow(/No encuentro el archivo/)
  })
})

describe('sesión real (19 dic 2026): la voz lee las tarjetas y los documentos largos por partes', () => {
  it('un mensaje con tarjeta de preguntas se lee con sus preguntas', async () => {
    const m = agent('c9', 'Te dejo 4 preguntas para decidir lo que bloquea el arranque.', 5, {
      questions: { items: [{ question: '¿Dónde construimos el CRM?', options: [{ label: 'Dentro del dashboard actual', recommended: true }, { label: 'Servicio nuevo' }] }] }
    } as Partial<ChatMessage>)
    const r = await liveRead([m], [], 'las preguntas de Claude', { resolve: () => null, redact: (t) => t, agentName: names })
    expect(r.texto).toContain('¿Dónde construimos el CRM?')
    expect(r.texto).toContain('Dentro del dashboard actual (recomendada)')
    expect(r.texto).toContain('Aún sin contestar')
    expect(r.titulo).toContain('con preguntas')
  })
  it('en un documento largo empieza donde está lo que busca y sigue desde «siguiente»', () => {
    const doc = `${'relleno del plan. '.repeat(1200)}\n## D6 Traspaso a un humano\n¿Cómo pasa la IA la llamada a una persona?\n${'más texto. '.repeat(2000)}`
    const first = readableText(doc)
    expect(first.cortado).toBe(true)
    expect(first.texto).not.toContain('D6 Traspaso')
    const found = readableText(doc, { buscar: 'd6' })
    expect(found.texto.startsWith('…## D6 Traspaso')).toBe(true)
    const next = readableText(doc, { desde: first.siguiente })
    expect(next.texto).toContain('D6 Traspaso')
    expect(READ_MAX).toBeGreaterThan(1000)
  })
})
