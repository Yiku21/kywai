import { useState } from 'react'
import { ChevronRight, CircleCheck, CircleX, ExternalLink, LoaderCircle, Plus, RefreshCw, Wrench } from 'lucide-react'
import { MAX_BOARD_TEXT } from '@shared/board'
import type { RepoIssue, RepoPr, RepoTareas } from '@shared/types'
import { api, isEscritorio, isWeb } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './RepoPanel.module.css'

/**
 * «GitHub y Linear» en el Tablero (ideas de Orca): los PR abiertos del repositorio con su CI y sus comentarios
 * («Arreglar el CI» deja el encargo en «Por hacer») y las incidencias de GitHub y de Linear para pasarlas al tablero.
 * Solo lee: nada se escribe en GitHub ni en Linear.
 */
export function RepoPanel({ projectId, onAdd }: { projectId: string; onAdd: (text: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<RepoTareas | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<Set<string>>(new Set())

  const load = (): void => {
    if (!api?.repoTareas || loading) return
    setLoading(true)
    setError(null)
    api
      .repoTareas(projectId)
      .then(setData, (e) => setError(errorText(e)))
      .finally(() => setLoading(false))
  }
  const toggle = (): void => {
    const next = !open
    setOpen(next)
    if (next && !data) load()
  }
  const add = async (id: string, text: string): Promise<void> => {
    if (await onAdd(text.slice(0, MAX_BOARD_TEXT))) setAdded((a) => new Set(a).add(id))
  }

  if (!api?.repoTareas) return null
  const issues = data ? [...data.github.issues, ...data.linear.issues] : []
  return (
    <section className={s.panel} aria-label={t('GitHub y Linear')}>
      <div className={s.head}>
        <button type="button" className={s.toggle} aria-expanded={open} onClick={toggle}>
          <ChevronRight size={14} className={cx(s.chev, open && s.chevOpen)} aria-hidden="true" />
          {t('GitHub y Linear')}
          {data?.github.repo && <span className={s.repo}>{data.github.repo}</span>}
        </button>
        {open && (
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} onClick={load} disabled={loading} aria-label={t('Actualizar')} title={t('Actualizar')}>
            {loading ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
          </button>
        )}
      </div>
      {open && (
        <div className={s.body}>
          {error && <p className={s.error}>{error}</p>}
          {!data && loading && <p className={s.note}>{t('Cargando…')}</p>}
          {data && (
            <>
              <h4 className={s.sub}>{t('Pull requests abiertos')}</h4>
              {data.github.error ? (
                <p className={s.note}>{data.github.error}</p>
              ) : data.github.prs.length === 0 ? (
                <p className={s.note}>{t('No hay pull requests abiertos.')}</p>
              ) : (
                <ul className={s.list}>
                  {data.github.prs.map((pr) => (
                    <PrRow key={pr.number} pr={pr} added={added.has(`pr${pr.number}`)} onFix={() => void add(`pr${pr.number}`, pr.fixText!)} />
                  ))}
                </ul>
              )}
              <h4 className={s.sub}>{t('Incidencias abiertas')}</h4>
              {issues.length === 0 ? (
                <p className={s.note}>{t('No hay incidencias abiertas.')}</p>
              ) : (
                <ul className={s.list}>
                  {issues.map((i) => (
                    <IssueRow key={`${i.source}${i.key}`} issue={i} added={added.has(`${i.source}${i.key}`)} onAdd={() => void add(`${i.source}${i.key}`, i.cardText ?? `${i.key}: ${i.title}\n${i.url}`)} />
                  ))}
                </ul>
              )}
              <LinearKey linear={data.linear} onChange={load} />
            </>
          )}
        </div>
      )}
    </section>
  )
}

function PrRow({ pr, added, onFix }: { pr: RepoPr; added: boolean; onFix: () => void }) {
  const state = pr.failing.length
    ? t('{n} comprobación(es) fallan', { n: pr.failing.length })
    : pr.pending
      ? t('{n} comprobación(es) en marcha', { n: pr.pending })
      : pr.checks
        ? t('CI en verde')
        : t('Sin comprobaciones')
  return (
    <li className={s.row}>
      <span className={s.icon} aria-hidden="true">
        {pr.failing.length ? <CircleX size={14} className={s.bad} /> : pr.pending ? <LoaderCircle size={14} className={u.spin} /> : <CircleCheck size={14} className={s.good} />}
      </span>
      <span className={s.main}>
        <a href={pr.url} target="_blank" rel="noreferrer" className={s.title}>
          #{pr.number} {pr.title}
          <ExternalLink size={11} aria-hidden="true" />
        </a>
        <span className={s.meta}>
          {pr.draft ? `${t('Borrador')} · ` : ''}
          {state}
          {pr.comments.length ? ` · ${t('{n} comentario(s) de revisión', { n: pr.comments.length })}` : ''}
        </span>
      </span>
      {pr.fixText && (
        <button type="button" className={cx(u.btn, u.btnSm, !added && u.btnPrimary)} disabled={added} onClick={onFix} title={t('Deja en «Por hacer» el encargo de arreglar lo que falla y lo que piden los comentarios; el equipo lo coge solo')}>
          <Wrench size={13} aria-hidden="true" />
          {added ? t('En «Por hacer»') : t('Arreglar el CI')}
        </button>
      )}
    </li>
  )
}

function IssueRow({ issue, added, onAdd }: { issue: RepoIssue; added: boolean; onAdd: () => void }) {
  return (
    <li className={s.row}>
      <span className={cx(s.badge, issue.source === 'linear' && s.badgeLinear)}>{issue.source === 'linear' ? 'Linear' : 'GitHub'}</span>
      <span className={s.main}>
        <a href={issue.url} target="_blank" rel="noreferrer" className={s.title}>
          {issue.key} {issue.title}
          <ExternalLink size={11} aria-hidden="true" />
        </a>
        {issue.state && <span className={s.meta}>{issue.state}</span>}
      </span>
      <button type="button" className={cx(u.btn, u.btnSm)} disabled={added} onClick={onAdd}>
        <Plus size={13} aria-hidden="true" />
        {added ? t('En «Por hacer»') : t('Al tablero')}
      </button>
    </li>
  )
}

/** La clave personal de Linear: se escribe solo desde la app de este equipo y se guarda cifrada. */
function LinearKey({ linear, onChange }: { linear: RepoTareas['linear']; onChange: () => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canWrite = !!api?.setLinearKey && (!isWeb || isEscritorio)
  const save = (value: string | null): void => {
    if (!api?.setLinearKey || busy) return
    setBusy(true)
    setError(null)
    api
      .setLinearKey(value)
      .then(
        () => {
          setKey('')
          onChange()
        },
        (e) => setError(errorText(e))
      )
      .finally(() => setBusy(false))
  }
  return (
    <div className={s.linear}>
      {linear.error && <p className={s.error}>{linear.error}</p>}
      {linear.connected ? (
        canWrite && (
          <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={busy} onClick={() => save(null)}>
            {t('Desconectar Linear')}
          </button>
        )
      ) : canWrite ? (
        <form
          className={s.linearForm}
          onSubmit={(e) => {
            e.preventDefault()
            if (key.trim()) save(key.trim())
          }}
        >
          <input
            type="password"
            className={s.input}
            value={key}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('Clave personal de API de Linear (lin_api_…)')}
            aria-label={t('Clave personal de API de Linear')}
            onChange={(e) => setKey(e.target.value)}
          />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={busy || !key.trim()}>
            {t('Conectar Linear')}
          </button>
        </form>
      ) : (
        <p className={s.note}>{t('Para ver tus incidencias de Linear, conecta tu clave desde la app de kywai del equipo.')}</p>
      )}
      {error && <p className={s.error}>{error}</p>}
      {!linear.connected && canWrite && <p className={s.note}>{t('Créala en Linear → Ajustes → Seguridad y acceso → Claves de API personales. Se guarda cifrada en este equipo y solo se usa para leer tus incidencias.')}</p>}
    </div>
  )
}
