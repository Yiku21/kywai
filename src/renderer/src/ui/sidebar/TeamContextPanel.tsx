import { useCallback, useEffect, useState } from 'react'
import type { TeamContext, TeamNote, TeamNoteAction, TeamNoteKind } from '@shared/teamContext'
import { emptyTeamContext, TEAM_NOTE_KINDS, TEAM_NOTE_TEXT_MAX, TEAM_NOTE_TITLE_MAX } from '@shared/teamContext'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import d from './TeamBoardPanel.module.css'
import c from './TeamContextPanel.module.css'

/** Cada cuánto se vuelve a pedir el contexto mientras está abierto. */
const REFRESH_MS = 5_000

const KIND: Record<TeamNoteKind, () => string> = {
  decision: () => t('Decisión'),
  resumen: () => t('Resumen'),
  archivo: () => t('Archivo de contexto')
}

type NoteAction = Exclude<TeamNoteAction, 'crear' | 'caducar'>

/** Lo que se puede hacer con una nota según su estado y de quién es (el portal vuelve a comprobarlo). */
export function noteActions(note: TeamNote, canWrite: boolean, owner: boolean): NoteAction[] {
  if (!canWrite) return []
  if (note.estado === 'propuesta') return owner ? ['aprobar', 'rechazar'] : note.mia ? ['borrar'] : []
  const out: NoteAction[] = []
  if (note.caducada && (owner || note.mia)) out.push('confirmar')
  if (owner || note.mia) out.push('borrar')
  return out
}

const ACTION_LABEL: Record<NoteAction, () => string> = {
  aprobar: () => t('Aprobar'),
  rechazar: () => t('Rechazar'),
  confirmar: () => t('Sigue valiendo'),
  borrar: () => t('Borrar')
}

/** «Programar en equipo»: el contexto compartido (decisiones, resúmenes y archivos de contexto que fija el dueño). */
export function TeamContextPanel({ projectId, canWrite, owner }: { projectId: string; canWrite: boolean; owner: boolean }) {
  const [ctx, setCtx] = useState<TeamContext>(emptyTeamContext())
  const [kind, setKind] = useState<TeamNoteKind>('decision')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [path, setPath] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!api?.teamContextGet) return
    try {
      setCtx(await api.teamContextGet(projectId))
      setError(null)
    } catch (e) {
      setError(errorText(e))
    }
  }, [projectId])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  const run = async (fn: () => Promise<{ ok: boolean; aviso: string; context: TeamContext }>, after?: () => void) => {
    setBusy(true)
    try {
      const r = await fn()
      setCtx(r.context)
      setNote(r.aviso || null)
      setError(r.ok ? null : r.aviso)
      if (r.ok) after?.()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(
      () => api!.teamContextAct(projectId, { accion: 'crear', tipo: kind, titulo: title, texto: text, ruta: path }),
      () => {
        setTitle('')
        setText('')
        setPath('')
      }
    )

  const ready = title.trim() && (kind === 'archivo' ? path.trim() : text.trim())
  const proposals = ctx.notas.filter((n) => n.estado === 'propuesta')
  const fixed = ctx.notas.filter((n) => n.estado === 'fijada')

  const card = (n: TeamNote) => (
    <article key={n.id} className={cx(d.card, n.mia && d.mine, n.caducada && c.stale)}>
      <span className={c.kind}>
        {KIND[n.tipo]()}
        {n.caducada && <span className={c.badge}>{t('Caducó')}</span>}
      </span>
      <strong>{n.titulo}</strong>
      {n.ruta && <code className={c.path}>{n.ruta}</code>}
      {n.texto && <span className={c.text}>{n.texto}</span>}
      {n.caducada && <span className={d.who}>{t('El archivo cambió desde que se escribió: comprueba que sigue valiendo.')}</span>}
      <span className={d.who}>{n.mia ? t('La escribiste tú') : t('De {name}', { name: n.autor.nombre })}</span>
      <div className={d.actions}>
        {noteActions(n, canWrite, owner).map((a) => (
          <button key={a} type="button" className={cx(d.btn, a === 'aprobar' && d.primary)} disabled={busy} onClick={() => void run(() => api!.teamContextAct(projectId, { accion: a, id: n.id }))}>
            {ACTION_LABEL[a]()}
          </button>
        ))}
      </div>
    </article>
  )

  return (
    <div className={d.wrap}>
      <p className={d.empty}>
        {owner
          ? t('Lo que fijes aquí lo ven todas las personas del proyecto y sus agentes. Lo que propongan los demás espera tu aprobación.')
          : t('Lo que fija el dueño para todo el equipo. Puedes proponer una nota: el dueño decide si se fija.')}
      </p>
      <label className={c.toggle}>
        <input type="checkbox" checked={ctx.agentes} disabled={busy} onChange={(e) => void api?.teamContextSetAgents(projectId, e.target.checked).then(setCtx)} />
        <span>{t('Mis agentes pueden leer este contexto')}</span>
      </label>
      {canWrite && (
        <form
          className={c.form}
          onSubmit={(e) => {
            e.preventDefault()
            if (ready) void create()
          }}
        >
          <div className={d.add}>
            <select className={c.select} value={kind} onChange={(e) => setKind(e.target.value as TeamNoteKind)} aria-label={t('Tipo de nota')}>
              {TEAM_NOTE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND[k]()}
                </option>
              ))}
            </select>
            <input className={d.input} value={title} maxLength={TEAM_NOTE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder={t('Título')} aria-label={t('Título')} />
          </div>
          <input
            className={d.input}
            value={path}
            maxLength={200}
            onChange={(e) => setPath(e.target.value)}
            placeholder={kind === 'archivo' ? t('Archivo del proyecto, por ejemplo src/pagos.ts') : t('Archivo del que habla (opcional)')}
            aria-label={t('Archivo del proyecto')}
          />
          <textarea className={cx(d.input, c.area)} value={text} maxLength={TEAM_NOTE_TEXT_MAX} rows={3} onChange={(e) => setText(e.target.value)} placeholder={t('Qué tiene que saber el equipo…')} aria-label={t('Texto de la nota')} />
          <div className={c.row}>
            <span className={d.empty}>{t('Sin claves, contraseñas ni rutas de tu ordenador: kywai lo comprueba antes de enviar.')}</span>
            <button type="submit" className={cx(d.btn, d.primary, c.send)} disabled={busy || !ready}>
              {owner ? t('Fijar para el equipo') : t('Proponer al dueño')}
            </button>
          </div>
        </form>
      )}
      {proposals.length > 0 && (
        <section className={c.list} aria-label={t('Propuestas')}>
          <div className={d.colHead}>
            <span>{owner ? t('Propuestas por aprobar') : t('Tus propuestas')}</span>
            <span>{proposals.length}</span>
          </div>
          {proposals.map(card)}
        </section>
      )}
      <section className={c.list} aria-label={t('Fijado para el equipo')}>
        <div className={d.colHead}>
          <span>{t('Fijado para el equipo')}</span>
          <span>{fixed.length}</span>
        </div>
        {fixed.length === 0 && <p className={d.empty}>{t('Nada fijado todavía.')}</p>}
        {fixed.map(card)}
      </section>
      {note && !error && <p className={d.empty}>{note}</p>}
      {error && (
        <p className={d.empty} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
