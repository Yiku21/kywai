import { useMemo } from 'react'
import { useCowork } from '@/store/cowork'
import { CostPanel, useCostSummary } from '../usage/CostPanel'
import { QuotaSpent } from '../usage/UsageParts'
import type { Spent } from './ModelosDialog'

/** «Coste»: lo gastado en dinero, si compensa cada suscripción, el presupuesto y los precios. */
export function CosteTab({ spent }: { spent: Spent }) {
  const all = useCowork((st) => st.usageRuns)
  const everything = useMemo(() => Object.values(all), [all])
  const cost = useCostSummary(spent.runs, everything, spent.now)
  return (
    <>
      <CostPanel sum={cost} from={spent.from} now={spent.now} showDays={!spent.today} />
      <QuotaSpent sum={spent.sum} />
    </>
  )
}
