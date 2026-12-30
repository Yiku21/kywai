// «Te necesita» sin restos (27 dic 2026): el contador cuadra con la lista, un aviso por origen y nada que lleve
// días esperando sin motivo; lo que estaba en pausa se archiva y se puede recuperar.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InboxItem, InboxKind } from '@shared/types'
import { INBOX_RESTORE, avisosPendientes } from '@shared/inbox'
import { actInbox, addInbox, flushInbox, initInbox, limpiarInbox, listInbox, openInbox, resolveInboxWhere } from './inbox'

const HORA = 3_600_000
const DIA = 24 * HORA
const AHORA = 1_800_000_000_000
let dir = ''

/** Arranca con avisos ya guardados, como tras reiniciar kywai. */
function arrancaCon(items: Array<Partial<InboxItem> & { id: string; kind: InboxKind }>): void {
  writeFileSync(join(dir, 'inbox.json'), JSON.stringify({ items: items.map((i) => ({ title: i.id, actions: [{ id: 'dismiss', label: 'Entendido' }], createdAt: AHORA, ...i })) }))
  initInbox(dir)
}
const ids = (l: InboxItem[]): string[] => l.map((i) => i.id)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(AHORA)
  dir = mkdtempSync(join(tmpdir(), 'inbox-'))
  initInbox(dir)
})
afterEach(() => {
  flushInbox()
  vi.useRealTimers()
})

describe('el contador sale de la misma lista', () => {
  it('la lista que pide una app al abrir trae todos los abiertos, aunque haya muchos cerrados más nuevos', () => {
    arrancaCon([
      ...Array.from({ length: 8 }, (_, n) => ({ id: `abierto${n}`, kind: 'failed' as const, taskId: `t${n}`, createdAt: AHORA - 3 * DIA })),
      ...Array.from({ length: 70 }, (_, n) => ({ id: `cerrado${n}`, kind: 'done' as const, createdAt: AHORA - n, resolvedAt: AHORA }))
    ])
    expect(avisosPendientes(openInbox())).toHaveLength(8)
    expect(ids(avisosPendientes(listInbox()))).toEqual(ids(avisosPendientes(openInbox())))
    expect(listInbox()).toHaveLength(60)
  })

  it('solo cuenta lo abierto que espera algo de ti', () => {
    const a = (over: Partial<InboxItem>): InboxItem => ({ id: 'x', kind: 'question', title: 'x', actions: [], createdAt: AHORA, ...over })
    expect(avisosPendientes([a({}), a({ kind: 'done' }), a({ resolvedAt: 1 }), a({ dismissedAt: 1 })])).toHaveLength(1)
  })
})

describe('un solo aviso por origen', () => {
  it('la misma conversación en pausa tres veces: queda la última, y las otras en el historial', () => {
    for (const n of [1, 2, 3]) {
      vi.setSystemTime(AHORA + n)
      addInbox({ kind: 'paused', key: `paused:r${n}`, runId: `r${n}`, projectId: 'p', conversationId: 'c', title: `Pausa ${n}` })
    }
    expect(openInbox().map((i) => i.runId)).toEqual(['r3'])
    expect(listInbox().filter((i) => i.archivedAt).map((i) => i.runId)).toEqual(['r2', 'r1'])
  })

  it('los que ya estaban guardados sin conversación: se busca al arrancar; mismo texto en el mismo proyecto, también uno', () => {
    arrancaCon([
      { id: 'a', kind: 'paused', runId: 'ra', projectId: 'p', title: 'Modo Manos libres', createdAt: AHORA - 3 },
      { id: 'b', kind: 'paused', runId: 'rb', projectId: 'p', title: 'Modo Manos libres', createdAt: AHORA - 2 },
      { id: 'c', kind: 'paused', runId: 'rc', projectId: 'p', title: 'Otra cosa', createdAt: AHORA - 1 },
      { id: 'd', kind: 'paused', runId: 'rd', projectId: 'p', title: 'Y otra', createdAt: AHORA },
      { id: 'e', kind: 'paused', runId: 're', projectId: 'otro', title: 'Modo Manos libres', createdAt: AHORA - 9 }
    ])
    limpiarInbox((_p, r) => (r === 'rc' || r === 'rd' ? 'misma' : undefined))
    expect(ids(openInbox())).toEqual(['d', 'b', 'e'])
  })

  it('la misma tarea con dos avisos: el más reciente', () => {
    addInbox({ kind: 'conflict', key: 'conflict:t', taskId: 't', title: 'Choque' })
    vi.setSystemTime(AHORA + 1)
    addInbox({ kind: 'verify-failed', key: 'verify:t', taskId: 't', title: 'Fallos' })
    addInbox({ kind: 'failed', key: 'failed:u', taskId: 'u', title: 'Otra tarea' })
    expect(openInbox().map((i) => i.title).sort()).toEqual(['Fallos', 'Otra tarea'])
  })

  it('lo que tiene a un agente esperando tu respuesta no se junta: cada permiso y cada clave es suya', () => {
    addInbox({ kind: 'permission', taskId: 't', title: 'Permiso 1' })
    addInbox({ kind: 'permission', taskId: 't', title: 'Permiso 2' })
    addInbox({ kind: 'secret', taskId: 't', title: 'Clave' })
    addInbox({ kind: 'blocked', key: 'te-necesito:t', taskId: 't', title: 'Inicia sesión' })
    addInbox({ kind: 'blocked', key: 'blocked:t', taskId: 't', title: 'Bloqueada' })
    expect(openInbox()).toHaveLength(5)
  })
})

describe('caducidad', () => {
  it('lo informativo se va a las 48 h; lo que espera una decisión, no', () => {
    addInbox({ kind: 'message', key: 'grabacion:1', title: 'Grabación lista' })
    addInbox({ kind: 'reminder', key: 'recordatorio-1', title: 'Recordatorio' })
    addInbox({ kind: 'plan', key: 'plan:1', title: 'Plan' })
    vi.setSystemTime(AHORA + 48 * HORA - 1)
    limpiarInbox()
    expect(openInbox()).toHaveLength(3)
    vi.setSystemTime(AHORA + 48 * HORA)
    limpiarInbox()
    expect(openInbox().map((i) => i.kind)).toEqual(['plan'])
    // Lo informativo no va al historial: no hay nada que recuperar.
    expect(listInbox().some((i) => i.archivedAt)).toBe(false)
  })

  it('al arrancar tras días cerrada, los viejos ya no salen', () => {
    arrancaCon([
      { id: 'grabacion', kind: 'message', createdAt: AHORA - 3 * DIA },
      { id: 'pausa', kind: 'paused', runId: 'r', projectId: 'p', createdAt: AHORA - 10 * DIA },
      { id: 'pausa-nueva', kind: 'paused', runId: 's', projectId: 'p', createdAt: AHORA - 6 * DIA }
    ])
    expect(ids(openInbox())).toEqual(['pausa-nueva'])
    expect(ids(listInbox().filter((i) => i.archivedAt))).toEqual(['pausa'])
  })

  it('una pausa archivada se recupera con sus botones y vuelve a contar 7 días', async () => {
    arrancaCon([{ id: 'pausa', kind: 'paused', runId: 'r', projectId: 'p', createdAt: AHORA - 10 * DIA, actions: [{ id: 'resume', label: 'Reanudar' }] }])
    const r = await actInbox('pausa', INBOX_RESTORE)
    expect(r.item.resolvedAt).toBeUndefined()
    limpiarInbox()
    expect(openInbox()[0]).toMatchObject({ id: 'pausa', actions: [{ id: 'resume' }] })
    expect(listInbox().some((i) => i.archivedAt)).toBe(false)
    vi.setSystemTime(AHORA + 7 * DIA)
    limpiarInbox()
    expect(openInbox()).toEqual([])
  })

  it('recuperar una de la misma conversación deja esa y archiva la otra: nunca dos', async () => {
    addInbox({ kind: 'paused', key: 'paused:r1', runId: 'r1', projectId: 'p', conversationId: 'c', title: 'Uno' })
    vi.setSystemTime(AHORA + 1)
    addInbox({ kind: 'paused', key: 'paused:r2', runId: 'r2', projectId: 'p', conversationId: 'c', title: 'Dos' })
    vi.setSystemTime(AHORA + 2)
    await actInbox(listInbox().find((i) => i.runId === 'r1')!.id, INBOX_RESTORE)
    expect(openInbox().map((i) => i.title)).toEqual(['Uno'])
    expect(listInbox().filter((i) => i.archivedAt).map((i) => i.title)).toEqual(['Dos'])
  })

  it('si la petición se reanuda o se quita desde el chat, sale del historial', () => {
    arrancaCon([{ id: 'pausa', kind: 'paused', runId: 'r', projectId: 'p', createdAt: AHORA - 10 * DIA }])
    resolveInboxWhere((i) => i.kind === 'paused' && i.runId === 'r', 'Reanudada')
    expect(listInbox().some((i) => i.archivedAt)).toBe(false)
  })

  it('la limpieza queda guardada', () => {
    arrancaCon([{ id: 'pausa', kind: 'paused', runId: 'r', projectId: 'p', createdAt: AHORA - 10 * DIA }])
    flushInbox()
    expect((JSON.parse(readFileSync(join(dir, 'inbox.json'), 'utf8')) as { items: InboxItem[] }).items[0].archivedAt).toBe(AHORA)
  })

  it('cada aviso sabe de qué conversación viene, también los guardados sin ella', () => {
    const viejo = addInbox({ kind: 'question', title: 'vieja', projectId: 'p', runId: 'r1' })
    limpiarInbox((_p, r) => `chat-${r}`)
    const nuevo = addInbox({ kind: 'question', title: 'nueva', projectId: 'p', runId: 'r2' })
    expect(listInbox().find((i) => i.id === viejo.id)?.conversationId).toBe('chat-r1')
    expect(nuevo.conversationId).toBe('chat-r2')
  })
})
