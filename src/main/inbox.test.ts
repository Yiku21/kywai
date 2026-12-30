// La bandeja escribe cada aviso en todos los idiomas de la app: el motor del servidor puede ir en inglés y el
// escritorio en español (o al revés), y cada uno lo lee en el suyo.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { setCurrentLang, tl } from '@shared/i18n'
import { INBOX_HIDE, localizeInbox, needsYou } from '@shared/inbox'
import { actInbox, addInbox, flushInbox, initInbox, onInboxAction, openInbox, replyInput, resolveInboxWhere } from './inbox'
import { tapEvents } from './events'

describe('bandeja en el idioma de quien la lee', () => {
  afterEach(() => setCurrentLang('es'))

  it('guarda el aviso en cada idioma, con los huecos traducidos dentro', () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    setCurrentLang('en')
    const item = addInbox({
      kind: 'verify-failed',
      title: tl('Requiere intervención: {byName} sigue viendo fallos en «{title}»', { byName: 'Claude', title: 'Guía' }),
      detail: [tl('{fixes} {v2}{v3}. Los archivos se quedan: puedes abrirlos o deshacer la tarea.', { fixes: 2, v2: tl('correcciones'), v3: '' }), '', 'notas del agente'],
      actions: [{ id: 'dismiss', label: tl('Lo reviso yo') }]
    })
    // El servidor en inglés lo escribe en inglés…
    expect(item.title).toBe('Needs intervention: Claude still sees failures in «Guía»')
    // …pero el escritorio en español lo lee en español, también los huecos y los botones.
    const es = localizeInbox(item, 'es')
    expect(es.title).toBe('Requiere intervención: Claude sigue viendo fallos en «Guía»')
    expect(es.detail).toBe('2 correcciones. Los archivos se quedan: puedes abrirlos o deshacer la tarea.\n\nnotas del agente')
    expect(es.actions[0].label).toBe('Lo reviso yo')
    // Lo que escribió el agente va igual en todos.
    expect(localizeInbox(item, 'fr').detail).toContain('notas del agente')
  })

  it('el título de «Terminado» también se traduce', () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const item = addInbox({ kind: 'done', title: tl('Terminado ({name}): {request}', { name: 'Huerto', request: 'revisa todo' }) })
    expect(item.title).toBe('Terminado (Huerto): revisa todo')
    expect(localizeInbox(item, 'en').title).toBe('Done (Huerto): revisa todo')
    expect(localizeInbox(item, 'en').actions[0].label).toBe('Got it')
  })

  it('«Te necesita» es solo lo que espera algo de ti', () => {
    expect(needsYou({ kind: 'done' })).toBe(false)
    for (const kind of ['plan', 'question', 'stalled', 'mac-permission', 'verify-failed', 'conflict', 'failed', 'paused', 'budget'] as const) expect(needsYou({ kind })).toBe(true)
  })
})

describe('la X de un aviso', () => {
  it('lo quita para siempre, también tras reiniciar, y la misma clave no lo reabre', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'inbox-'))
    initInbox(dir)
    const item = addInbox({ kind: 'stalled', key: 'stall:t1', title: 'Claude ya terminó' })
    expect(openInbox().map((i) => i.id)).toEqual([item.id])
    const r = await actInbox(item.id, INBOX_HIDE)
    expect(r.item.dismissedAt).toBeTypeOf('number')
    expect(openInbox()).toEqual([])
    // El mismo aviso otra vez (misma clave): se actualiza pero sigue descartado.
    addInbox({ kind: 'stalled', key: 'stall:t1', title: 'Claude ya terminó (otra vez)' })
    expect(openInbox()).toEqual([])
    // Tras reiniciar sigue sin salir.
    flushInbox()
    initInbox(dir)
    expect(openInbox()).toEqual([])
    addInbox({ kind: 'stalled', key: 'stall:t1', title: 'Claude ya terminó' })
    expect(openInbox()).toEqual([])
  })

  it('no toca la tarea, y sus botones (p. ej. desde el chat) siguen funcionando', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const calls: string[] = []
    onInboxAction('test-answer', (i) => {
      calls.push(i.id)
      return 'hecho'
    })
    const item = addInbox({ kind: 'permission', title: 'Permiso', actions: [{ id: 'test-answer', label: 'Permitir' }] })
    await actInbox(item.id, INBOX_HIDE)
    expect(calls).toEqual([])
    const r = await actInbox(item.id, 'test-answer')
    expect(calls).toEqual([item.id])
    expect(r.message).toBe('hecho')
    expect(r.item.dismissedAt).toBeUndefined()
    expect(r.item.resolvedAt).toBeTypeOf('number')
  })
})

describe('pulsar un aviso que ya se cerró', () => {
  it('un plan que sigue esperando en el chat se descarta igual, y las apps quitan la tarjeta', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const sent: number[] = []
    const untap = tapEvents((e) => e.kind === 'inbox.updated' && sent.push(e.items.length))
    const decided: string[] = []
    onInboxAction('test-plan-reject', (i) => {
      decided.push(i.id)
      return 'Plan descartado'
    })
    const item = addInbox({ kind: 'plan', key: 'plan:m1', title: 'Plan', messageId: 'm1', actions: [{ id: 'test-plan-reject', label: 'Descartar' }] })
    resolveInboxWhere((i) => i.id === item.id, 'Cambiado')
    sent.length = 0
    const r = await actInbox(item.id, 'test-plan-reject')
    expect(decided).toEqual([item.id])
    expect(r.message).toBe('Plan descartado')
    expect(sent).toEqual([0])
    untap()
  })

  it('si ya no hay nada que hacer, lo dice y manda la lista al día (sin la tarjeta vieja)', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const sent: number[] = []
    const untap = tapEvents((e) => e.kind === 'inbox.updated' && sent.push(e.items.length))
    onInboxAction('test-plan-gone', () => {
      throw new Error('Ese plan ya no está pendiente')
    })
    const item = addInbox({ kind: 'plan', key: 'plan:m2', title: 'Plan', actions: [{ id: 'test-plan-gone', label: 'Descartar' }] })
    resolveInboxWhere((i) => i.id === item.id, 'Descartado')
    sent.length = 0
    const r = await actInbox(item.id, 'test-plan-gone')
    expect(r.message).toBe('Ese aviso ya estaba resuelto')
    expect(sent).toEqual([0])
    // Uno que ya ni existe: también pone al día la lista.
    await expect(actInbox('no-existe', 'test-plan-gone')).rejects.toThrow()
    expect(sent).toEqual([0, 0])
    untap()
  })
})

describe('avisos que se resuelven contestando en el propio aviso', () => {
  afterEach(() => setCurrentLang('es'))

  it('el botón con cuadro de respuesta lleva su texto de ayuda en cada idioma', () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    setCurrentLang('en')
    const item = addInbox({
      kind: 'blocked',
      title: 'Claude necesita algo',
      actions: [{ id: 'test-reply', label: tl('Contestarle aquí'), reply: { placeholder: tl('Escribe qué quieres que corrija') } }]
    })
    expect(item.actions[0].label).toBe('Reply here')
    expect(item.actions[0].reply?.placeholder).toBe('Write what you want fixed')
    // El escritorio en español lo lee en español.
    const es = localizeInbox(item, 'es')
    expect(es.actions[0].label).toBe('Contestarle aquí')
    expect(es.actions[0].reply?.placeholder).toBe('Escribe qué quieres que corrija')
  })

  it('lo que se escribe llega al botón, y el aviso se cierra con lo que respondió', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const got: unknown[] = []
    onInboxAction('test-reply-ok', (_i, input) => {
      got.push(input)
      return 'Enviado'
    })
    const item = addInbox({ kind: 'blocked', title: 'Bloqueada', actions: [{ id: 'test-reply-ok', label: 'Contestarle', reply: {} }] })
    const r = await actInbox(item.id, 'test-reply-ok', { text: 'usa la clave de pruebas' })
    expect(got).toEqual([{ text: 'usa la clave de pruebas' }])
    expect(r.message).toBe('Enviado')
    expect(r.item.resolvedAt).toBeTypeOf('number')
    expect(openInbox()).toEqual([])
  })

  it('si contestar falla, el aviso sigue abierto y dice por qué (no se va sin hacer nada)', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    onInboxAction('test-reply-fail', () => {
      throw new Error('Esa tarea ya no está bloqueada')
    })
    const item = addInbox({ kind: 'failed', title: 'Fallo', actions: [{ id: 'test-reply-fail', label: 'Reintentar' }] })
    await expect(actInbox(item.id, 'test-reply-fail')).rejects.toThrow('Esa tarea ya no está bloqueada')
    expect(openInbox().map((i) => i.id)).toEqual([item.id])
  })

  it('las preguntas del equipo viajan en el aviso para contestarlas ahí', async () => {
    initInbox(mkdtempSync(join(tmpdir(), 'inbox-')))
    const questions = [{ question: '¿Qué color?', options: [{ label: 'Azul', recommended: true }, { label: 'Verde' }] }]
    let answered: unknown
    onInboxAction('test-answer-q', (_i, input) => {
      answered = input?.answers
    })
    const item = addInbox({ kind: 'question', title: 'Claude te pregunta', questions, actions: [{ id: 'test-answer-q', label: 'Enviar respuesta', reply: {} }] })
    expect(openInbox()[0].questions).toEqual(questions)
    await actInbox(item.id, 'test-answer-q', { answers: [{ choice: 0 }] })
    expect(answered).toEqual([{ choice: 0 }])
  })

  it('solo pasa un texto acotado o la lista de respuestas', () => {
    expect(replyInput(undefined)).toBeUndefined()
    expect(replyInput('hola')).toBeUndefined()
    expect(replyInput({ text: '   ' })).toBeUndefined()
    expect(replyInput({ text: '  vale  ', extra: 1 })).toEqual({ text: 'vale' })
    expect(replyInput({ text: 'x'.repeat(9000) })?.text).toHaveLength(8000)
    expect(replyInput({ answers: [{ choice: 1 }] })).toEqual({ answers: [{ choice: 1 }] })
    expect(replyInput({ answers: new Array(13).fill({ choice: 0 }) })).toBeUndefined()
  })
})
