import { useCallback, useEffect, useState } from 'react'
import type { TeamBoard, TeamTask, TeamTaskAction, TeamTaskState } from '@shared/teamTasks'
import { emptyTeamBoard, TEAM_TASK_STATES, tasksIn } from '@shared/teamTasks'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import d from './TeamBoardPanel.module.css'

/** Cada cuánto se vuelve a pedir el tablero mientras está abierto (y se renueva la reserva de lo que llevo yo). */
const REFRESH_MS = 3_000

const COLUMN: Record<TeamTaskState, () => string> = {
  por_hacer: () => t('Por hacer'),
  en_marcha: () => t('En marcha'),
  revision: () => t('Para revisar'),
  hecho: () => t('Hecho')
}

/** Lo que se puede hacer con una tarjeta según dónde está y de quién es (el portal vuelve a comprobarlo). */
export function cardActions(task: TeamTask, canWrite: boolean, owner: boolean): TeamTaskAction[] {
  if (!canWrite) return []
  const mine = task.mia
  const out: TeamTaskAction[] = []
  if (task.estado === 'por_hacer') out.push('tomar')
  if (task.estado === 'en_marcha' && (mine || owner)) out.push(...(mine ? (['renovar'] as const) : []), 'revision', 'hecho', 'soltar')
  if (task.estado === 'revision' && (mine || owner)) out.push('hecho', 'soltar')
  if (owner || mine) out.push('borrar')
  return out
}

const ACTION_LABEL: Record<TeamTaskAction, () => string> = {
  crear: () => t('Crear'),
  tomar: () => t('Tomar'),
  renovar: () => t('Renovar'),
  soltar: () => t('Soltar'),
  revision: () => t('A revisión'),
  hecho: () => t('Hecho'),
  borrar: () => t('Borrar')
}

/** «Programar en equipo»: el tablero de tareas del proyecto compartido (Por hacer, En marcha, Para revisar, Hecho). */
export function TeamBoardPanel({ projectId, canWrite, owner }: { projectId: string; canWrite: boolean; owner: boolean }) {
  const [board, setBoard] = useState<TeamBoard>(emptyTeamBoard())
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!api?.teamBoardGet) return
    try {
      setBoard(await api.teamBoardGet(projectId))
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

  const act = async (accion: TeamTaskAction, extra: { id?: string; titulo?: string } = {}) => {
    if (!api?.teamBoardAct) return
    setBusy(true)
    try {
      const r = await api.teamBoardAct(projectId, { accion, ...extra })
      setBoard(r.board)
      setNote(r.aviso || null)
      setError(r.ok ? null : r.aviso)
      if (r.ok && accion === 'crear') setTitle('')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={d.wrap}>
      {canWrite && (
        <form
          className={d.add}
          onSubmit={(e) => {
            e.preventDefault()
            if (title.trim()) void act('crear', { titulo: title })
          }}
        >
          <input className={d.input} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t('Nueva tarea para el equipo…')} aria-label={t('Nueva tarea para el equipo')} />
          <button type="submit" className={cx(d.btn, d.primary)} disabled={busy || !title.trim()}>
            {ACTION_LABEL.crear()}
          </button>
        </form>
      )}
      <div className={d.cols}>
        {TEAM_TASK_STATES.map((state) => {
          const tasks = tasksIn(board, state)
          return (
            <section key={state} className={d.col} aria-label={COLUMN[state]()}>
              <div className={d.colHead}>
                <span>{COLUMN[state]()}</span>
                <span>{tasks.length}</span>
              </div>
              {tasks.length === 0 && <p className={d.empty}>{t('Nada aquí.')}</p>}
              {tasks.map((task) => (
                <article key={task.id} className={cx(d.card, task.mia && d.mine)}>
                  <strong>{task.titulo}</strong>
                  {task.detalle && <span className={d.detail}>{task.detalle}</span>}
                  <span className={d.who}>
                    {task.asignado
                      ? task.mia
                        ? t('La tienes tú')
                        : task.agente
                          ? t('{name} con {agent}', { name: task.asignado.nombre, agent: task.agente })
                          : task.asignado.nombre
                      : t('Pone: {name}', { name: task.creador.nombre })}
                    {task.estado === 'en_marcha' && task.reserva > 0 ? ' · ' + t('reserva {m} min', { m: Math.max(1, Math.ceil(task.reserva / 60)) }) : ''}
                  </span>
                  <div className={d.actions}>
                    {cardActions(task, canWrite, owner).map((a) => (
                      <button key={a} type="button" className={d.btn} disabled={busy} onClick={() => void act(a, { id: task.id })}>
                        {ACTION_LABEL[a]()}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </section>
          )
        })}
      </div>
      {note && !error && <p className={d.empty}>{note}</p>}
      {error && (
        <p className={d.empty} role="alert">
          {error}
        </p>
      )}
      <p className={d.empty}>{t('Tomar una tarea la reserva 10 minutos; si nadie la renueva, vuelve a «Por hacer». Cada tarea corre en el espacio de quien la toma.')}</p>
    </div>
  )
}
