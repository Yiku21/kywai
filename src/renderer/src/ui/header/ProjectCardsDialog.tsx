import { useEffect, useMemo, useState } from 'react'
import { Copy, FolderGit2, GitBranch, LoaderCircle, MessageSquarePlus, Search, ShieldAlert, X } from 'lucide-react'
import { countByStatus, continueText, filterCards, agoText, openBranches, statusLabel, STATUS_ORDER, type ProjectCard, type ProjectStatus } from '@shared/projectCard'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { serverNow } from '@/lib/serverClock'
import { useEscape } from '../common/hooks'
import { toBody } from '../common/toBody'
import { cx, errorText } from '../common/util'
import { useComposer } from '../left/composerStore'
import s from './ProjectCardsDialog.module.css'

/** Orden de git para quitar una carpeta de trabajo ya fusionada: se enseña, nunca se ejecuta desde aquí. */
export function removeCommand(path: string): string {
  return `git worktree remove "${path}"`
}

/**
 * Ficha de estado de cada proyecto (30 nov 2026). Solo lee: estado, trabajo a medias, carpetas que ya se pueden quitar y
 * reglas de «no tocar». «Continuar» abre un chat nuevo con el contexto ya escrito, sin enviarlo.
 */
export function ProjectCardsDialog({ onClose }: { onClose: () => void }) {
  const [cards, setCards] = useState<ProjectCard[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statuses, setStatuses] = useState<ProjectStatus[]>([])
  const [onlyLoose, setOnlyLoose] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  useEscape(true, onClose)

  useEffect(() => {
    const a = api
    if (!a) return
    let alive = true
    a.getProjectCards().then(
      (list) => alive && setCards(list),
      (e) => alive && setError(errorText(e))
    )
    return () => {
      alive = false
    }
  }, [])

  const now = serverNow()
  const counts = useMemo(() => countByStatus(cards ?? []), [cards])
  const shown = useMemo(() => filterCards(cards ?? [], { query, statuses, onlyLoose }), [cards, query, statuses, onlyLoose])

  function toggle(st: ProjectStatus): void {
    setStatuses((cur) => (cur.includes(st) ? cur.filter((x) => x !== st) : [...cur, st]))
  }

  /** Abre un chat nuevo en ese proyecto con el contexto escrito en el cuadro, sin enviarlo. */
  async function resume(card: ProjectCard): Promise<void> {
    const a = api
    if (!a || busy) return
    setBusy(card.projectId)
    setError(null)
    try {
      useCowork.getState().loadProjectState(await a.newConversation(card.projectId))
      useCowork.setState({ leftTab: 'chat', drawerOpen: false })
      useComposer.getState().setText(continueText(card, serverNow(), t))
      window.dispatchEvent(new Event('cowork:focus-composer'))
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  function copy(text: string): void {
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(text)
        window.setTimeout(() => setCopied((c) => (c === text ? null : c)), 1800)
      },
      () => undefined
    )
  }

  return toBody(
    <div className={s.backdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.box} role="dialog" aria-modal="true" aria-label={t('Estado de los proyectos')}>
        <div className={s.head}>
          <FolderGit2 size={18} aria-hidden="true" className={s.headIcon} />
          <h2 className={s.title}>{t('Estado de los proyectos')}</h2>
          {cards && <span className={s.sub}>{cards.length === 1 ? t('1 proyecto') : t('{n} proyectos', { n: cards.length })}</span>}
          <button type="button" className={s.close} onClick={onClose} aria-label={t('Cerrar')}>
            <X size={16} />
          </button>
        </div>
        <p className={s.intro}>{t('Solo se lee: kywai mira git y los archivos AGENTS.md o CLAUDE.md de cada carpeta. No cambia ni borra nada.')}</p>
        <div className={s.tools}>
          <label className={s.search}>
            <Search size={15} aria-hidden="true" />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar proyecto, rama o regla…')} aria-label={t('Buscar proyecto, rama o regla')} />
          </label>
          <div className={s.filters} role="group" aria-label={t('Filtrar por estado')}>
            {STATUS_ORDER.map((st) => (
              <button key={st} type="button" className={cx(s.chip, s[`chip_${st}`], statuses.includes(st) && s.chipOn)} aria-pressed={statuses.includes(st)} onClick={() => toggle(st)}>
                {statusLabel(st, t)} <b>{counts[st]}</b>
              </button>
            ))}
            <button type="button" className={cx(s.chip, onlyLoose && s.chipOn)} aria-pressed={onlyLoose} onClick={() => setOnlyLoose((v) => !v)}>
              {t('Con trabajo a medias')}
            </button>
          </div>
        </div>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <div className={s.list}>
          {!cards && !error ? (
            <p className={s.empty}>
              <LoaderCircle size={14} className={s.spin} aria-hidden="true" /> {t('Mirando los proyectos…')}
            </p>
          ) : shown.length === 0 ? (
            <p className={s.empty}>{cards?.length ? t('Ningún proyecto coincide.') : t('Todavía no hay proyectos.')}</p>
          ) : (
            shown.map((c) => {
              const open = openBranches(c)
              const merged = c.hanging.length - open.length
              return (
                <article key={c.projectId} className={s.card} aria-label={c.name}>
                  <header className={s.cardHead}>
                    <span className={cx(s.badge, s[`chip_${c.status}`])}>{statusLabel(c.status, t)}</span>
                    <h3 className={s.name}>{c.name}</h3>
                    <span className={s.ago}>{agoText(c.lastActivityAt, now, t)}</span>
                    <button type="button" className={s.go} onClick={() => void resume(c)} disabled={!!busy} title={t('Abre un chat nuevo en este proyecto con el contexto escrito, sin enviarlo')}>
                      {busy === c.projectId ? <LoaderCircle size={14} className={s.spin} aria-hidden="true" /> : <MessageSquarePlus size={14} aria-hidden="true" />}
                      {t('Continuar')}
                    </button>
                  </header>
                  <p className={s.path}>
                    {c.workDir ? <code>{c.workDir}</code> : t('Sin carpeta de trabajo')}
                    {c.currentBranch && (
                      <span className={s.branchTag}>
                        <GitBranch size={12} aria-hidden="true" /> {c.currentBranch}
                      </span>
                    )}
                  </p>
                  {c.note === 'missing' && <p className={s.note}>{t('La carpeta ya no existe en este equipo.')}</p>}
                  {c.note === 'no-git' && <p className={s.note}>{t('La carpeta no es un repositorio git: solo se sabe cuándo se usó el proyecto.')}</p>}

                  {(open.length > 0 || c.dirtyFiles > 0 || merged > 0) && (
                    <section className={s.block}>
                      <h4>{t('A medias')}</h4>
                      <ul>
                        {open.map((b) => (
                          <li key={b.name}>
                            <code>{b.name}</code> — {b.ahead === 1 ? t('1 commit sin fusionar') : t('{n} commits sin fusionar', { n: b.ahead })}, {agoText(b.lastAt, now, t)}
                            {b.subject ? <span className={s.subject}> · {b.subject}</span> : null}
                          </li>
                        ))}
                        {c.dirtyFiles > 0 && <li>{c.dirtyFiles === 1 ? t('1 archivo con cambios sin guardar') : t('{n} archivos con cambios sin guardar', { n: c.dirtyFiles })}</li>}
                        {merged > 0 && <li className={s.muted}>{merged === 1 ? t('1 rama más ya parece fusionada (su remoto se borró)') : t('{n} ramas más ya parecen fusionadas (su remoto se borró)', { n: merged })}</li>}
                      </ul>
                    </section>
                  )}

                  {c.cleanable.length > 0 && (
                    <section className={s.block}>
                      <h4>{t('Carpetas que se pueden quitar')}</h4>
                      <p className={s.muted}>{t('Ya están fusionadas y sin cambios. kywai no borra nada desde aquí: copia la orden y ejecútala tú si quieres.')}</p>
                      <ul>
                        {c.cleanable.map((f) => (
                          <li key={f.path} className={s.folder}>
                            <code>{f.path}</code>
                            <button type="button" className={s.copy} onClick={() => copy(removeCommand(f.path))}>
                              <Copy size={12} aria-hidden="true" /> {copied === removeCommand(f.path) ? t('Copiada') : t('Copiar orden')}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {c.folders.length > c.cleanable.length && (
                    <p className={s.muted}>
                      {t('Otras carpetas de trabajo siguen vivas: {n}.', { n: c.folders.length - c.cleanable.length })}
                    </p>
                  )}

                  {c.rules.length > 0 && (
                    <section className={s.block}>
                      <h4>
                        <ShieldAlert size={13} aria-hidden="true" /> {t('No tocar')} <span className={s.muted}>({c.rulesFrom.join(', ')})</span>
                      </h4>
                      <ul>
                        {c.rules.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </article>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
