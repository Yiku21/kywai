// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EstadoDirectas } from '@shared/appsDirectas'
import type { ConnectorsState } from '@shared/connectors'
import { actInbox, initInbox, listInbox } from './inbox'
import { __clearAppAsksForChecks, appNeed, appsChanged, askApp, connectAskedApp, createAppSource, onAppAskChange, setAppSource, type AppCard } from './pedirApp'

const app = (slug: string, name: string) => ({ slug, name, logo: null })
let direct: EstadoDirectas
let portal: ConnectorsState
let cloud = false
const calls: string[] = []
const cards: { state: string; card: AppCard }[] = []

const source = () =>
  createAppSource({
    cloud: () => cloud,
    directas: {
      estado: () => direct,
      conectar: async (slug) => {
        calls.push(`directa:${slug}`)
        direct = { ...direct, error: null, waiting: { slug, url: `https://${slug}.test/entrar` } }
        return { url: `https://${slug}.test/entrar` }
      },
      permitir: async (slug, act) => {
        calls.push(`permitir:${slug}:${act}`)
        direct = { ...direct, connected: direct.connected.map((c) => (c.slug === slug ? { ...c, canAct: act } : c)) }
      }
    },
    connectors: {
      list: async () => portal,
      connect: async (slug) => (calls.push(`composio:${slug}`), { url: 'https://connect.composio.dev/x' }),
      permission: async (slug, act) => void calls.push(`permiso:${slug}:${act}`)
    }
  })
const conectada = (slug: string, canAct = false): void => void (direct = { ...direct, waiting: null, connected: [{ slug, status: 'active', canAct, tools: 3 }] })
const ok = (over: Partial<Extract<ConnectorsState, { status: 'ok' }>> = {}): ConnectorsState => ({ status: 'ok', connected: [], results: [], more: 0, count: 0, used: 0, limit: 0, extra: 0, cloud: false, ...over })
const ask = { projectId: 'p1', app: 'notion', why: 'leer la página de precios', act: false, agentName: 'Codex', agentId: 'codex', runId: 'r1', taskId: 't1', taskTitle: 'Precios' }
const item = () => listInbox().find((i) => !i.resolvedAt)!
const tick = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  initInbox(mkdtempSync(join(tmpdir(), 'pedir-app-')))
  direct = { connected: [], waiting: null, error: null, redirect: '' }
  portal = { status: 'none' }
  cloud = false
  calls.length = 0
  cards.length = 0
  setAppSource(source())
  onAppAskChange((card, _id, state) => void cards.push({ state, card: { ...card } }))
})
afterEach(() => {
  __clearAppAsksForChecks()
  vi.useRealTimers()
})

describe('qué app y por dónde', () => {
  it('directa si es de un clic; si no, Composio; si hace falta más, Conectores', async () => {
    portal = ok({ results: [app('gmail', 'Gmail'), app('googledrive', 'Google Drive'), app('calendly', 'Calendly')] })
    const s = source()
    expect(await s.find('Notion')).toMatchObject({ via: 'directa', slug: 'notion' })
    expect(await s.find('Jira')).toMatchObject({ via: 'directa', slug: 'atlassian' })
    expect(await s.find('google drive')).toMatchObject({ via: 'composio', slug: 'googledrive' })
    expect(await s.find('Gmail')).toMatchObject({ via: 'composio', slug: 'gmail' })
    // Calendly solo deja volver a una dirección https: directa en la nube, Composio en un equipo propio.
    expect(await s.find('Calendly')).toMatchObject({ via: 'composio' })
    cloud = true
    expect(await s.find('Calendly')).toMatchObject({ via: 'directa' })
    // Un nombre a medias no conecta otra cosa.
    expect(await s.find('Drive')).toBeNull()
    portal = { status: 'none' }
    expect(await s.find('Gmail')).toMatchObject({ via: 'ajustes', name: 'Gmail' })
  })

  it('la que ya está conectada por Composio vale, aunque haya vía directa', async () => {
    portal = ok({ connected: [{ ...app('notion', 'Notion'), status: 'active', canAct: false }] })
    expect(await askApp(ask)).toBe('connected')
    expect(cards).toHaveLength(0)
  })
})

describe('el botón del chat', () => {
  it('conecta y la tarea sigue sola; otro agente que la pide espera al mismo botón', async () => {
    const a = askApp(ask)
    const b = askApp({ ...ask, agentName: 'Gemini', taskId: 't2' })
    await tick()
    expect(cards.map((c) => c.state)).toEqual(['pending'])
    // La página se crea al pulsar, no antes: caduca.
    expect(calls).toEqual([])
    const id = item().id
    expect(await connectAskedApp(id, false)).toBe('https://notion.test/entrar')
    conectada('notion')
    await vi.advanceTimersByTimeAsync(2100)
    expect(await a).toBe('connected')
    expect(await b).toBe('connected')
    expect(cards.at(-1)!.state).toBe('connected')
    expect(listInbox().find((i) => i.id === id)!.resolvedAt).toBeTruthy()
    await expect(connectAskedApp(id, false)).rejects.toThrow(/Conectores/)
  })

  it('si no da permiso lo dice y se puede volver a pulsar', async () => {
    void askApp(ask)
    await tick()
    await connectAskedApp(item().id, false)
    direct = { ...direct, waiting: null, error: 'No se dio permiso' }
    await vi.advanceTimersByTimeAsync(2100)
    expect(cards.at(-1)).toMatchObject({ state: 'pending', card: { error: 'No se dio permiso' } })
    await connectAskedApp(item().id, false)
    expect(cards.at(-1)!.card.error).toBeUndefined()
    expect(calls).toEqual(['directa:notion', 'directa:notion'])
  })

  it('solo deja crear y enviar si la persona lo pulsó', async () => {
    const yes = askApp({ ...ask, act: true })
    await tick()
    await connectAskedApp(item().id, true)
    conectada('notion')
    await vi.advanceTimersByTimeAsync(2100)
    expect(await yes).toBe('connected')
    expect(calls).toContain('permitir:notion:true')

    direct = { ...direct, connected: [] }
    calls.length = 0
    const no = askApp({ ...ask, act: true })
    await tick()
    await connectAskedApp(item().id, false)
    conectada('notion')
    await vi.advanceTimersByTimeAsync(2100)
    expect(await no).toBe('readonly')
    expect(calls).toEqual(['directa:notion'])
  })

  it('ya conectada en «Solo leer»: pide solo el permiso, sin abrir ninguna página', async () => {
    conectada('notion')
    const a = askApp({ ...ask, act: true })
    await tick()
    expect(cards[0].card.app.connected).toBe(true)
    expect(await connectAskedApp(item().id, true)).toBeNull()
    expect(await a).toBe('connected')
    expect(calls).toEqual(['permitir:notion:true'])
  })

  it('si la conecta desde Ajustes, también sigue; sin decir si puede enviar, se le pregunta', async () => {
    const a = askApp({ ...ask, act: true })
    await tick()
    conectada('notion')
    await appsChanged('directa')
    expect(cards.at(-1)).toMatchObject({ state: 'pending', card: { app: { connected: true } } })
    conectada('notion', true)
    await appsChanged('directa')
    expect(await a).toBe('connected')
  })

  it('«Ahora no» y una app que kywai no sabe conectar', async () => {
    const a = askApp(ask)
    await tick()
    await actInbox(item().id, 'app-decline')
    expect(await a).toBe('declined')
    portal = ok()
    expect(await askApp({ ...ask, app: 'Mi ERP casero' })).toBe('unknown')
  })

  it('por Composio, el aviso del móvil lleva el enlace y se mira sin pulsar en el chat', async () => {
    portal = ok({ results: [app('googledrive', 'Google Drive')] })
    const a = askApp({ ...ask, app: 'Google Drive' })
    await tick()
    expect(item().actions[0]).toMatchObject({ id: 'app-link', url: 'https://connect.composio.dev/x' })
    portal = ok({ connected: [{ ...app('googledrive', 'Google Drive'), status: 'active', canAct: false }] })
    await vi.advanceTimersByTimeAsync(4100)
    expect(await a).toBe('connected')
  })
})

describe('«CONECTAR: …» al final de la respuesta', () => {
  it('lee la app, para qué y si necesita escribir', () => {
    expect(appNeed('Hice la mitad.\n\nCONECTAR: Google Drive — leer el contrato')).toEqual({ app: 'Google Drive', why: 'leer el contrato', act: false })
    expect(appNeed('**CONECTAR: Notion (escribir) - crear la página**')).toEqual({ app: 'Notion', why: 'crear la página', act: true })
    expect(appNeed('CONECTAR: «Linear».')).toEqual({ app: 'Linear', why: '', act: false })
    expect(appNeed('Hay que conectar: el cable rojo al azul')).toBeNull()
    expect(appNeed('Todo listo.')).toBeNull()
  })
})
