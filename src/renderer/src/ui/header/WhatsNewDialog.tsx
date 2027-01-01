import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CircleCheck, X } from 'lucide-react'
import type { WhatsNew } from '@shared/types'
import type { PatchNote } from '@shared/patchNotes'
import { deviceUnseen, noteText, sortForDisplay } from '@shared/patchNotesUtil'
import { useCowork, type SettingsTab } from '@/store/cowork'
import { api, isWeb } from '@/lib/api'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './RemoteAccess.module.css'
import n from './WhatsNewDialog.module.css'
import { lang, locale, t } from '@/lib/i18n'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { DibujoNota, IconoNota } from './DibujoNota'

/**
 * «Novedades» como notas de parche: al abrir kywai después de una actualización, a la izquierda el índice de lo
 * destacado y a la derecha el dibujo y la explicación de lo que se elige (con un botón para probarlo); al final del índice,
 * las mejoras y los arreglos (maqueta «Índice y vista», que eligió el equipo el 31 dic 2026). Las notas vienen de
 * src/shared/patchNotes.ts. Sale una sola vez por nota (al cerrar se apuntan como vistas). No sale en el asistente.
 * En el navegador y en el cliente de escritorio (también el de kywai cloud) se piden al servidor y cada dispositivo
 * apunta en su navegador cuáles vio.
 */

/** Antes se apuntaba la versión vista; ahora, los id de las notas vistas. */
const OLD_SEEN_KEY = 'kywai.novedades.vista'
const SEEN_KEY = 'kywai.novedades.notas'

function seenOnDevice(): string[] | null {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : null
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

function markSeenOnDevice(news: WhatsNew): void {
  try {
    if (news.notes) {
      const ids = [...new Set([...news.notes.map((x) => x.id), ...(seenOnDevice() ?? [])])].slice(0, 2000)
      localStorage.setItem(SEEN_KEY, JSON.stringify(ids))
    } else localStorage.setItem(OLD_SEEN_KEY, news.to)
  } catch {
    // Sin almacenamiento (ventana privada): volverá a salir la próxima vez, no pasa nada.
  }
}

/** Web y cliente: las notas del servidor que este dispositivo no ha visto. */
async function deviceNews(): Promise<WhatsNew | null> {
  const news = await api!.latestWhatsNew()
  if (!news || news.failed) return null
  let old: string | null = null
  try {
    old = localStorage.getItem(OLD_SEEN_KEY)
  } catch {
    // Sin almacenamiento.
  }
  if (news.notes) {
    const { fresh, firstTime } = deviceUnseen(news.notes, seenOnDevice(), old)
    // Primera vez en este dispositivo (recién descargada o primer inicio de sesión): nada de novedades, todo visto.
    if (firstTime) markSeenOnDevice(news)
    return fresh.length ? { ...news, notes: fresh } : null
  }
  // Un servidor que aún no sabe de notas: la lista de títulos de siempre.
  return news.items.length && old !== news.to ? news : null
}

const TABS: SettingsTab[] = ['general', 'look', 'sound', 'pc', 'agents', 'extensions', 'connection', 'advanced', 'about']

/** Lo que abre el botón de un destacado (null si no tiene o no se reconoce). */
function noteAction(note: PatchNote): (() => void) | null {
  const target = note.abrir
  if (!target) return null
  if (target.startsWith('ajustes:')) {
    const tab = target.slice('ajustes:'.length) as SettingsTab
    return TABS.includes(tab) ? () => useCowork.setState({ settingsTab: tab }) : null
  }
  if (/^https:\/\//.test(target)) return () => void api?.openExternal(target)
  return null
}

/** «31 de diciembre», en el idioma de la app: el día de la novedad más nueva. */
function diaDe(notes: PatchNote[]): string {
  const fecha = notes.map((x) => x.fecha).sort().at(-1)
  const [y, m, d] = (fecha ?? '').split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) : ''
}

/** Lo elegido en el índice cuando no es un destacado: los cambios pequeños. */
const RESTO = 'resto'

export function WhatsNewDialog() {
  const [news, setNews] = useState<WhatsNew | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('novedades-indice')
  // En la web, en kywai Cloud y en la ventana de kywai 2.0 (Tauri) no hay asistente de configuración, así que setupDone
  // puede no ponerse nunca: allí basta con que la configuración haya cargado (como la introducción, IntroTour.tsx).
  const ready = useCowork((st) => (isWeb || (st.hasBackend && !!st.config.setupDone)) && st.configLoaded && !st.setupOpen)

  useEffect(() => {
    if (!ready || !api) return
    let alive = true
    // Un poco después de abrir, para no taparlo todo mientras carga.
    const timer = window.setTimeout(() => {
      ;(isWeb ? deviceNews() : api!.getWhatsNew()).then(
        (x) => alive && setNews(x),
        () => undefined
      )
    }, 1500)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [ready])

  useEffect(() => {
    if (!news) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [news])

  function close(): void {
    if (isWeb) {
      if (news) markSeenOnDevice(news)
    } else void api?.markWhatsNewSeen().catch(() => undefined)
    setNews(null)
  }

  if (!news) return null
  const l = lang()
  const notes = news.notes ? sortForDisplay(news.notes) : null
  const highlights = notes?.filter((x) => x.tipo === 'destacado') ?? []
  const minor = notes?.filter((x) => x.tipo !== 'destacado') ?? []
  const subtitle = [news.version && t('Versión {v}', { v: news.version }), notes && diaDe(notes)].filter(Boolean).join(' · ')
  // Con una sola cosa que enseñar no hace falta índice.
  const withIndex = highlights.length + (minor.length ? 1 : 0) > 1
  const current = chosen === RESTO ? undefined : (highlights.find((x) => x.id === chosen) ?? highlights[0])
  const action = current ? noteAction(current) : null

  const heading = (
    <div className={n.heading}>
      <h2 id="whats-new-title" className={n.title}>
        {t('Novedades de kywai')}
      </h2>
      {subtitle && <p className={n.subtitle}>{subtitle}</p>}
    </div>
  )

  return createPortal(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="whats-new-title" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={rz.ref} className={cx(s.dialog, n.window, !withIndex && n.single)} style={rz.style} onDoubleClick={titleDoubleClick(rz)}>
        {withIndex && (
          <nav className={n.index} aria-labelledby="whats-new-title">
            {heading}
            <div className={n.indexList} data-sweep>
              {highlights.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  className={n.item}
                  aria-label={noteText(note.titulo, l)}
                  aria-current={note === current ? 'true' : undefined}
                  onClick={() => setChosen(note.id)}
                >
                  <DibujoNota nota={note} className={n.thumb} />
                  <span className={n.itemText}>{noteText(note.titulo, l)}</span>
                </button>
              ))}
              {minor.length > 0 && (
                <button type="button" className={cx(n.item, n.itemRest)} aria-current={current ? undefined : 'true'} onClick={() => setChosen(RESTO)}>
                  {t('Más cambios y arreglos')}
                </button>
              )}
            </div>
          </nav>
        )}

        <div className={n.view}>
          <div key={current?.id ?? RESTO} className={n.viewScroll}>
            {current && <DibujoNota nota={current} className={n.picture} />}
            <div className={cx(n.viewText, !current && n.viewTextOnly)}>
              {!withIndex && heading}
              {current ? (
                <>
                  <h3 className={n.viewTitle}>{noteText(current.titulo, l)}</h3>
                  {current.texto && <p className={n.viewBody}>{noteText(current.texto, l)}</p>}
                  {action && (
                    <button
                      type="button"
                      className={n.try}
                      onClick={() => {
                        close()
                        action()
                      }}
                    >
                      {t('Probarlo')}
                      <ArrowRight size={13} aria-hidden="true" />
                    </button>
                  )}
                </>
              ) : minor.length > 0 ? (
                <>
                  {withIndex && <h3 className={n.viewTitle}>{t('Más cambios y arreglos')}</h3>}
                  <ul className={n.changes}>
                    {minor.map((note) => (
                      <li key={note.id}>
                        <IconoNota nota={note} />
                        <span>
                          <span className={n.changeTitle}>{noteText(note.titulo, l)}</span>
                          {note.texto && <span className={n.changeBody}>{noteText(note.texto, l)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : news.items.length > 0 ? (
                <ul className={n.changes}>
                  {news.items.map((item) => (
                    <li key={item}>
                      <CircleCheck size={18} strokeWidth={1.7} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                  {news.more > 0 && <li className={n.changesMore}>{t('y {n} cambios más', { n: news.more })}</li>}
                </ul>
              ) : (
                <p className={n.viewBody}>{t('Esta versión trae arreglos internos.')}</p>
              )}
            </div>
          </div>
          <div className={n.viewFoot}>
            <button type="button" className={cx(u.btn, n.ok)} onClick={close}>
              {t('Entendido')}
            </button>
          </div>
        </div>

        <div className={n.corner}>
          <MaxButton rz={rz} className={n.cornerBtn} />
          <button type="button" className={cx(u.iconBtn, n.cornerBtn)} aria-label={t('Cerrar')} onClick={close}>
            <X size={18} />
          </button>
        </div>
      </div>
      {rz.grips}
    </div>,
    document.body
  )
}
