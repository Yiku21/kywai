import { t } from '@/lib/i18n'
import { QuotaSpent, RunItem, SummaryCards, WhereTokens } from '../usage/UsageParts'
import usage from '../usage/UsageDialog.module.css'
import { AgentTable } from './AgentTable'
import type { Spent } from './ModelosDialog'
import s from './Modelos.module.css'

/** «Peticiones»: cada una con sus pasos. Abierta desde el contador de una petición del chat, solo esa. */
export function PeticionesTab({ spent }: { spent: Spent }) {
  const { runs, sum, now, single } = spent
  if (!runs.length)
    return (
      <p className={usage.empty}>
        {t('Todavía no hay peticiones en este periodo. Desde ahora, cada petición queda registrada con sus tokens, su tiempo y la cuota que gastó.')}
      </p>
    )
  const list = (
    <section className={s.section} aria-labelledby="usage-runs">
      <h3 id="usage-runs">{single ? t('Paso a paso') : t('Peticiones')}</h3>
      <ul className={usage.runs}>
        {runs.slice(0, 150).map((run) => (
          <RunItem key={run.runId} run={run} now={now} open={!!single} />
        ))}
      </ul>
      <p className={usage.note}>
        {t('Para comparar con un solo agente (por ejemplo, Codex aparte), haz la misma petición allí y compárala con su fila: tiempo, tokens (en Codex, «/status») y cuota gastada.')}
      </p>
    </section>
  )
  if (!single) return list
  return (
    <>
      <SummaryCards sum={sum} runs={runs} single={single} />
      {list}
      <WhereTokens sum={sum} />
      <AgentTable runs={runs} brief />
      <QuotaSpent sum={sum} />
    </>
  )
}
