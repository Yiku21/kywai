// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage } from '@shared/types'
import * as store from './projects'
import { initAgentSessions } from './agentSessions'
import { historyDocuments, searchHistory } from './conversations'

let dir = ''
vi.mock('./config', () => ({ getConfig: () => ({ workspaceRoot: dir }) }))
vi.mock('./voice', () => ({ ensureUv: async () => undefined }))
const { WORKER_PACKAGES, searchForAgent, semanticAllowed, withSemantic } = await import('./semanticSearch')

let n = 0
function msg(projectId: string, text: string, user = true): ChatMessage {
  n++
  return { id: `m${n}`, projectId, author: user ? { type: 'user' } : { type: 'agent', agentId: 'claude' }, text, createdAt: Date.now() + n }
}

function seed(): string {
  const p = store.createProject('Tienda')
  const st = store.getProject(p.id)
  st.messages.push(
    msg(p.id, 'Hemos decidido usar Stripe en modo prueba para cobrar las suscripciones'),
    msg(p.id, 'El robot del espacio 3D se queda atascado en la puerta', false),
    msg(p.id, 'La factura del servidor de la nube sube a 20 euros al mes'),
    msg(p.id, 'El login con Google falla en Safari', false),
    msg(p.id, 'ok', true)
  )
  return p.id
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sig-'))
  store.initProjects(dir)
  initAgentSessions(dir)
})

describe('búsqueda por significado', () => {
  it('los trozos del historial son los mensajes con texto, del más nuevo al más viejo', () => {
    const id = seed()
    const docs = historyDocuments({ projectId: id })
    expect(docs.map((d) => d.text)).toEqual([
      'El login con Google falla en Safari',
      'La factura del servidor de la nube sube a 20 euros al mes',
      'El robot del espacio 3D se queda atascado en la puerta',
      'Hemos decidido usar Stripe en modo prueba para cobrar las suscripciones'
    ])
    expect(docs[0].hit.messageId).toBeTruthy()
    expect(historyDocuments({ projectId: id, author: 'user' })).toHaveLength(2)
    expect(historyDocuments({ projectId: id, author: 'agents' })).toHaveLength(2)
  })

  it('con bastantes coincidencias exactas, o una frase entre comillas, deja lo exacto tal cual', async () => {
    seed()
    const many = { hits: [], total: 9 }
    expect(await withSemantic('cómo cobramos', {}, many)).toBe(many)
    const none = { hits: [], total: 0 }
    expect(await withSemantic('"cómo cobramos"', {}, none)).toBe(none)
  })

  describe('sin el modelo (KYWAI_SEMANTIC=0, o la nube)', () => {
    beforeEach(() => void (process.env.KYWAI_SEMANTIC = '0'))
    afterEach(() => void delete process.env.KYWAI_SEMANTIC)

    it('encuentra las mismas palabras en otra forma, sin nota', async () => {
      const id = seed()
      const q = '¿cómo cobramos la suscripción?'
      const exact = searchHistory(q, { projectId: id })
      expect(exact.total).toBe(0)
      const r = await withSemantic(q, { projectId: id }, exact)
      expect(r.hits[0]).toMatchObject({ semantic: true, kind: 'conversation' })
      expect(r.hits[0].snippet).toContain('cobrar las suscripciones')
      expect(r.note).toBeUndefined()
      expect((await withSemantic('¿qué tal los volcanes?', { projectId: id }, exact)).hits).toEqual([])
    })

    it('encuentra lo que está al final de un mensaje largo y enseña ese trozo', async () => {
      const id = seed()
      const relleno = 'Repaso de la semana con cosas que no vienen al caso. '.repeat(60)
      store.getProject(id).messages.push(msg(id, `${relleno}\nEl vagón del tren quedó pintado de verde.`, false))
      const r = await withSemantic('¿de qué color pintamos los vagones?', { projectId: id }, { hits: [], total: 0 })
      expect(r.hits[0].snippet).toContain('vagón del tren')
    })

    it('para un agente: por relevancia, con el trozo entero, y entre comillas solo tal cual', async () => {
      const id = seed()
      const r = await searchForAgent('factura de los servidores', { projectId: id, limit: 3 })
      expect(r.found[0].text).toBe('La factura del servidor de la nube sube a 20 euros al mes')
      expect((await searchForAgent('"login con google"', { projectId: id, limit: 3 })).found.map((f) => f.text)).toEqual(['El login con Google falla en Safari'])
      expect((await searchForAgent('"google con login"', { projectId: id, limit: 3 })).found).toEqual([])
      expect((await searchForAgent('factura', { projectId: id, limit: 3, author: 'agents' })).found).toEqual([])
    })
  })

  it('las librerías del proceso no saltan de versión mayor (una lo hizo y dejó la búsqueda apagada sin avisar)', () => {
    for (const p of WORKER_PACKAGES) expect(p).toMatch(/^[\w-]+<\d+$/)
  })

  it('si el proceso no arranca, lo dice y sigue saliendo lo parecido por palabras', async () => {
    const id = seed()
    process.env.KYWAI_SEMANTIC = '1'
    const path = process.env.PATH
    process.env.PATH = dir // sin uv
    try {
      const ask = () => withSemantic('¿cómo cobramos la suscripción?', { projectId: id }, { hits: [], total: 0 })
      expect((await ask()).note).toContain('Preparando')
      await vi.waitFor(async () => expect((await ask()).noteStays).toBe(true), 5000)
      const r = await ask()
      expect(r.note).toContain('no ha arrancado')
      expect(r.hits[0].snippet).toContain('cobrar las suscripciones')
    } finally {
      process.env.PATH = path
      delete process.env.KYWAI_SEMANTIC
    }
  })

  it('con poca memoria (la nube) no se usa, salvo KYWAI_SEMANTIC=1', () => {
    const gb = (n: number) => () => n * 1024 ** 3
    expect(semanticAllowed({}, gb(16))).toBe(true)
    expect(semanticAllowed({}, gb(2))).toBe(false)
    expect(semanticAllowed({ KYWAI_SEMANTIC: '1' }, gb(2))).toBe(true)
    expect(semanticAllowed({ KYWAI_SEMANTIC: '0' }, gb(16))).toBe(false)
  })

  // Con el modelo de verdad (baja ~135 MB): KYWAI_TEST_SEMANTIC=1 npx vitest run src/main/semanticSearch.test.ts
  it.runIf(process.env.KYWAI_TEST_SEMANTIC === '1')('encuentra por significado lo que no lleva las palabras', async () => {
    const id = seed()
    process.env.KYWAI_SEMANTIC = '1'
    const q = 'error al iniciar sesión'
    const exact = searchHistory(q, { projectId: id })
    expect(exact.total).toBe(0)
    let r = await withSemantic(q, { projectId: id }, exact)
    for (let i = 0; i < 60 && r.note; i++) {
      await new Promise((res) => setTimeout(res, 3000))
      r = await withSemantic(q, { projectId: id }, exact)
    }
    expect(r.note).toBeUndefined()
    expect(r.hits[0]?.semantic).toBe(true)
    expect(r.hits[0]?.snippet).toContain('login con Google')
    expect(r.hits.some((h) => h.snippet.includes('robot'))).toBe(false)
  }, 300_000)
})
