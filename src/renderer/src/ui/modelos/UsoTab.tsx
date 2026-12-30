import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ChartColumn, MoreHorizontal, Plus, RefreshCw } from 'lucide-react'
import type { AgentConfig, QuotaInfo } from '@shared/types'
import { api } from '@/lib/api'
import { relativeTime, untilTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { useCowork, useData } from '@/store/cowork'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import { describeQuota } from '../quota/quotaView'
import { QuotaPopover } from '../quota/QuotaPopover'
import { KywaiCreditsPanel } from '../usage/KywaiCreditsPanel'
import { UsageCharts } from '../usage/UsageCharts'
import { MapSavings, SummaryCards, WhereTokens } from '../usage/UsageParts'
import { AgentIcon } from './AgentIcon'
import { AgentTable } from './AgentTable'
import type { OpenAgent, Spent } from './ModelosDialog'
import s from './Modelos.module.css'

/** Lo que le queda a un agente: % con su barra, su saldo, o en palabras que no dice su límite. */
function LimitCard({ agent, quota, openAgent, now }: { agent: AgentConfig; quota?: QuotaInfo; openAgent: OpenAgent; now: number }) {
  const thresholds = useCowork((st) => st.config.thresholds)
  const runtime = useData((d) => d.runtimes[agent.id])
  const [detail, setDetail] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  const off = runtime?.activity === 'offline'
  const view = quota ? describeQuota(quota, thresholds, agent.color) : null
  const left = view?.pct != null
  return (
    <li className={s.card}>
      <div className={s.cardHead}>
        <AgentIcon agent={agent} />
        <span className={s.cardName}>
          <strong>{agent.name}</strong>
          <span className={s.sub}>{agent.modelLabel || agent.model || t('El de su programa')}</span>
        </span>
        {quota && !off && (
          <button ref={more} type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Detalle de cuota: {label}', { label: agent.name })} title={t('Ver detalle')} aria-expanded={detail} onClick={() => setDetail((x) => !x)}>
            <MoreHorizontal size={16} />
          </button>
        )}
        {quota && <QuotaPopover quota={quota} anchorRef={more} open={detail} onClose={() => setDetail(false)} />}
      </div>
      {off ? (
        <div className={s.cardFoot}>
          <span className={s.sub} title={runtime?.reason}>
            {runtime?.reason || t('No disponible')}
          </span>
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => openAgent(agent.id)}>
            {t('Conectar')}
          </button>
        </div>
      ) : view ? (
        <div className={s.limit} title={view.sentence}>
          <span className={s.limitLine}>
            <span>{left ? t('Queda el {n} %', { n: Math.round(view.pct ?? 0) }) : quota?.kind === 'local' ? t('Sin límite, corre en tu equipo') : view.fixedValue}</span>
            {quota?.resetsAt ? <span className={s.sub}>{t('Se renueva {when}', { when: untilTime(quota.resetsAt, now) })}</span> : left && quota?.period ? <span className={s.sub}>{quota.period}</span> : null}
          </span>
          {view.variant === 'unknown' ? (
            <span className={s.sub}>{t('Su programa no dice cuánto le queda.')}</span>
          ) : (
            <span className={u.track}>
              <span className={u.fill} style={{ '--pct': `${view.barPct}%`, '--bar': view.color } as CSSProperties} />
            </span>
          )}
        </div>
      ) : (
        <span className={s.sub}>{t('Su programa no dice cuánto le queda.')}</span>
      )}
    </li>
  )
}

/** «Uso»: lo que le queda a cada agente, tus créditos y lo gastado en el periodo. */
export function UsoTab({ spent, openAgent }: { spent: Spent; openAgent: OpenAgent }) {
  const { runs, sum, from, now, projectId, pocket } = spent
  const allAgents = useCowork((st) => st.config.agents)
  const quotas = useData((d) => d.quotas)
  const used = useCowork((st) => Object.keys(st.usageRuns).length > 0)
  const [reading, setReading] = useState(false)

  const agents = useMemo(() => allAgents.filter((a) => a.enabled && !a.isSubagent), [allAgents])
  const refresh = (): void => {
    if (!api || reading) return
    setReading(true)
    void api.refreshQuotas().catch(() => undefined).finally(() => setReading(false))
  }
  // Al abrir se lee una vez, para no enseñar cifras de hace rato.
  useEffect(refresh, []) // eslint-disable-line react-hooks/exhaustive-deps
  const read = Math.max(0, ...quotas.map((q) => q.updatedAt ?? 0))

  return (
    <>
      {!pocket && (
        <section className={s.section} aria-labelledby="modelos-limites">
          <div className={s.sectionHead}>
            <h3 id="modelos-limites">{t('Límites')}</h3>
            <span className={s.sub}>{reading ? t('Leyendo…') : read ? t('Leído {when}', { when: relativeTime(read, now) }) : ''}</span>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost, s.push)} onClick={refresh} disabled={reading}>
              <RefreshCw size={13} aria-hidden="true" className={reading ? u.spin : undefined} /> {t('Actualizar')}
            </button>
          </div>
          <ul className={s.cards}>
            {agents.map((a) => (
              <LimitCard key={a.id} agent={a} quota={quotas.find((q) => q.agentIds.includes(a.id))} openAgent={openAgent} now={now} />
            ))}
            <li>
              <button type="button" className={s.addCard} onClick={() => openAgent()}>
                <Plus size={16} aria-hidden="true" /> {t('Añadir un agente')}
              </button>
            </li>
          </ul>
        </section>
      )}

      <KywaiCreditsPanel from={from} pocket={pocket} />

      <section className={s.section} aria-labelledby="modelos-resumen">
        <h3 id="modelos-resumen">{t('Resumen')}</h3>
        {runs.length ? (
          <>
            <SummaryCards sum={sum} runs={runs} />
            <UsageCharts runs={runs} from={from} now={now} />
          </>
        ) : (
          <div className={cx(s.panel, u.empty)}>
            <span className={u.emptyIcon} aria-hidden="true">
              <ChartColumn size={20} />
            </span>
            <span className={u.emptyTitle}>{used ? t('Sin uso en este periodo') : t('Aún no hay nada que contar')}</span>
            {!used && <span className={u.emptyText}>{t('Lo que gaste tu equipo saldrá aquí en cuanto haga su primera tarea.')}</span>}
          </div>
        )}
      </section>

      <WhereTokens sum={sum} />
      <AgentTable runs={runs} brief={pocket} />
      {!pocket && <MapSavings from={from} projectId={projectId} />}
    </>
  )
}
