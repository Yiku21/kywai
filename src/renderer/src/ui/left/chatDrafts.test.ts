import { beforeEach, describe, expect, it } from 'vitest'
import { useCowork } from '@/store/cowork'
import { DRAFTS_KEY, draftKey, flushDrafts, readDrafts, useDrafts, withDraft, writeDrafts } from './chatDrafts'
import { currentDraftChat, restoreDraft, useComposer } from './composerStore'

const empty = { text: '', files: [], deliverables: [], replyTo: null }

function openChat(projectId: string, conversationId: string | null): void {
  const s = useCowork.getState()
  useCowork.setState({
    mode: 'live',
    live: {
      ...s.live,
      project: { id: projectId, name: projectId } as never,
      conversation: conversationId ? { id: conversationId, title: conversationId, createdAt: 0 } : null
    }
  })
}

describe('borradores por chat (funciones)', () => {
  it('la clave necesita proyecto y conversación', () => {
    expect(draftKey('p1', 'c1')).toBe('p1:c1')
    expect(draftKey('p1', null)).toBeNull()
  })

  it('un borrador vacío se quita y uno con texto se guarda', () => {
    let d = withDraft({}, 'p1:c1', { ...empty, text: 'hola' }, 5)
    expect(d['p1:c1']).toMatchObject({ text: 'hola', at: 5 })
    d = withDraft(d, 'p1:c1', empty)
    expect(d).toEqual({})
  })

  it('se guarda y se lee del almacenamiento, sin los vacíos y con los más recientes', () => {
    const mem = new Map<string, string>()
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
    const drafts: Record<string, ReturnType<typeof readDrafts>[string]> = {}
    for (let i = 0; i < 205; i++) drafts[`p:${i}`] = { ...empty, text: `t${i}`, at: i }
    writeDrafts(st, drafts)
    const back = readDrafts(st)
    expect(Object.keys(back)).toHaveLength(200)
    expect(back['p:0']).toBeUndefined()
    expect(back['p:204'].text).toBe('t204')
    writeDrafts(st, {})
    expect(mem.has(DRAFTS_KEY)).toBe(false)
    mem.set(DRAFTS_KEY, '{roto')
    expect(readDrafts(st)).toEqual({})
  })
})

describe('borradores por chat (cuadro de escribir)', () => {
  beforeEach(() => {
    openChat('p1', 'a')
    useComposer.getState().clear()
    useDrafts.setState({ drafts: {} })
    localStorage.removeItem(DRAFTS_KEY)
  })

  it('al cambiar de chat no se arrastra lo escrito, y al volver sigue ahí', () => {
    useComposer.getState().setText('/video tipo:charla')
    openChat('p1', 'b')
    expect(useComposer.getState().text).toBe('')
    expect(currentDraftChat()).toBe('p1:b')
    // El chat que dejaste queda marcado como borrador.
    expect(useDrafts.getState().drafts['p1:a']?.text).toBe('/video tipo:charla')
    useComposer.getState().setText('otra cosa')
    openChat('p1', 'a')
    expect(useComposer.getState().text).toBe('/video tipo:charla')
    openChat('p1', 'b')
    expect(useComposer.getState().text).toBe('otra cosa')
  })

  it('también se guardan los adjuntos y el «Responder a…»', () => {
    useComposer.getState().addFiles(['/tmp/a.png'])
    useComposer.getState().setReplyTo({ messageId: 'm1', agentId: 'x' } as never)
    openChat('p2', 'z')
    expect(useComposer.getState().files).toEqual([])
    expect(useComposer.getState().replyTo).toBeNull()
    openChat('p1', 'a')
    expect(useComposer.getState().files).toEqual(['/tmp/a.png'])
    expect(useComposer.getState().replyTo).toMatchObject({ messageId: 'm1' })
  })

  it('al enviar (o borrar el texto) la marca se va', () => {
    useComposer.getState().setText('hola')
    expect(useDrafts.getState().drafts['p1:a']).toBeDefined()
    useComposer.getState().clearSent()
    expect(useDrafts.getState().drafts['p1:a']).toBeUndefined()
  })

  it('se guarda en el equipo para después de cerrar kywai', () => {
    useComposer.getState().setText('para luego')
    flushDrafts()
    expect(readDrafts(localStorage)['p1:a']?.text).toBe('para luego')
  })

  it('si un envío falla tras irte a otro chat, vuelve como borrador del suyo y no aparece en el nuevo', () => {
    const saved = { text: 'mensaje', files: [], deliverables: [], replyTo: null }
    useComposer.getState().clearSent()
    openChat('p1', 'b')
    restoreDraft('p1:a', saved)
    expect(useComposer.getState().text).toBe('')
    expect(useDrafts.getState().drafts['p1:a']?.text).toBe('mensaje')
  })

  it('sin chat abierto se vacía el cuadro y no se lleva a otro chat', () => {
    useComposer.getState().setText('de a')
    openChat('p1', null)
    expect(useComposer.getState().text).toBe('')
    openChat('p1', 'b')
    expect(useComposer.getState().text).toBe('')
    openChat('p1', 'a')
    expect(useComposer.getState().text).toBe('de a')
  })
})
