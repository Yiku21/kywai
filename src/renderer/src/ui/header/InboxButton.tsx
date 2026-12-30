import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellDot, ChevronDown, X } from 'lucide-react'
import type { AgentQuestionAnswer, InboxItem, InboxReplyInput } from '@shared/types'
import { INBOX_HIDE, INBOX_RESTORE, avisosPendientes, citaDePregunta, contestaEnElChat, localizeInbox } from '@shared/inbox'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { useInboxAlert } from '@/lib/inboxAlert'
import { Popover } from '../common/Popover'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from '../Header.module.css'
import b from './InboxButton.module.css'
import { InboxQuestions, InboxReplyBox } from './InboxReply'
import { irAlChatDelAviso, type DestinoDeAviso } from './irAlAviso'
import { lang, t } from '@/lib/i18n'

const KIND_LABEL: Record<string, string> = {
  plan: 'Plan',
  stalled: t('Agente parado'),
  'mac-permission': t('Permiso de macOS'),
  question: t('Pregunta'),
  'verify-failed': t('Revisión'),
  conflict: t('Choque'),
  failed: t('Fallo'),
  paused: t('En pausa'),
  blocked: t('Bloqueada'),
  permission: t('Permiso'),
  done: t('Terminado'),
  budget: t('Presupuesto'),
  script: t('Guion'),
  watch: t('Vigilancia'),
  'shared-request': t('Petición de un colaborador'),
  reminder: t('Recordatorio'),
  secret: t('Clave'),
  message: t('Mensaje nuevo')
}

/** Quita un aviso de la lista de esta app (el servidor ya no lo tiene abierto). */
function dropInbox(id: string): void {
  useCowork.setState((st) => ({ inbox: st.inbox.filter((i) => i.id !== id) }))
}

export function ago(ts: number): string {
  const m = Math.round((Date.now() - ts) / 60_000)
  if (m < 1) return t('ahora')
  if (m < 60) return t('hace {m} min', { m })
  const h = Math.round(m / 60)
  return h < 24 ? t('hace {h} h', { h }) : t('hace {Math} d', { Math: Math.round(h / 24) })
}

/** Cuánto se ve el texto de lo que hizo un botón («Enviado: lo retoma…») antes de irse solo. */
const NOTE_MS = 10_000
/** Un detalle más largo que esto se recoge con «Ver más» (los fallos traen mucho texto). */
const DETAIL_SHORT = 240

/**
 * Bandeja «Te necesita»: lo que espera una decisión tuya (un plan, un permiso de macOS en la pantalla del servidor,
 * un agente parado, tareas en pausa, choques al integrar…), con sus botones. Lo mismo sale en Órbita y en la web.
 * Los «Terminado» no esperan nada de ti: salen en Resultados como nuevos (ResultsView) y no cuentan aquí.
 */
export function InboxButton({ sidebar }: { sidebar?: { button: string; label: string; badge: string } } = {}) {
  const all = useCowork((st) => st.inbox)
  const items = useMemo(() => avisosPendientes(all), [all])
  const project = useCowork((st) => st.live.project)
  const conversationId = useCowork((st) => st.live.conversation?.id)
  /** ¿Es de otro chat que el abierto? */
  const deOtroChat = (i: DestinoDeAviso): boolean => !!i.projectId && (i.projectId !== project?.id || (!!i.conversationId && i.conversationId !== conversationId))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean; destino?: DestinoDeAviso } | null>(null)
  /** El aviso y el botón cuyo cuadro de respuesta está abierto (los botones con `reply` no hacen nada hasta que escribes). */
  const [replying, setReplying] = useState<{ id: string; action: string } | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  /** Las tareas en pausa archivadas (el historial), que se piden al abrir la bandeja. */
  const [archived, setArchived] = useState<InboxItem[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  // Algo nuevo sin mirar: la campanita palpita con un brillo suave hasta que abres la bandeja.
  const ringing = useInboxAlert((st) => st.ringing)
  const calledAt = useInboxAlert((st) => st.calledAt)
  const openSeq = useInboxAlert((st) => st.openSeq)
  const firstSeq = useRef(openSeq)
  useEffect(() => {
    // Lo pide otra parte de la interfaz (el coordinador que te llama en el 3D). Solo lo atiende el botón de la barra,
    // o el de la cabecera si no hay barra.
    if (openSeq === firstSeq.current) return
    firstSeq.current = openSeq
    if (sidebar || !document.querySelector('[data-inbox-sidebar]')) setOpen(true)
  }, [openSeq, sidebar])
  useEffect(() => {
    if (open) useInboxAlert.getState().markSeen()
    // El texto de lo que hizo un botón es un aviso de un momento: no se queda como si fuera otra tarjeta pendiente.
    else setNote(null)
  }, [open])
  useEffect(() => {
    if (!open || !api) return
    let alive = true
    api.listInbox().then(
      (list) => alive && setArchived(list.filter((i) => i.archivedAt).map((i) => localizeInbox(i, lang()))),
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [open, all])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(null), NOTE_MS)
    return () => clearTimeout(timer)
  }, [note])
  if (!api) return null
  const count = items.length
  const Icon = count ? BellDot : Bell
  const label = count ? (count === 1 ? t('Te necesita: 1 aviso') : t('Te necesita: {count} avisos', { count })) : t('Te necesita: nada pendiente')

  async function act(item: InboxItem, actionId: string, input?: InboxReplyInput): Promise<void> {
    if (!api || busy) return
    setBusy(`${item.id}:${actionId}`)
    setNote(null)
    try {
      // «Lo contesto en el chat»: primero se abre ese chat; si ya no se puede, el aviso se queda con su error.
      const alChat = contestaEnElChat(item, actionId)
      if (alChat) {
        await irAlChatDelAviso(item, citaDePregunta(item))
        setOpen(false)
      }
      const r = await api.actInbox(item.id, actionId, input)
      // Siempre se dice qué pasó (con el nombre del botón si el motor no dijo nada): un aviso que se va sin decir nada parece roto.
      const done = r.message ?? (actionId === INBOX_HIDE ? undefined : item.actions.find((a) => a.id === actionId)?.label)
      if (done && !alChat) setNote({ text: done, destino: item })
      setReplying(null)
      // Ya cerrado en el servidor: fuera de la lista al momento, aunque esta app se perdiera el aviso de que se cerró.
      if (r.item.resolvedAt) dropInbox(item.id)
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : String(e), error: true })
    } finally {
      setBusy(null)
    }
  }

  async function goTo(item: DestinoDeAviso): Promise<void> {
    if (!item.projectId) return setOpen(false)
    try {
      await irAlChatDelAviso(item)
      setOpen(false)
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : String(e), error: true })
    }
  }

  function toggleDetail(id: string): void {
    setExpanded((cur) => {
      const next = new Set(cur)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={cx(sidebar ? sidebar.button : cx(u.iconBtn, s.headerBtn, b.btn), ringing && count > 0 && b.ringing)}
        data-inbox-sidebar={sidebar ? '' : undefined}
        data-tour="te-necesita"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        {/* key: con cada aviso nuevo la campanita vuelve a mecerse (las animaciones paran solas tras 3 veces). */}
        <Icon key={calledAt} size={sidebar ? 17 : 18} aria-hidden="true" className={b.bell} />
        {sidebar && <span className={sidebar.label}>{t('Te necesita')}</span>}
        {count > 0 && (
          <span className={sidebar ? sidebar.badge : b.badge} aria-hidden="true" data-badge="">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={anchor}
        align="end"
        side={sidebar ? 'right' : 'below'}
        ariaLabel={t('Te necesita')}
        className={b.panel}
      >
        <div className={b.head}>
          {t('Te necesita')}
          {count > 0 && <span className={b.headCount}> · {count}</span>}
        </div>
        {note && (
          <div className={cx(b.note, note.error && b.noteError)} role={note.error ? 'alert' : 'status'}>
            <span>{note.text}</span>
            {!note.error && note.destino && deOtroChat(note.destino) && (
              <button type="button" className={b.noteLink} onClick={() => void goTo(note.destino!)}>
                {t('Ir al chat')}
              </button>
            )}
          </div>
        )}
        {count === 0 ? (
          <p className={b.empty}>{t('Nada pendiente. Aquí saldrá lo que espere una decisión tuya.')}</p>
        ) : (
          <ul className={b.list}>
            {items.map((item) => (
              <li key={item.id} className={cx(b.item, b[`k_${item.kind.replace('-', '_')}`])}>
                <div className={b.meta}>
                  <span className={b.kind}>{KIND_LABEL[item.kind] ?? item.kind}</span>
                  <span className={b.when}>
                    {ago(item.createdAt)}
                    {/* La X: lo descarta para siempre (también en la web y Órbita) sin tocar la tarea. */}
                    <button
                      type="button"
                      className={b.hide}
                      disabled={!!busy}
                      aria-label={t('Descartar este aviso')}
                      title={t('Descartar: no volverá a salir (la tarea sigue igual)')}
                      onClick={() => void act(item, INBOX_HIDE)}
                    >
                      {busy === `${item.id}:${INBOX_HIDE}` ? '…' : <X size={14} aria-hidden="true" />}
                    </button>
                  </span>
                </div>
                <button type="button" className={b.title} onClick={() => void goTo(item)} title={item.projectId ? t('Ir al proyecto') : undefined}>
                  {item.title}
                </button>
                {item.detail && (
                  <>
                    <p className={cx(b.detail, item.detail.length > DETAIL_SHORT && !expanded.has(item.id) && b.detailShort)}>{item.detail}</p>
                    {item.detail.length > DETAIL_SHORT && (
                      <button type="button" className={b.more} aria-expanded={expanded.has(item.id)} onClick={() => toggleDetail(item.id)}>
                        {expanded.has(item.id) ? t('Ver menos') : t('Ver el detalle')}
                      </button>
                    )}
                  </>
                )}
                {/* Las preguntas del equipo se contestan aquí mismo, sin ir al chat. */}
                {item.questions?.length ? (
                  <InboxQuestions
                    questions={item.questions}
                    busy={busy?.startsWith(`${item.id}:`) ?? false}
                    label={item.actions.find((a) => a.reply && item.questions)?.label ?? t('Enviar respuesta')}
                    onSend={(answers: AgentQuestionAnswer[]) => void act(item, item.actions.find((a) => a.reply)?.id ?? 'answer-question', { answers })}
                  />
                ) : null}
                {replying?.id === item.id && (
                  <InboxReplyBox
                    placeholder={item.actions.find((a) => a.id === replying.action)?.reply?.placeholder}
                    secret={!!item.actions.find((a) => a.id === replying.action)?.reply?.secret}
                    busy={busy?.startsWith(`${item.id}:`) ?? false}
                    label={t('Enviar')}
                    onSend={(text) => void act(item, replying.action, { text })}
                    onCancel={() => setReplying(null)}
                  />
                )}
                <div className={b.actions}>
                  {item.actions.map((a) =>
                    item.questions?.length && a.reply ? null : a.url ? (
                      <a key={a.id} className={cx(u.btn, u.btnSm)} href={a.url} target="_blank" rel="noopener noreferrer">
                        {a.label}
                      </a>
                    ) : (
                      <button
                        key={a.id}
                        type="button"
                        className={cx(u.btn, u.btnSm, (a.id === 'approve' || a.id === 'retry' || a.id === 'secret-save') && u.btnPrimary)}
                        disabled={!!busy}
                        aria-expanded={a.reply ? replying?.id === item.id && replying.action === a.id : undefined}
                        onClick={() => (a.reply ? setReplying(replying?.id === item.id && replying.action === a.id ? null : { id: item.id, action: a.id }) : void act(item, a.id))}
                      >
                        {busy === `${item.id}:${a.id}` ? '…' : a.label}
                      </button>
                    )
                  )}
                  {deOtroChat(item) && !item.actions.some((a) => contestaEnElChat(item, a.id)) && (
                    <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={!!busy} onClick={() => void goTo(item)}>
                      {t('Ir al chat')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {archived.length > 0 && (
          <div className={b.history}>
            <button type="button" className={b.historyToggle} aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
              <ChevronDown size={14} aria-hidden="true" className={cx(b.historyChevron, showArchived && b.historyChevronOpen)} />
              {t('Historial de tareas en pausa')} · {archived.length}
            </button>
            {showArchived && (
              <ul className={b.list}>
                {archived.map((item) => (
                  <li key={item.id} className={b.item}>
                    <div className={b.meta}>
                      <span className={b.kind}>{KIND_LABEL[item.kind] ?? item.kind}</span>
                      <span className={b.when}>{ago(item.createdAt)}</span>
                    </div>
                    <button type="button" className={b.title} onClick={() => void goTo(item)} title={item.projectId ? t('Ir al proyecto') : undefined}>
                      {item.title}
                    </button>
                    <div className={b.actions}>
                      <button type="button" className={cx(u.btn, u.btnSm)} disabled={!!busy} onClick={() => void act(item, INBOX_RESTORE)}>
                        {busy === `${item.id}:${INBOX_RESTORE}` ? '…' : t('Recuperar')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Popover>
    </>
  )
}
