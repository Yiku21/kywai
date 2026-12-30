import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { AgentConfig, ModelOption, UsageRun } from '@shared/types'
import { baseAgentId } from '@shared/agentQuality'
import { billingPlans, planKeyFor, planMode } from '@shared/costs'
import { api } from '@/lib/api'
import { modelText, saveAgentModel } from '@/lib/agentModel'
import { locale, t } from '@/lib/i18n'
import { compactTokens, shortDuration, usageRows } from '@/lib/usageStats'
import { useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import { MODE_LABEL, useMoney } from '../usage/CostPanel'
import { PeriodControls } from '../usage/usageShared'
import usage from '../usage/UsageDialog.module.css'
import { AgentIcon } from './AgentIcon'
import s from './Modelos.module.css'

const pct = (n: number): string => `${Math.round(n * 100).toLocaleString(locale())} %`

/** El modelo de cada día de un agente, para cambiarlo desde la tabla. La lista se pide al salir: con ella ya puesta al abrirlo (en el Mac, un desplegable abierto no se repinta). */
function ModelSelect({ agent }: { agent: AgentConfig }) {
  const [options, setOptions] = useState<ModelOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const kywai = agent.provider === 'kywai'
  useEffect(() => {
    if (kywai) return
    let alive = true
    api?.listModelOptions(agent.id).then(
      (o) => alive && setOptions(o),
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [agent.id, kywai])
  const current = agent.model ?? ''
  const label = agent.modelLabel || agent.model || t('El de su programa')
  // El Agente kywai y los locales no se cambian aquí: el primero lo elige kywai; los otros, en «Modelos locales».
  if (kywai) return <span className={s.sub}>{label}</span>
  const list = [...(options ?? [])]
  if (!list.some((o) => o.id === current)) list.unshift({ id: current, label })
  return (
    <>
      <select
        className={s.select}
        value={current}
        aria-label={t('Modelo de {name}', { name: agent.name })}
        onChange={(e) => {
          const id = e.target.value
          setError(null)
          saveAgentModel(agent, id, list.find((o) => o.id === id)?.label ?? id).catch((err: unknown) => setError(errorText(err)))
        }}
      >
        {list.map((o) => (
          <option key={o.id} value={o.id}>
            {o.id === current && !options ? label : modelText(o)}
          </option>
        ))}
      </select>
      {error && <span className={s.bad} role="alert">{error}</span>}
    </>
  )
}

/** Lo gastado por agente o por modelo. Con `brief` (una sola petición o solo kywai pocket), sin elegir modelo ni agentes sin uso. */
export function AgentTable({ runs, brief }: { runs: UsageRun[]; brief?: boolean }) {
  const config = useCowork((st) => st.config)
  const money = useMoney()
  const [by, setBy] = useState<'agent' | 'model'>('agent')
  const { agents, costs } = config
  const plans = useMemo(() => billingPlans(config), [config])
  const rows = useMemo(() => usageRows(runs, 0, by, costs), [runs, by, costs])
  // Por agente salen todos, también los que aún no han hecho nada: así se les puede cambiar el modelo.
  const idle = by === 'agent' && !brief ? agents.filter((a) => a.enabled && !a.isSubagent && !rows.some((x) => x.key === baseAgentId(a.id))) : []
  const pick = by === 'agent' && !brief
  const pays = (a: AgentConfig): string => {
    const mode = planMode(planKeyFor(a.id, a.provider, agents), plans, costs)
    return mode ? MODE_LABEL[mode] : t('Sin indicar')
  }
  if (rows.length + idle.length === 0) return null
  const silent = runs.some((r) => r.calls.some((c) => c.noTokens))

  return (
    <section className={s.section} aria-label={t('Reparto')}>
      <div className={s.sectionHead}>
        <PeriodControls
          periods={[
            { id: 'agent', label: t('Por agente') },
            { id: 'model', label: t('Por modelo') }
          ]}
          period={by}
          onPeriod={setBy}
          label={t('Reparto')}
          onlyProject={false}
          onOnlyProject={() => undefined}
        />
        <button type="button" className={cx(s.link, s.push)} title={t('Lo que te sirvió, lo que pasó la verificación a la primera y lo que falló')} onClick={() => useCowork.setState({ modelosOpen: null, usageRunId: null, qualityOpen: true })}>
          {t('Cómo rinde cada agente')}
        </button>
      </div>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">{by === 'agent' ? t('Agente') : t('Modelo')}</th>
              {pick && <th scope="col" className={s.left}>{t('Modelo de cada día')}</th>}
              {by === 'agent' && <th scope="col" className={s.left}>{t('Cómo pagas')}</th>}
              <th scope="col">{t('Del total')}</th>
              <th scope="col">{t('Turnos')}</th>
              <th scope="col">{t('Entrada')}</th>
              <th scope="col">{t('Salida')}</th>
              <th scope="col">{t('De caché')}</th>
              <th scope="col">{t('Por turno')}</th>
              <th scope="col">{t('Tiempo')}</th>
              <th scope="col">{t('Fallos')}</th>
              <th scope="col" title={t('Lo que valió a precios de API (≈: con tokens estimados)')}>
                {t('Coste API')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => {
              const agent = by === 'agent' ? agents.find((a) => a.id === x.key) : undefined
              const told = x.perCall !== null
              return (
                <tr key={x.key}>
                  <th scope="row">
                    <span className={s.who}>
                      {agent && <AgentIcon agent={agent} size={20} />}
                      {agent?.name ?? (x.name || t('El de su programa'))}
                    </span>
                  </th>
                  {pick && <td className={s.left}>{agent ? <ModelSelect agent={agent} /> : '—'}</td>}
                  {by === 'agent' && <td className={s.left}>{agent ? pays(agent) : '—'}</td>}
                  <td>
                    <span className={s.share}>
                      <span className={u.track}>
                        <span className={u.fill} style={{ '--pct': `${x.share * 100}%`, '--bar': agent?.color ?? 'var(--cyan)' } as CSSProperties} />
                      </span>
                      {pct(x.share)}
                    </span>
                  </td>
                  <td>{x.calls.toLocaleString(locale())}</td>
                  <td>{told ? compactTokens(x.input) : '—'}</td>
                  <td>{told ? compactTokens(x.output) : '—'}</td>
                  <td>{x.cached === null ? '—' : pct(x.cached)}</td>
                  <td>{x.perCall === null ? '—' : compactTokens(Math.round(x.perCall))}</td>
                  <td>{shortDuration(x.durationMs)}</td>
                  <td className={x.failed ? s.failed : undefined}>{x.failed}</td>
                  <td>{x.usd === null ? '—' : `${x.approx ? '≈' : ''}${money(x.usd)}`}</td>
                </tr>
              )
            })}
            {idle.map((a) => (
              <tr key={a.id}>
                <th scope="row">
                  <span className={s.who}>
                    <AgentIcon agent={a} size={20} />
                    {a.name}
                  </span>
                </th>
                <td className={s.left}>
                  <ModelSelect agent={a} />
                </td>
                <td className={s.left}>{pays(a)}</td>
                <td colSpan={9} className={s.none}>
                  {t('Sin uso en este periodo')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {silent && (
        <p className={usage.note}>
          {t('Hermes no informa sus tokens (pasa por OmniRoute): sus llamadas cuentan, pero sus tokens no. Su coste (≈) se estima por la longitud del encargo y la respuesta, así que es un mínimo.')}
        </p>
      )}
    </section>
  )
}
