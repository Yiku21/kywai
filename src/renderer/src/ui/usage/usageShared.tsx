// Lo común de «Uso y coste» y «Cómo rinde cada agente»: pedir el registro completo al abrir y los botones de periodo
// con «Solo este proyecto» (antes cada diálogo tenía su copia).
import { useEffect } from 'react'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { cx } from '../common/util'
import s from './UsageDialog.module.css'
import { t } from '@/lib/i18n'

/** Al abrir, se pide el registro completo (por si se abrió desde otro dispositivo). */
export function useAllUsageRuns(): void {
  useEffect(() => {
    api?.getUsageRuns().then(
      (list) =>
        useCowork.setState((st) => {
          // Lo que ya llegó por eventos es igual o más reciente.
          const usageRuns = { ...st.usageRuns }
          for (const run of list) usageRuns[run.runId] ??= run
          return { usageRuns }
        }),
      () => undefined
    )
  }, [])
}

/** Los botones de periodo y, si hay proyecto abierto, «Solo «nombre»». */
export function PeriodControls<P extends string>({
  periods,
  period,
  onPeriod,
  projectName,
  onlyProject,
  onOnlyProject,
  label = t('Periodo')
}: {
  periods: { id: P; label: string }[]
  period: P
  onPeriod: (p: P) => void
  projectName?: string
  onlyProject: boolean
  onOnlyProject: (on: boolean) => void
  /** Qué se elige, para el lector de pantalla. */
  label?: string
}) {
  return (
    <>
      <div className={s.seg} role="group" aria-label={label}>
        {periods.map((p) => (
          <button key={p.id} type="button" className={cx(s.segBtn, period === p.id && s.segOn)} aria-pressed={period === p.id} onClick={() => onPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      {projectName !== undefined && (
        <label className={s.check}>
          <input type="checkbox" checked={onlyProject} onChange={(e) => onOnlyProject(e.target.checked)} />
          {t('Solo «{name}»', { name: projectName })}
        </label>
      )}
    </>
  )
}
