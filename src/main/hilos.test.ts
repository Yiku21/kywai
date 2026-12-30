// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatMessage, SendMessageInput } from '@shared/types'

const cfg = vi.hoisted(() => ({ hilos: true, agents: [{ id: 'claude', name: 'Claude' }] as Array<{ id: string; name: string }> }))
vi.mock('./config', async (orig) => ({ ...(await orig<typeof import('./config')>()), getConfig: () => cfg }))

import * as store from './projects'
import { initAgentSessions } from './agentSessions'
import { conversationView, currentConversationId, hiloInfoOf, inConversation, listConversations } from './conversations'
import { AWAY_MS, collectAttached, dropHiloAsks, firstSentences, hiloAskAnswered, hilosForCoordinator, whileAwayLines, hilosPlanLines, noticeHiloDone, openHilo, resolveHilo, sendToHilo, hiloBaseline, startProposedHilos } from './hilos'

let dir = ''
let n = 0
const msg = (projectId: string, text: string, user = true): ChatMessage => {
  n++
  return { id: `msg-${String(n).padStart(4, '0')}-abcdef`, projectId, author: user ? { type: 'user' } : { type: 'agent', agentId: 'claude' }, text, createdAt: 1000 + n }
}

beforeEach(() => {
  cfg.hilos = true
  dir = mkdtempSync(join(tmpdir(), 'hilos-'))
  store.initProjects(dir)
  initAgentSessions(dir)
})
afterEach(() => {
  store.flushAll()
  rmSync(dir, { recursive: true, force: true })
})

/** Un `send` falso que apunta en qué conversación se escribe y qué se manda. */
function fakeSend(projectId: string): { send: (i: SendMessageInput) => Promise<{ runId: string }>; calls: Array<{ cid: string; input: SendMessageInput }> } {
  const calls: Array<{ cid: string; input: SendMessageInput }> = []
  return {
    calls,
    send: async (input) => {
      calls.push({ cid: currentConversationId(projectId), input })
      return { runId: `run-${calls.length}` }
    }
  }
}

describe('abrir un hilo', () => {
  it('crea su conversación sin abrirla y le manda el encargo con los mensajes elegidos, tal cual', async () => {
    const p = store.createProject('Tienda')
    const st = store.getProject(p.id)
    const a = msg(p.id, 'El botón de exportar no hace nada en Safari')
    const b = msg(p.id, 'Vale, lo miro', false)
    const c = msg(p.id, 'Y sube el precio del plan Pro')
    st.messages.push(a, b, c)
    const main = currentConversationId(p.id)
    const { send, calls } = fakeSend(p.id)

    const r = await openHilo({ projectId: p.id, title: 'Arreglar el botón de exportar.', brief: 'Que exportar funcione en Safari.', attach: [a.id.slice(0, 8), 'inventado', c.id], parentId: main, by: 'coordinador' }, send)

    expect(currentConversationId(p.id)).toBe(main)
    expect(r.runId).toBe('run-1')
    expect(calls).toHaveLength(1)
    // El envío va a la conversación del hilo, no a la del chat principal.
    expect(calls[0].cid).toBe(r.conversationId)
    expect(calls[0].input.text).toContain('Que exportar funcione en Safari.')
    expect(calls[0].input.text).toContain('— Tú: El botón de exportar no hace nada en Safari')
    expect(calls[0].input.text).toContain('— Tú: Y sube el precio del plan Pro')
    expect(calls[0].input.text).not.toContain('Vale, lo miro')
    const info = hiloInfoOf(p.id, r.conversationId)!
    expect(info).toMatchObject({ parentId: main, by: 'coordinador', goal: 'Que exportar funcione en Safari.' })
    expect(info.attachedMessageIds).toEqual([a.id, c.id])
    const summary = listConversations(p.id).find((x) => x.id === r.conversationId)!
    expect(summary.title).toBe('Arreglar el botón de exportar')
    expect(summary.hilo?.state).toBeDefined()
  })

  it('con un agente pedido lo deja fijado y lo dice en el encargo', async () => {
    const p = store.createProject('Con agente')
    const { send, calls } = fakeSend(p.id)
    const r = await openHilo({ projectId: p.id, title: 'Revisar la web', brief: 'Mira la web', agentId: 'claude', agentPinned: true, by: 'usuario' }, send)
    expect(calls[0].input.text).toContain('Claude')
    expect(hiloInfoOf(p.id, r.conversationId)).toMatchObject({ agentId: 'claude', agentPinned: true, by: 'usuario' })
  })

  it('sin título o sin encargo no abre nada', async () => {
    const p = store.createProject('Vacío')
    const { send, calls } = fakeSend(p.id)
    await expect(openHilo({ projectId: p.id, title: '  ', brief: 'x', by: 'usuario' }, send)).rejects.toThrow()
    await expect(openHilo({ projectId: p.id, title: 'Algo', brief: '', by: 'usuario' }, send)).rejects.toThrow()
    expect(calls).toHaveLength(0)
    expect(listConversations(p.id).filter((c) => c.hilo)).toHaveLength(0)
  })

  it('los adjuntos se buscan solo en el chat de origen y por id o por su principio (6 o más caracteres)', () => {
    const p = store.createProject('Adjuntos')
    const st = store.getProject(p.id)
    const a = msg(p.id, 'uno')
    const b = msg(p.id, 'dos')
    st.messages.push(a, b)
    const main = currentConversationId(p.id)
    expect(collectAttached(p.id, main, [b.id, a.id.slice(0, 6)]).map((m) => m.text)).toEqual(['uno', 'dos'])
    expect(collectAttached(p.id, main, ['msg-0'])).toEqual([])
    expect(collectAttached(p.id, undefined, [a.id])).toEqual([])
  })
})

describe('escribir a un hilo y resolverlo', () => {
  it('tu mensaje llega tal cual a la conversación del hilo y reabre uno resuelto', async () => {
    const p = store.createProject('Escribir')
    const { send, calls } = fakeSend(p.id)
    const r = await openHilo({ projectId: p.id, title: 'Hacer algo', brief: 'Hazlo', by: 'coordinador' }, send)
    resolveHilo(p.id, r.conversationId, true)
    expect(hiloInfoOf(p.id, r.conversationId)?.resolved).toBe(true)
    expect(listConversations(p.id).find((c) => c.id === r.conversationId)?.hilo?.state).toBe('resuelto')

    const literal = 'mejor en azul,   sin tocar el pie\ny con tildes: ñ'
    await sendToHilo(p.id, r.conversationId, { text: literal, filePaths: [] }, send)
    const last = calls[calls.length - 1]
    expect(last.cid).toBe(r.conversationId)
    expect(last.input.text).toBe(literal)
    expect(hiloInfoOf(p.id, r.conversationId)?.resolved).toBeUndefined()
  })

  it('no manda a una conversación que no es un hilo', async () => {
    const p = store.createProject('No hilo')
    const { send } = fakeSend(p.id)
    await expect(sendToHilo(p.id, currentConversationId(p.id), { text: 'hola', filePaths: [] }, send)).rejects.toThrow()
  })

  it('resolver y reabrir se guardan y los resueltos no se le enseñan al coordinador', async () => {
    const p = store.createProject('Resolver')
    const { send } = fakeSend(p.id)
    const a = await openHilo({ projectId: p.id, title: 'Primero', brief: 'a', by: 'coordinador' }, send)
    const b = await openHilo({ projectId: p.id, title: 'Segundo', brief: 'b', by: 'coordinador' }, send)
    expect(hilosForCoordinator(p.id).map((c) => c.id).sort()).toEqual([a.conversationId, b.conversationId].sort())
    resolveHilo(p.id, a.conversationId, true)
    expect(hilosForCoordinator(p.id).map((c) => c.id)).toEqual([b.conversationId])
    resolveHilo(p.id, a.conversationId, false)
    expect(hilosForCoordinator(p.id)).toHaveLength(2)
  })
})

describe('lo que ve quien coordina', () => {
  it('con los hilos apagados no cambia nada', () => {
    cfg.hilos = false
    expect(hilosPlanLines({ projectId: 'x', recent: [] })).toEqual({ block: [], rules: [] })
  })

  it('una rutina no decide a qué hilo va nada', () => {
    expect(hilosPlanLines({ projectId: 'x', recent: [], routine: true })).toEqual({ block: [], rules: [] })
  })

  it('al revisar un plan pendiente, lo que es otra cosa puede abrir su hilo', () => {
    const p = store.createProject('Revisar')
    expect(hilosPlanLines({ projectId: p.id, recent: [], revision: true }).rules.join('\n')).toContain('"hilos"')
  })

  it('varios hilos cuando las partes se entregan por separado, también al contestar a sus preguntas', () => {
    const p = store.createProject('Separar')
    const rules = hilosPlanLines({ projectId: p.id, recent: [] }).rules.join('\n')
    expect(rules).toContain('¿esta parte se puede entregar y revisar por separado?')
    expect(rules).toContain('si este mensaje contesta a tus preguntas o te deja decidir, el mensaje que pidió el trabajo')
  })

  it('cada chat ve solo sus hilos', async () => {
    const p = store.createProject('Dos chats')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme la portada', true), runId: 'dc-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Hacer la portada', brief: 'La portada', parentId: main, by: 'coordinador' }, send)
    const lines = (conversationId: string): string => hilosPlanLines({ projectId: p.id, recent: [], conversationId }).block.join('\n')
    expect(lines(main)).toContain(h.conversationId)
    expect(lines('otro-chat')).not.toContain(h.conversationId)
  })

  it('enseña los hilos abiertos y los mensajes con su referencia, y avisa de que el texto va tal cual', async () => {
    const p = store.createProject('Plan')
    const st = store.getProject(p.id)
    const a = msg(p.id, 'Arregla la exportación')
    st.messages.push(a)
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Arreglar exportación', brief: 'Que exporte', by: 'coordinador' }, send)
    const { block, rules } = hilosPlanLines({ projectId: p.id, recent: st.messages })
    const text = block.join('\n')
    expect(text).toContain(h.conversationId)
    expect(text).toContain('Arreglar exportación')
    expect(text).toContain(`[${a.id.slice(0, 8)}] Tú: Arregla la exportación`)
    const r = rules.join('\n')
    expect(r).toContain('"hilos"')
    expect(r).toContain('TAL CUAL')
  })

  it('sin hilos abiertos, «toHilo» se queda vacío', () => {
    const p = store.createProject('Sin hilos')
    expect(hilosPlanLines({ projectId: p.id, recent: [] }).rules.join('\n')).toContain('"toHilo": []')
  })
})

describe('línea base', () => {
  it('se mide sobre lo guardado y no cuenta las conversaciones de hilos', async () => {
    const p = store.createProject('Medir')
    const st = store.getProject(p.id)
    const ask: ChatMessage = { id: 'q1', projectId: p.id, runId: 'r1', author: { type: 'user' }, text: 'haz', createdAt: Date.now() - 2000 }
    const ans: ChatMessage = { id: 'q2', projectId: p.id, runId: 'r1', author: { type: 'agent', agentId: 'claude' }, text: 'hecho', createdAt: Date.now() - 1000 }
    st.messages.push(ask, ans)
    const b = hiloBaseline(14)
    expect(b.requests).toBeGreaterThanOrEqual(1)
    expect(b.days).toBe(14)
  })
})

describe('el aviso es una frase entera, no un texto cortado a mitad', () => {
  it('toma frases enteras hasta el límite y solo corta si la primera ya es más larga', () => {
    const t = 'AWS está conectado. La guía para renovar la conexión está en artifacts/aws/README.md. Ya puedes ver tus servidores y bases de datos en Ohio.'
    expect(firstSentences(t, 100)).toBe('AWS está conectado. La guía para renovar la conexión está en artifacts/aws/README.md.')
    expect(firstSentences(t, 20)).toBe('AWS está conectado.')
    expect(firstSentences('## Resumen\nTodo listo', 220)).toBe('Resumen Todo listo')
    const long = 'palabra '.repeat(60).trim()
    const cut = firstSentences(long, 50)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut.length).toBeLessThanOrEqual(51)
    expect(cut).not.toMatch(/palab…$/)
    expect(firstSentences('Hecho:\n1. Creé la portada.\n2. Subí los [archivos](https://x.y/z).', 220)).toBe('Hecho: Creé la portada. Subí los archivos.')
    expect(firstSentences('门户已经完成。下一步是上传文件。', 8)).toBe('门户已经完成。')
  })
})

describe('aviso con el enlace al hilo cuando termina', () => {
  it('deja abajo del chat principal el enlace al hilo, con su última respuesta', async () => {
    const p = store.createProject('Aviso')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme la portada', true), runId: 'av-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Hacer la portada', brief: 'La portada', parentId: main, by: 'coordinador' }, send)
    // La respuesta del equipo dentro del hilo.
    await inConversation(p.id, h.conversationId, async () => {
      store.upsertMessage({ ...msg(p.id, 'Portada lista en artifacts/portada.png', false), runId: 'av-2' })
    })
    const pushed: ChatMessage[] = []
    await noticeHiloDone(p.id, h.conversationId, 'ok', (m) => {
      pushed.push(m)
      store.upsertMessage(m)
    })
    expect(pushed).toHaveLength(1)
    expect(pushed[0].hilos).toEqual([{ conversationId: h.conversationId, done: 'ok', note: expect.stringContaining('Hacer la portada') }])
    expect(pushed[0].text).toContain('Hacer la portada')
    expect(pushed[0].text).toContain('Portada lista en artifacts/portada.png')
    expect(conversationView(p.id, main).messages.some((m) => m.hilos?.[0]?.conversationId === h.conversationId)).toBe(true)
    expect(conversationView(p.id, h.conversationId).messages.some((m) => m.hilos)).toBe(false)
  })

  it('si falló lo dice; si el hilo está resuelto, apagado o no es un hilo, no avisa', async () => {
    const p = store.createProject('Aviso falló')
    const main = currentConversationId(p.id)
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Hacer algo', brief: 'Algo', parentId: main, by: 'coordinador' }, send)
    const pushed: ChatMessage[] = []
    const push = (m: ChatMessage): void => void pushed.push(m)
    await noticeHiloDone(p.id, h.conversationId, 'fallo', push)
    expect(pushed[0].tone).toBe('error')
    expect(pushed[0].text).toContain('no pudo terminar')
    pushed.length = 0
    await noticeHiloDone(p.id, main, 'ok', push)
    resolveHilo(p.id, h.conversationId, true)
    await noticeHiloDone(p.id, h.conversationId, 'ok', push)
    resolveHilo(p.id, h.conversationId, false)
    cfg.hilos = false
    await noticeHiloDone(p.id, h.conversationId, 'ok', push)
    expect(pushed).toHaveLength(0)
  })
})

describe('avisos agrupados y hilos propuestos (vista 4, 26 dic 2026)', () => {
  it('varios hilos que terminan seguidos van en un solo aviso; el mismo hilo se pone al día y escribir corta el grupo', async () => {
    const p = store.createProject('Agrupados')
    const main = currentConversationId(p.id)
    const { send } = fakeSend(p.id)
    const a = await openHilo({ projectId: p.id, title: 'Hacer la portada', brief: 'La portada', parentId: main, by: 'coordinador' }, send)
    const b = await openHilo({ projectId: p.id, title: 'Hacer el pie', brief: 'El pie', parentId: main, by: 'coordinador' }, send)
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    const notices = (): ChatMessage[] => conversationView(p.id, main).messages.filter((m) => m.hilos?.some((h) => h.done))
    await noticeHiloDone(p.id, a.conversationId, 'espera', push)
    await noticeHiloDone(p.id, b.conversationId, 'fallo', push)
    expect(notices()).toHaveLength(1)
    expect(notices()[0].hilos!.map((h) => [h.conversationId, h.done])).toEqual([
      [a.conversationId, 'espera'],
      [b.conversationId, 'fallo']
    ])
    expect(notices()[0].tone).toBe('error')
    expect(notices()[0].text.split('\n\n')).toHaveLength(2)
    // El mismo hilo otra vez: su línea se cambia, no se repite.
    await noticeHiloDone(p.id, a.conversationId, 'ok', push)
    expect(notices()).toHaveLength(1)
    expect(notices()[0].hilos!.map((h) => [h.conversationId, h.done])).toEqual([
      [b.conversationId, 'fallo'],
      [a.conversationId, 'ok']
    ])
    // Escribes tú: el siguiente aviso es nuevo.
    store.upsertMessage(msg(p.id, 'Vale, gracias'))
    await noticeHiloDone(p.id, b.conversationId, 'ok', push)
    expect(notices()).toHaveLength(2)
    expect(notices()[1].hilos).toHaveLength(1)
  })

  it('con voz de quien coordina: sale ya con la frase del hilo y luego con sus palabras; uno viejo no pisa a uno nuevo', async () => {
    const p = store.createProject('Con voz')
    const main = currentConversationId(p.id)
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Conectar AWS', brief: 'AWS', parentId: main, by: 'coordinador' }, send)
    await inConversation(p.id, h.conversationId, async () => {
      store.upsertMessage({ ...msg(p.id, 'AWS está conectado. La guía está en artifacts/aws/README.md.', false), runId: 'cv-1' })
    })
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    const notice = (): ChatMessage | undefined => conversationView(p.id, main).messages.filter((m) => m.hilos?.some((x) => x.done)).pop()
    const seen: string[] = []
    await noticeHiloDone(p.id, h.conversationId, 'ok', push, {
      agentId: 'hermes',
      write: async ({ title, answer }) => {
        seen.push(answer)
        // Antes de que conteste, el aviso ya está, con la frase del hilo y su voz.
        expect(notice()).toMatchObject({ author: { type: 'agent', agentId: 'hermes' }, coordinated: true, text: 'El hilo «Conectar AWS» terminó. AWS está conectado. La guía está en artifacts/aws/README.md.' })
        return `«${title}» ya está: AWS conectado y la guía guardada.`
      }
    })
    expect(seen[0]).toContain('AWS está conectado')
    expect(notice()!.text).toBe('«Conectar AWS» ya está: AWS conectado y la guía guardada.')
    expect(conversationView(p.id, main).messages.filter((m) => m.hilos?.some((x) => x.done))).toHaveLength(1)
    // Si no puede escribirlo, se queda la frase del hilo.
    store.upsertMessage(msg(p.id, 'otra cosa'))
    await noticeHiloDone(p.id, h.conversationId, 'fallo', push, { agentId: 'hermes', write: async () => Promise.reject(new Error('sin cuota')) })
    expect(notice()!.text).toBe('El hilo «Conectar AWS» no pudo terminar. AWS está conectado. La guía está en artifacts/aws/README.md.')
    // «Te necesita» tarda en escribirse; mientras, contestas y termina: el viejo ya no pisa al nuevo.
    store.upsertMessage(msg(p.id, 'y ahora'))
    let release!: (v: string) => void
    const slow = noticeHiloDone(p.id, h.conversationId, 'espera', push, { agentId: 'hermes', write: () => new Promise<string>((r) => (release = r)) })
    await new Promise((r) => setTimeout(r, 5))
    await noticeHiloDone(p.id, h.conversationId, 'ok', push, { agentId: 'hermes', write: async () => '«Conectar AWS» terminó: todo listo.' })
    release('«Conectar AWS» te necesita: falta el código.')
    await slow
    expect(notice()!.hilos!.map((x) => x.done)).toEqual(['ok'])
    expect(notice()!.text).toBe('«Conectar AWS» terminó: todo listo.')
  })

  it('«Iniciar» abre ese hilo colgando del chat y lo apunta; «Iniciar todos» abre los que quedan, sin repetir', async () => {
    const p = store.createProject('Propuestos')
    const main = currentConversationId(p.id)
    const proposal: ChatMessage = {
      ...msg(p.id, 'Abrí el hilo «Cobrar con tarjeta».', false),
      hiloProposals: [
        { title: 'Añadir pruebas al cobro', brief: 'Pruebas del cobro de principio a fin.' },
        { title: 'Traducir la pantalla de pago', brief: 'La pantalla de pago en inglés y francés.' },
        { title: 'Revisar la seguridad del cobro', brief: 'Revisar que no se filtren datos de la tarjeta.' }
      ]
    }
    store.upsertMessage(proposal)
    const { send, calls } = fakeSend(p.id)
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    const first = await startProposedHilos({ projectId: p.id, conversationId: main, messageId: proposal.id, index: 1 }, send, push)
    expect(first).toHaveLength(1)
    expect(hiloInfoOf(p.id, first[0])).toMatchObject({ parentId: main, by: 'usuario', goal: 'La pantalla de pago en inglés y francés.' })
    const saved = (): ChatMessage => conversationView(p.id, main).messages.find((m) => m.id === proposal.id)!
    expect(saved().hiloProposals!.map((x) => x.startedId)).toEqual([undefined, first[0], undefined])
    const rest = await startProposedHilos({ projectId: p.id, conversationId: main, messageId: proposal.id }, send, push)
    expect(rest).toHaveLength(2)
    expect(saved().hiloProposals!.every((x) => !!x.startedId)).toBe(true)
    expect(calls).toHaveLength(3)
    // Ya iniciados: no se abre nada más.
    expect(await startProposedHilos({ projectId: p.id, conversationId: main, messageId: proposal.id }, send, push)).toEqual([])
    await expect(startProposedHilos({ projectId: p.id, conversationId: main, messageId: 'no-existe' }, send, push)).rejects.toThrow()
    // Con los hilos apagados en Ajustes no se abre ninguno.
    cfg.hilos = false
    await expect(startProposedHilos({ projectId: p.id, conversationId: main, messageId: proposal.id }, send, push)).rejects.toThrow()
  })

  it('dentro de un hilo no se abren hilos: lo que es otro tema sale con «fuera», viendo los otros hilos del chat', async () => {
    const p = store.createProject('Fuera')
    const main = currentConversationId(p.id)
    const { send } = fakeSend(p.id)
    const made = await openHilo({ projectId: p.id, title: 'Hacer la portada', brief: 'La portada de la web.', parentId: main, by: 'usuario' }, send)
    const other = await openHilo({ projectId: p.id, title: 'Rediseñar el menú', brief: 'El menú de la app.', parentId: main, by: 'usuario' }, send)
    const { block, rules } = hilosPlanLines({ projectId: p.id, conversationId: made.conversationId, recent: [] })
    expect(block.join('\n')).toContain('La portada de la web.')
    // Los otros hilos abiertos del mismo chat, con su id, para mandarle lo que es suyo (y no él mismo).
    expect(block.join('\n')).toContain(other.conversationId)
    expect(block.join('\n')).not.toContain(`- ${made.conversationId} `)
    expect(rules.join('\n')).toContain('"fuera"')
    expect(rules.join('\n')).toContain('¿se puede entregar y revisar sin este hilo?')
    expect(rules.join('\n')).not.toContain('"proponer"')
  })

  it('quien coordina sabe que puede proponer hilos sin abrirlos', () => {
    const p = store.createProject('Reglas')
    const { rules } = hilosPlanLines({ projectId: p.id, recent: [] })
    expect(rules.join('\n')).toContain('"proponer"')
  })
})

describe('el chat principal como el de Claude (27 dic 2026)', () => {
  it('un hilo que te pregunta lleva su tarjeta al aviso; al contestarla, la copia se pliega', async () => {
    const p = store.createProject('Pregunta')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme el logo', true), runId: 'pq-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Hacer el logo', brief: 'El logo', parentId: main, by: 'coordinador' }, send)
    const asking: ChatMessage = { ...msg(p.id, '¿Qué color prefieres?', false), runId: 'pq-2', questions: { items: [{ question: '¿Color?', options: [{ label: 'Azul' }, { label: 'Rojo' }] }] } as ChatMessage['questions'] }
    await inConversation(p.id, h.conversationId, async () => {
      store.upsertMessage(asking)
    })
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    await noticeHiloDone(p.id, h.conversationId, 'espera', push)
    const notice = (): ChatMessage | undefined => conversationView(p.id, main).messages.find((m) => m.hilos?.some((x) => x.conversationId === h.conversationId))
    expect(notice()?.hilos?.[0].ask?.messageId).toBe(asking.id)
    expect(notice()?.hilos?.[0].ask?.questions.answered).toBeUndefined()
    await hiloAskAnswered(p.id, h.conversationId, asking.id, { at: 5, answers: [{ option: 0 }] } as never, push)
    expect(notice()?.hilos?.[0].ask?.questions.answered?.at).toBe(5)
    // Si terminó sin preguntas, el aviso no lleva tarjeta.
    await noticeHiloDone(p.id, h.conversationId, 'ok', push)
    expect(notice()?.hilos?.[0].ask).toBeUndefined()
  })

  it('al volver tras un rato, quien coordina recibe lo que pasó en los hilos; si escribiste hace poco, nada', () => {
    const user = (id: string, at: number, runId: string) => ({ id, runId, author: { type: 'user' as const }, createdAt: at })
    const note = (at: number, cid: string, text: string) => ({ id: `n${at}`, author: { type: 'system' as const }, createdAt: at, hilos: [{ conversationId: cid, done: 'ok' as const, note: text }] })
    const msgs = [user('a', 0, 'r1'), note(10, 'h1', 'El hilo «Logo» terminó.'), note(20, 'h1', 'El hilo «Logo» terminó. Ya está.'), note(30, 'h2', 'El hilo «Web» no pudo terminar.'), user('b', AWAY_MS + 1, 'r2')]
    const lines = whileAwayLines(msgs, 'r2')
    expect(lines.join('\n')).toContain("El hilo 'Logo' terminó. Ya está.")
    expect(lines.join('\n')).toContain("El hilo 'Web' no pudo terminar.")
    expect(lines.filter((l) => l.startsWith('- '))).toHaveLength(2)
    expect(whileAwayLines(msgs.map((m) => (m.id === 'b' ? { ...m, createdAt: 60_000 } : m)), 'r2')).toEqual([])
    expect(whileAwayLines([user('a', 0, 'r1'), user('b', AWAY_MS + 1, 'r2')], 'r2')).toEqual([])
    expect(whileAwayLines(msgs, 'r1')).toEqual([])
    // Lo que ya contestaste no se resume como si siguiera esperando.
    const answered = [...msgs.slice(0, 4), { ...note(40, 'h3', 'El hilo «Pago» te necesita.'), hilos: [{ conversationId: 'h3', done: 'espera' as const, note: 'El hilo «Pago» te necesita.', ask: { messageId: 'q', questions: { items: [], answered: { at: 1, answers: [] } } } }] }, msgs[4]]
    expect(whileAwayLines(answered, 'r2').join('\n')).not.toContain('Pago')
    // Lo que esperaba (un permiso, una clave) y ya no espera tampoco.
    const waiting = [...msgs.slice(0, 4), { ...note(40, 'h4', 'El hilo «Clave» te necesita.'), hilos: [{ conversationId: 'h4', done: 'espera' as const, note: 'El hilo «Clave» te necesita.' }] }, msgs[4]]
    expect(whileAwayLines(waiting, 'r2', () => false).join('\n')).not.toContain('Clave')
    expect(whileAwayLines(waiting, 'r2', () => true).join('\n')).toContain('Clave')
  })

  it('contestar desde dentro del hilo pliega la copia del chat principal, no mete otra en el hilo', async () => {
    const p = store.createProject('Ámbito')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme el logo', true), runId: 'am-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Logo', brief: 'El logo', parentId: main, by: 'coordinador' }, send)
    const asking: ChatMessage = { ...msg(p.id, '¿Color?', false), runId: 'am-2', questions: { items: [{ question: '¿Color?', options: [{ label: 'Azul' }] }] } as ChatMessage['questions'] }
    await inConversation(p.id, h.conversationId, async () => {
      store.upsertMessage(asking)
    })
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    await noticeHiloDone(p.id, h.conversationId, 'espera', push)
    // Como answerQuestions: dentro del envío al hilo, sin esperar, y el envío sigue después.
    await inConversation(p.id, h.conversationId, async () => {
      void hiloAskAnswered(p.id, h.conversationId, asking.id, { at: 7, answers: [] } as never, push)
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(conversationView(p.id, main).messages.find((m) => m.hilos?.length)?.hilos?.[0].ask?.questions.answered?.at).toBe(7)
    expect(conversationView(p.id, h.conversationId).messages.some((m) => m.hilos?.some((x) => x.ask))).toBe(false)
  })

  it('una tarjeta vieja del hilo no sale en el aviso si lo último del equipo no pregunta', async () => {
    const p = store.createProject('Vieja')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme el logo', true), runId: 'vj-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Logo', brief: 'El logo', parentId: main, by: 'coordinador' }, send)
    await inConversation(p.id, h.conversationId, async () => {
      store.upsertMessage({ ...msg(p.id, '¿Color?', false), runId: 'vj-2', questions: { items: [{ question: '¿Color?', options: [{ label: 'Azul' }] }] } as ChatMessage['questions'] })
      store.upsertMessage({ ...msg(p.id, 'Necesito permiso para publicar.', false), runId: 'vj-3' })
    })
    await noticeHiloDone(p.id, h.conversationId, 'espera', (m) => void store.upsertMessage(m))
    expect(conversationView(p.id, main).messages.find((m) => m.hilos?.length)?.hilos?.[0].ask).toBeUndefined()
  })

  it('una tarjeta nueva del hilo quita la de un aviso anterior; al resolverlo, ninguna pide respuesta', async () => {
    const p = store.createProject('Nueva')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hazme el logo', true), runId: 'nv-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Logo', brief: 'El logo', parentId: main, by: 'coordinador' }, send)
    const ask = (text: string, runId: string): ChatMessage => ({ ...msg(p.id, text, false), runId, questions: { items: [{ question: text, options: [{ label: 'Sí' }] }] } as ChatMessage['questions'] })
    const push = (m: ChatMessage): void => void store.upsertMessage(m)
    await inConversation(p.id, h.conversationId, async () => void store.upsertMessage(ask('¿Azul?', 'nv-2')))
    await noticeHiloDone(p.id, h.conversationId, 'espera', push)
    // Escribes en medio: el aviso siguiente ya no se agrupa con el anterior.
    store.upsertMessage({ ...msg(p.id, 'Ahora vuelvo', true), runId: 'nv-3' })
    await inConversation(p.id, h.conversationId, async () => void store.upsertMessage(ask('¿Con sombra?', 'nv-4')))
    await noticeHiloDone(p.id, h.conversationId, 'espera', push)
    const asks = (): string[] => conversationView(p.id, main).messages.flatMap((m) => m.hilos ?? []).filter((x) => x.ask && !x.ask.questions.answered).map((x) => x.ask!.questions.items[0].question)
    expect(asks()).toEqual(['¿Con sombra?'])
    await dropHiloAsks(p.id, h.conversationId, push)
    expect(asks()).toEqual([])
  })

  it('escribir en el chat principal desde el ámbito de otra conversación cae en el principal', async () => {
    const p = store.createProject('Ámbito2')
    const main = currentConversationId(p.id)
    store.upsertMessage({ ...msg(p.id, 'Hola', true), runId: 'ab-1' })
    const { send } = fakeSend(p.id)
    const h = await openHilo({ projectId: p.id, title: 'Otro', brief: 'Otro', parentId: main, by: 'coordinador' }, send)
    const note = msg(p.id, 'En el principal', false)
    await inConversation(p.id, h.conversationId, async () => {
      await inConversation(p.id, main, async () => void store.upsertMessage(note))
    })
    expect(conversationView(p.id, main).messages.some((m) => m.id === note.id)).toBe(true)
    expect(conversationView(p.id, h.conversationId).messages.some((m) => m.id === note.id)).toBe(false)
  })
})
