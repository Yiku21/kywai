import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, LifeBuoy, RotateCcw, Search, SendHorizontal, X } from 'lucide-react'
import { AYUDA_FRENTE, AYUDA_FUNCIONES, AYUDA_GRUPOS, AYUDA_VENTAJAS, ORDENES_GRUPOS, tx, type AyudaFuncion } from '@shared/ayuda'
import { visibleCommands, type ChatCommand } from '@shared/chatCommands'
import { useCowork, type SettingsTab } from '@/store/cowork'
import { api, clientBridge } from '@/lib/api'
import { lang, t } from '@/lib/i18n'
import { respuestaLocal, type AyudaTurno } from '@shared/ayudaBot'
import { CoordinatorBird } from '../common/AgentBits'
import { MarkdownView } from '../common/MarkdownView'
import { cx } from '../common/util'
import { useEscape } from '../common/hooks'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import u from '../common/ui.module.css'
import s from './RemoteAccess.module.css'
import h from './HelpDialog.module.css'

/**
 * «Ayuda y guía»: un apartado por función (qué es y cómo se usa, paso a paso), todas las órdenes «/» y «Por qué kywai».
 * Los textos están en src/shared/ayuda.ts (la fuente única: la web dice lo mismo); las órdenes salen de la lista del
 * «/» del chat (chatCommands.ts), así que una orden nueva aparece aquí sola.
 */

type Tab = 'funciones' | 'ordenes' | 'porque'

const SETTINGS_TABS: SettingsTab[] = ['general', 'look', 'sound', 'pc', 'agents', 'connectors', 'extensions', 'connection', 'advanced', 'about']

/** Para buscar sin tildes ni mayúsculas. */
const fold = (x: string): string => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Lo que abre el botón «Abrirlo» de una función (null si no hay o aquí no existe esa sección). */
function openAction(f: AyudaFuncion, hasBackend: boolean): (() => void) | null {
  const target = f.abrir
  if (!target) return null
  if (target === 'amigos') return () => useCowork.setState({ friendsOpen: true })
  if (!target.startsWith('ajustes:')) return null
  const tab = target.slice('ajustes:'.length) as SettingsTab
  if (!SETTINGS_TABS.includes(tab)) return null
  if (tab === 'pc' && !clientBridge()?.lendState) return null
  if (tab !== 'general' && tab !== 'look' && tab !== 'sound' && tab !== 'connection' && tab !== 'about' && tab !== 'advanced' && !hasBackend) return null
  return () => useCowork.setState({ settingsTab: tab })
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('funciones')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const hasBackend = useCowork((st) => st.hasBackend)
  const rz = useResizableWin('ayuda')
  const [chat, setChat] = useState<Array<AyudaTurno & { fuente?: 'agente' | 'base'; agente?: string }>>([])
  const [draft, setDraft] = useState('')
  const [pensando, setPensando] = useState(false)
  const thread = useRef<HTMLDivElement>(null)
  const ask = async (texto: string): Promise<void> => {
    const question = texto.trim()
    if (!question || pensando) return
    const history = chat.map(({ quien, texto: x }) => ({ quien, texto: x }))
    setChat((c) => [...c, { quien: 'usuario', texto: question }])
    setDraft('')
    setPensando(true)
    try {
      // Con el motor, contesta quien coordina con la base de conocimiento; sin él (o si falla), la propia base.
      const r = api?.askKywaiHelp ? await api.askKywaiHelp({ question, history, lang: lang() }) : { text: respuestaLocal(question, lang(), t), source: 'base' as const }
      setChat((c) => [...c, { quien: 'robot', texto: r.text, fuente: r.source, agente: r.agent }])
    } catch {
      setChat((c) => [...c, { quien: 'robot', texto: respuestaLocal(question, lang(), t), fuente: 'base' }])
    } finally {
      setPensando(false)
    }
  }
  // Una respuesta nueva se lee desde su principio; la pregunta o el «Pensando…», desde abajo.
  useEffect(() => {
    const box = thread.current
    if (!box) return
    const last = chat[chat.length - 1]
    const bubble = box.querySelectorAll<HTMLElement>('[data-bubble]')[chat.length - 1]
    box.scrollTop = last?.quien === 'robot' && !pensando && bubble ? Math.max(0, bubble.offsetTop - 4) : box.scrollHeight
  }, [chat, pensando])
  useEscape(true, onClose)
  const l = lang()
  const q = fold(query.trim())
  const words = q.split(/\s+/).filter(Boolean)

  // Cada función con todo su texto (en tu idioma y en español, para que también se encuentre por lo escrito en español).
  const searchable = useMemo(
    () =>
      AYUDA_FUNCIONES.map((f) => ({
        f,
        text: fold([tx(f.titulo, l), tx(f.que, l), ...f.pasos.map((p) => tx(p, l)), f.titulo[0], f.buscar ?? ''].join(' '))
      })),
    [l]
  )
  const found = words.length ? searchable.filter((x) => words.every((w) => x.text.includes(w))).map((x) => x.f) : AYUDA_FUNCIONES
  const foundIds = new Set(found.map((f) => f.id))

  const commands = useMemo(() => {
    const byName = new Map(visibleCommands().map((c) => [c.name, c] as const))
    return ORDENES_GRUPOS.map((g) => ({
      g,
      items: g.nombres.map((n) => byName.get(n)).filter((c): c is ChatCommand => !!c)
    }))
  }, [])
  const cmdText = (c: ChatCommand): string => fold([c.name, ...c.aliases, t(c.description), c.description].join(' '))
  const cmdGroups = commands
    .map(({ g, items }) => ({ g, items: words.length ? items.filter((c) => words.every((w) => cmdText(c).includes(w))) : items }))
    .filter((x) => x.items.length > 0)
  const cmdCount = cmdGroups.reduce((n, x) => n + x.items.length, 0)

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'funciones', label: t('Funciones') },
    { id: 'ordenes', label: t('Órdenes «/»') },
    { id: 'porque', label: t('Por qué kywai') }
  ]

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="help-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(s.dialog, h.dialog)} style={rz.style}>
        <header className={s.head} onDoubleClick={titleDoubleClick(rz)}>
          <LifeBuoy size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="help-title" className={s.title}>
              {t('Ayuda y guía')}
            </h2>
            <p className={s.subtitle}>{t('Todo lo que puede hacer kywai y cómo se usa, paso a paso.')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={h.tools}>
          <div className={cx(h.tabs)} role="tablist" aria-label={t('Ayuda y guía')}>
            {tabs.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} className={cx(h.tab, tab === x.id && h.tabOn)} onClick={() => setTab(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
          {tab !== 'porque' && (
            <div className={h.search}>
              <Search size={15} aria-hidden="true" className={h.searchIcon} />
              <input
                type="search"
                className={h.searchInput}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Buscar una función o una orden…')}
                aria-label={t('Buscar una función o una orden…')}
                autoFocus
              />
            </div>
          )}
        </div>

        <div className={cx(h.scroll, chat.length > 0 && h.scrollShort)}>
          {tab === 'funciones' &&
            (found.length === 0 ? (
              <p className={h.empty}>{t('No hay nada que coincida con «{q}». Prueba con otra palabra.', { q: query.trim() })}</p>
            ) : (
              <>
                {!words.length && <p className={h.count}>{t('kywai tiene {n} funciones y {m} órdenes «/».', { n: AYUDA_FUNCIONES.length, m: visibleCommands().length })}</p>}
                {AYUDA_GRUPOS.map((g) => {
                  const list = AYUDA_FUNCIONES.filter((f) => f.grupo === g.id && foundIds.has(f.id))
                  if (!list.length) return null
                  return (
                    <section key={g.id} className={h.group} aria-label={tx(g.titulo, l)}>
                      <h3 className={h.groupTitle}>{tx(g.titulo, l)}</h3>
                      {list.map((f) => {
                        const isOpen = open === f.id || (words.length > 0 && found.length <= 3)
                        const action = openAction(f, hasBackend)
                        return (
                          <article key={f.id} className={cx(h.feature, isOpen && h.featureOpen)}>
                            <button type="button" className={h.featureHead} aria-expanded={isOpen} onClick={() => setOpen(open === f.id ? null : f.id)}>
                              <ChevronRight size={16} aria-hidden="true" className={cx(h.chevron, isOpen && h.chevronOpen)} />
                              <span className={h.featureTitle}>{tx(f.titulo, l)}</span>
                              {f.solo === 'nube' && <span className={h.badge}>{t('Solo en kywai Cloud')}</span>}
                            </button>
                            {isOpen && (
                              <div className={h.featureBody}>
                                <p className={h.what}>{tx(f.que, l)}</p>
                                <p className={h.stepsLabel}>{t('Cómo se usa')}</p>
                                <ol className={h.steps}>
                                  {f.pasos.map((p, i) => (
                                    <li key={i}>{tx(p, l)}</li>
                                  ))}
                                </ol>
                                {f.nota && <p className={h.note}>{tx(f.nota, l)}</p>}
                                {action && (
                                  <button
                                    type="button"
                                    className={h.open}
                                    onClick={() => {
                                      onClose()
                                      action()
                                    }}
                                  >
                                    {t('Abrirlo')}
                                    <ArrowRight size={13} aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        )
                      })}
                    </section>
                  )
                })}
              </>
            ))}

          {tab === 'ordenes' &&
            (cmdCount === 0 ? (
              <p className={h.empty}>{t('No hay nada que coincida con «{q}». Prueba con otra palabra.', { q: query.trim() })}</p>
            ) : (
              <>
                <p className={h.count}>{t('Escribe «/» en el chat para ver esta lista; además salen tus plantillas y las órdenes de tus mods.')}</p>
                {cmdGroups.map(({ g, items }) => (
                  <section key={g.id} className={h.group} aria-label={tx(g.titulo, l)}>
                    <h3 className={h.groupTitle}>{tx(g.titulo, l)}</h3>
                    <div className={h.cmdList}>
                      {items.map((c) => (
                        <div key={c.name} className={h.cmd}>
                          <span className={h.cmdName}>
                            /{c.name}
                            {c.args && <span className={h.cmdArgs}> {t(c.args)}</span>}
                          </span>
                          <span className={h.cmdText}>
                            {t(c.description)}
                            {c.aliases.length > 0 && <span className={h.cmdAlias}>{t('También vale: {list}', { list: c.aliases.map((a) => `/${a}`).join(' ') })}</span>}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </>
            ))}

          {tab === 'porque' && (
            <>
              <p className={h.whyIntro}>{t('Lo que hace distinta a kywai. Todo esto existe hoy y lo puedes comprobar en la propia app.')}</p>
              <div className={h.why}>
                {AYUDA_VENTAJAS.map((v) => (
                  <article key={v.id} className={h.card}>
                    <h3 className={h.cardTitle}>{tx(v.titulo, l)}</h3>
                    <p className={h.cardText}>{tx(v.texto, l)}</p>
                  </article>
                ))}
              </div>
              <h3 className={h.groupTitle}>{t('Si usas otra cosa hoy')}</h3>
              <div className={h.why}>
                {AYUDA_FRENTE.map((v) => (
                  <article key={v.id} className={h.card}>
                    <h3 className={h.cardTitle}>{tx(v.titulo, l)}</h3>
                    <p className={h.cardText}>{tx(v.texto, l)}</p>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>

        <section className={h.robot} aria-label={t('Pregúntale al robot de kywai')}>
          <div className={h.robotHead}>
            <CoordinatorBird size={30} />
            <div className={h.robotTitles}>
              <h3 className={h.robotTitle}>{t('Pregúntale al robot de kywai')}</h3>
              <p className={h.robotSub}>{t('Contesta con lo que sabe kywai. Es solo ayuda de uso: no hace tareas.')}</p>
            </div>
            {chat.length > 0 && (
              <button type="button" className={cx(u.iconBtn, h.robotReset)} aria-label={t('Empezar de nuevo')} title={t('Empezar de nuevo')} disabled={pensando} onClick={() => setChat([])}>
                <RotateCcw size={15} />
              </button>
            )}
          </div>
          {chat.length > 0 && (
            <div ref={thread} className={h.thread} role="log" aria-live="polite">
              {chat.map((m, i) => (
                <div key={i} data-bubble className={cx(h.bubble, m.quien === 'usuario' ? h.bubbleMe : h.bubbleBot)}>
                  {m.quien === 'robot' ? <MarkdownView text={m.texto} /> : m.texto}
                  {m.quien === 'robot' && m.fuente && (
                    <span className={h.bubbleSource}>{m.fuente === 'agente' ? t('Contestado por {agent}', { agent: m.agente ?? 'kywai' }) : t('Respuesta de la guía de kywai')}</span>
                  )}
                </div>
              ))}
              {pensando && <div className={cx(h.bubble, h.bubbleBot, h.bubbleWait)}>{t('Pensando…')}</div>}
            </div>
          )}
          {chat.length === 0 && (
            <div className={h.suggest}>
              {[t('¿Cómo hablo con kywai por voz?'), t('¿Cómo conecto Telegram?'), t('¿Qué órdenes «/» hay para vídeo?')].map((q) => (
                <button key={q} type="button" className={h.chip} onClick={() => void ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          <form
            className={h.askRow}
            onSubmit={(e) => {
              e.preventDefault()
              void ask(draft)
            }}
          >
            <input
              type="text"
              className={h.askInput}
              value={draft}
              maxLength={600}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('Escribe tu duda…')}
              aria-label={t('Escribe tu duda…')}
            />
            <button type="submit" className={h.askSend} disabled={pensando || !draft.trim()} aria-label={t('Enviar')} title={t('Enviar')}>
              <SendHorizontal size={16} aria-hidden="true" />
            </button>
          </form>
          {chat.length === 0 && <p className={h.foot}>{t('¿Algo no está claro? «Ver la introducción» y «Reportar un problema…» están en el menú ⚙.')}</p>}
        </section>
      </div>
      {rz.grips}
    </div>
  )
}
