import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCheck, Eye, LifeBuoy, LoaderCircle, Send, X } from 'lucide-react'
import { SUPPORT_TEXT_MAX, type SupportInbox, type SupportLine, type SupportStatus, type SupportTicket } from '@shared/support'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { shortDate } from './sidebarState'
import d from './SupportDialog.module.css'

/** Mirar la lista y el chat abiertos cada tanto, para que lo que contesta la gente salga solo. */
const REFRESH_LIST = 15_000
const REFRESH_THREAD = 8_000

const statusLabel = (s: SupportStatus): string => (s === 'nuevo' ? t('Nuevo') : s === 'visto' ? t('Visto') : t('Resuelto'))
const kindLabel = (k: string): string => ({ error: t('Error'), duda: t('Duda'), idea: t('Idea'), pago: t('Pago'), otro: t('Otro') })[k] ?? ''
const first = (x: SupportTicket): string => (x.resumen || x.texto).replace(/\s+/g, ' ').slice(0, 110)

/**
 * Soporte (administradores): los avisos de «Reportar un problema» en una ventana propia. A la izquierda los tickets, con
 * un punto en los que la persona ha contestado; a la derecha el aviso y el chat con ella, que le llega como «Soporte kywai».
 */
export function SupportDialog({ onClose }: { onClose: () => void }) {
  const rz = useResizableWin('soporte')
  const [view, setView] = useState<'activos' | 'resuelto'>('activos')
  const [inbox, setInbox] = useState<SupportInbox | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [lines, setLines] = useState<SupportLine[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  useEscape(true, onClose)

  const load = useCallback(async () => {
    const a = api
    if (!a?.supportState) return
    try {
      // «Activos» son los nuevos y los vistos; el portal da los sin resolver o los de un estado.
      setInbox(await a.supportState(view === 'resuelto' ? 'resuelto' : undefined))
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [view])

  useEffect(() => {
    void load()
    const id = setInterval(() => !document.hidden && void load(), REFRESH_LIST)
    return () => clearInterval(id)
  }, [load])

  const open = inbox?.tickets.find((x) => x.id === openId) ?? null

  const loadThread = useCallback(async (id: number) => {
    try {
      const r = await api!.supportThread(id)
      setLines(r.mensajes)
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    if (openId === null) return
    setLines([])
    setNote(null)
    void loadThread(openId).then(() => void load())
    const id = setInterval(() => !document.hidden && void loadThread(openId), REFRESH_THREAD)
    return () => clearInterval(id)
  }, [openId, loadThread, load])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [lines.length, openId])

  async function send(): Promise<void> {
    if (!open || !draft.trim() || busy) return
    setBusy(true)
    setNote(null)
    try {
      const r = await api!.supportReply(open.id, draft)
      if (r.ok) {
        setDraft('')
        await Promise.all([loadThread(open.id), load()])
      } else {
        setError(r.aviso)
      }
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function mark(status: SupportStatus): Promise<void> {
    if (!open) return
    try {
      await api!.supportSetState(open.id, status)
      await load()
    } catch (e) {
      setError(errorText(e))
    }
  }

  const tickets = inbox?.tickets ?? []
  return toBody(
    <div className={d.backdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={d.box} style={rz.style} role="dialog" aria-modal="true" aria-label={t('Soporte')}>
        <div className={d.head} onDoubleClick={titleDoubleClick(rz)}>
          <LifeBuoy size={19} aria-hidden="true" className={d.headIcon} />
          <h2 className={d.title}>{t('Soporte')}</h2>
          {inbox?.admin && inbox.pendientes > 0 && <span className={d.count}>{t('{n} por atender', { n: inbox.pendientes })}</span>}
          <MaxButton rz={rz} />
          <button type="button" className={d.close} onClick={onClose} aria-label={t('Cerrar')}>
            <X size={16} />
          </button>
        </div>
        {error && (
          <p className={d.error} role="alert">
            {error}
          </p>
        )}
        <div className={cx(d.body, open && d.bodyOpen)}>
          <div className={d.list}>
            <div className={d.tabs} role="tablist" aria-label={t('Estado')}>
              {(['activos', 'resuelto'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} className={cx(d.tab, view === v && d.tabOn)} onClick={() => { setView(v); setOpenId(null) }}>
                  {v === 'activos' ? t('Por atender') : t('Resueltos')}
                </button>
              ))}
            </div>
            {!inbox && !error && <p className={d.hint}><LoaderCircle size={14} className={d.spin} aria-hidden="true" /> {t('Cargando…')}</p>}
            {inbox && !inbox.admin && <p className={d.hint}>{t('Esta cuenta no es de administración.')}</p>}
            {inbox?.admin && tickets.length === 0 && <p className={d.hint}>{view === 'activos' ? t('No hay tickets por atender. 🎉') : t('Todavía no hay tickets resueltos.')}</p>}
            <ul className={d.items}>
              {tickets.map((x) => (
                <li key={x.id}>
                  <button type="button" className={cx(d.item, x.id === openId && d.itemOn)} onClick={() => setOpenId(x.id)}>
                    <span className={d.itemTop}>
                      <span className={cx(d.pill, d[x.estado])}>{statusLabel(x.estado)}</span>
                      {kindLabel(x.tipo) && <span className={d.kind}>{kindLabel(x.tipo)}</span>}
                      <span className={d.when}>{shortDate(x.creado * 1000)}</span>
                      {x.chatNuevos > 0 && <span className={d.replied} title={t('La persona ha contestado')}>{t('Respondió')}</span>}
                    </span>
                    <span className={d.itemText}>{first(x)}</span>
                    <span className={d.itemId}>n.º {x.id}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className={d.detail}>
            {!open ? (
              <p className={d.empty}>{t('Elige un ticket para ver el aviso y escribir a la persona.')}</p>
            ) : (
              <>
                <div className={d.detailHead}>
                  <button type="button" className={d.back} onClick={() => setOpenId(null)} aria-label={t('Volver a la lista')}>
                    <ArrowLeft size={16} aria-hidden="true" />
                  </button>
                  <strong>n.º {open.id}</strong>
                  <span className={cx(d.pill, d[open.estado])}>{statusLabel(open.estado)}</span>
                  <span className={d.spacer} />
                  {open.estado !== 'visto' && open.estado !== 'resuelto' && (
                    <button type="button" className={d.ghost} onClick={() => void mark('visto')}>
                      <Eye size={14} aria-hidden="true" /> {t('Marcar como visto')}
                    </button>
                  )}
                  {open.estado !== 'resuelto' ? (
                    <button type="button" className={d.ok} onClick={() => void mark('resuelto')}>
                      <CheckCheck size={14} aria-hidden="true" /> {t('Marcar como resuelto')}
                    </button>
                  ) : (
                    <button type="button" className={d.ghost} onClick={() => void mark('visto')}>
                      {t('Reabrir')}
                    </button>
                  )}
                </div>
                <div className={d.ticket}>
                  <p className={d.ticketText}>{open.texto}</p>
                  <p className={d.meta}>
                    {[open.version && `kywai ${open.version}`, open.sistema, open.sesion && `${t('Sesión')} ${open.sesion}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {open.chat ? (
                  <>
                    <div className={d.thread} aria-label={t('Chat con la persona')}>
                      {lines.length === 0 && <p className={d.hint}>{t('Todavía no os habéis escrito. Tu primer mensaje le llegará a su chat de kywai.')}</p>}
                      {lines.map((m) => (
                        <div key={m.id} className={cx(d.msg, m.soporte && d.msgMine)}>
                          <p>{m.texto}</p>
                          <small>{m.soporte ? t('Soporte kywai') : t('Persona')} · {shortDate(m.creado * 1000)}</small>
                        </div>
                      ))}
                      <div ref={endRef} />
                    </div>
                    <div className={d.compose}>
                      <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault()
                            void send()
                          }
                        }}
                        maxLength={SUPPORT_TEXT_MAX}
                        placeholder={t('Escribe a la persona como «Soporte kywai»…')}
                        aria-label={t('Tu mensaje')}
                        rows={3}
                      />
                      <button type="button" className={d.send} onClick={() => void send()} disabled={busy || !draft.trim()}>
                        {busy ? <LoaderCircle size={15} className={d.spin} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />} {t('Enviar')}
                      </button>
                    </div>
                    <p className={d.fine}>{note ?? t('La persona te lee como «Soporte kywai», nunca con tu nombre ni tu correo. No le pidas claves ni contraseñas.')}</p>
                  </>
                ) : (
                  <p className={d.hint}>{t('Este aviso no viene de una cuenta de kywai Cloud: no se le puede escribir por el chat.')}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
