// Los pasos de un diagnóstico (diagnostics.ts): ✓ bien, ✗ se atasca aquí (con qué hacer), · sin probar.
import { CircleCheck, CircleDashed, CircleX } from 'lucide-react'
import type { DiagStep } from '@shared/types'
import s from './DiagSteps.module.css'

export function DiagSteps({ steps }: { steps: DiagStep[] }) {
  return (
    <ol className={s.steps}>
      {steps.map((x) => (
        <li key={x.id} className={x.ok === true ? s.ok : x.ok === false ? s.bad : s.skip}>
          {x.ok === true ? <CircleCheck size={14} aria-hidden="true" /> : x.ok === false ? <CircleX size={14} aria-hidden="true" /> : <CircleDashed size={14} aria-hidden="true" />}
          <span>
            <strong>{x.label}</strong>
            {x.detail && <span className={s.detail}> {x.detail}</span>}
            {x.hint && <span className={s.hint}>{x.hint}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
