import { Check } from 'lucide-react'
import type { AgentRuntime, Task } from '@shared/types'
import { actionLabel, isSilent, quietFor } from '@/lib/progress'
import { t } from '@/lib/i18n'
import { cx } from './util'
import s from './TaskTrail.module.css'

/** «8 s», «4 min». */
function ago(ms: number): string {
  const m = Math.floor(ms / 60_000)
  return m < 1 ? `${Math.max(0, Math.floor(ms / 1000))} s` : `${m} min`
}

/**
 * Tarjeta «en vivo» de una tarea en marcha (el estilo de AgentTrail, con los colores de kywai): arriba, si trabaja o
 * se ha quedado callada y hace cuánto; luego su acción de ahora con un contador que corre, y debajo los archivos que
 * va tocando con cuántas veces y hace cuánto. Todo sale de los pasos que el agente ya cuenta: no gasta modelo y no hace
 * falta ningún servidor aparte. Sin acción ni archivos no se pinta nada.
 */
export function TaskTrail({ task, runtime, now }: { task: Task; runtime?: AgentRuntime; now: number }) {
  const files = task.trail ?? []
  const action = actionLabel(task)
  if (task.status !== 'running' || (!action && files.length === 0)) return null
  const silent = isSilent(runtime, now)
  const since = task.lastActivityAt ? Math.max(0, now - task.lastActivityAt) : quietFor(runtime, now)
  return (
    <div className={cx(s.card, silent && s.quiet)} data-testid="task-trail">
      <div className={s.head}>
        <span className={cx(s.pill, silent && s.pillQuiet)} role="status">
          <span className={s.dot} aria-hidden="true" />
          {silent ? t('Callado') : t('Trabajando')}
          <span className={s.sep}>·</span>
          {t('hace {time}', { time: ago(since) })}
        </span>
      </div>
      {action && (
        <div className={s.now}>
          <span className={s.mono}>{action}</span>
          <span className={s.count}>{ago(since)}</span>
        </div>
      )}
      {files.length > 0 && (
        <ul className={s.files} aria-label={t('Archivos que toca')}>
          {files.slice(0, 5).map((f, i) => (
            <li key={f.path} className={cx(s.file, i === 0 && s.fileHot)} style={{ opacity: Math.max(0.55, 1 - i * 0.12) }}>
              <span className={s.path} title={f.path}>
                {f.path}
              </span>
              <span className={s.count}>
                {f.n > 1 ? `×${f.n} · ` : ''}
                {ago(Math.max(0, now - f.at))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Una tarea «Lista» cuyos archivos volvieron a cambiar: el arco naranja que gira y la marca ✓ de AgentTrail («Revisando»)
 * en vez de un aviso suelto. No se vuelve a ejecutar sola; esto solo dice que ya no está intacta.
 */
export function ReopenedBadge({ label }: { label: string }) {
  return (
    <span className={s.reopened} title={t('Estaba «Lista» y sus archivos volvieron a cambiar. No se repite sola: pídelo si hace falta.')}>
      <span className={s.arc} aria-hidden="true">
        <Check size={9} strokeWidth={3} />
      </span>
      <span className={s.reopenedText}>{label}</span>
    </span>
  )
}
