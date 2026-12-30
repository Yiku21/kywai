import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CircleCheck, Sparkles, X } from 'lucide-react'
import type { WhatsNew } from '@shared/types'
import type { PatchNote } from '@shared/patchNotes'
import { deviceUnseen, noteText, sortForDisplay } from '@shared/patchNotesUtil'
import { useCowork, type SettingsTab } from '@/store/cowork'
import { api, isWeb } from '@/lib/api'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './RemoteAccess.module.css'
import n from './WhatsNewDialog.module.css'
import { lang, t } from '@/lib/i18n'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

/**
 * «Novedades» como notas de parche: al abrir kywai después de una actualización, arriba y en grande lo destacado (con
 * su explicación y un botón para probarlo) y al final, en pequeño, las mejoras y los arreglos. Las notas vienen de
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

/** Colores de la ilustración de cada destacado, por turnos. */
const ART = [n.art1, n.art2, n.art3, n.art4]

export function WhatsNewDialog() {
  const [news, setNews] = useState<WhatsNew | null>(null)
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('novedades')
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
  const version = news.version ?? ''

  return createPortal(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="whats-new-title" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={rz.ref} className={cx(s.dialog, n.dialog)} style={rz.style}>
        <header className={s.head} onDoubleClick={titleDoubleClick(rz)}>
          <Sparkles size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            {version && <div className={n.version}>{t('Versión {v}', { v: version })}</div>}
            <h2 id="whats-new-title" className={s.title}>
              {t('Novedades de kywai')}
            </h2>
            <p className={s.subtitle}>{t('Lo nuevo desde la última vez que abriste kywai')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={close}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {notes ? (
            <div className={n.scroll}>
              {highlights.map((note, i) => {
                const action = noteAction(note)
                return (
                  <article key={note.id} className={n.highlight}>
                    <div className={cx(n.art, ART[i % ART.length])} aria-hidden="true">
                      <Sparkles size={26} />
                    </div>
                    <div className={n.hlText}>
                      <h3 className={n.hlTitle}>{noteText(note.titulo, l)}</h3>
                      {note.texto && <p className={n.hlBody}>{noteText(note.texto, l)}</p>}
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
                    </div>
                  </article>
                )
              })}

              {minor.length > 0 && (
                <section className={cx(n.minor, highlights.length === 0 && n.minorOnly)}>
                  {highlights.length > 0 && <h3 className={n.minorLabel}>{t('Más cambios y arreglos')}</h3>}
                  <ul className={n.minorList}>
                    {minor.map((note) => (
                      <li key={note.id}>
                        <span className={cx(n.badge, note.tipo === 'arreglo' ? n.badgeFix : n.badgeImp)}>{note.tipo === 'arreglo' ? t('Arreglo') : t('Mejora')}</span>
                        <span>{noteText(note.titulo, l)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : news.items.length > 0 ? (
            <ul className={cx(n.scroll, n.oldList)}>
              {news.items.map((item) => (
                <li key={item}>
                  <CircleCheck size={15} aria-hidden="true" className={n.oldIcon} />
                  <span>{item}</span>
                </li>
              ))}
              {news.more > 0 && <li className={n.oldMore}>{t('y {n} cambios más', { n: news.more })}</li>}
            </ul>
          ) : (
            <p className={s.rowHint}>{t('Esta versión trae arreglos internos.')}</p>
          )}

          <div className={n.foot}>
            <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={close}>
              {t('Entendido')}
            </button>
          </div>
        </div>
      </div>
      {rz.grips}
    </div>,
    document.body
  )
}
