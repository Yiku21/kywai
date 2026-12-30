import { useMemo } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { falloEn, fallidasDeHoy, motivoDelFallo, tareasFallidas } from '@shared/tareasFallidas'
import { locale, t } from '@/lib/i18n'
import { useCowork, useData } from '@/store/cowork'
import { useAgentLookup } from '../common/agents'
import { AgentAvatar } from '../common/AgentBits'
import { useEscape } from '../common/hooks'
import { toBody } from '../common/toBody'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './TareasFallidasDialog.module.css'

/** Varias tareas fallidas: cuál, de quién y por qué. Al pulsar una se abre paso a paso (TaskTraceDialog, encima). */
export function TareasFallidasDialog() {
  const cuales = useCowork((st) => st.fallidasOpen)
  return cuales ? <Lista cuales={cuales} /> : null
}

function Lista({ cuales }: { cuales: 'hoy' | 'todas' }) {
  const tasks = useData((d) => d.tasks)
  const lookup = useAgentLookup()
  const list = useMemo(() => (cuales === 'hoy' ? fallidasDeHoy(Object.values(tasks)) : tareasFallidas(Object.values(tasks))), [tasks, cuales])
  const close = (): void => useCowork.setState({ fallidasOpen: null })
  useEscape(true, close)
  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="fallidas-title" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={r.dialog}>
        <header className={s.head}>
          <h2 id="fallidas-title" className={s.title}>
            {t('Tareas que fallaron')}
          </h2>
          <button type="button" className={u.iconBtn} aria-label={t('Cerrar')} title={t('Cerrar (Esc)')} onClick={close}>
            <X size={18} />
          </button>
        </header>
        {list.length === 0 && <p className={s.empty}>{t('Ya no queda ninguna tarea con fallo.')}</p>}
        <ul className={s.list}>
          {list.map((task) => {
            const look = lookup(task.agentId)
            const at = falloEn(task)
            return (
              <li key={task.id}>
                <button type="button" className={s.row} onClick={() => useCowork.getState().openTrace(task.id)}>
                  <AgentAvatar look={look} size={28} />
                  <span className={s.main}>
                    <span className={s.name}>{task.title}</span>
                    <span className={cx(s.line, s.why)}>{motivoDelFallo(task) ?? t('El agente no dejó escrito el motivo.')}</span>
                    <span className={s.line}>
                      {look.name}
                      {at > 0 && ` · ${new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className={s.go} />
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
