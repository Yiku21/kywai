// Las piezas de «Uso y modelos» que cuentan lo gastado: tarjetas, dónde se van los tokens, el mapa, la cuota y cada petición.
import { useEffect, useState } from 'react'
import type { ProjectMapSavings, UsageCall, UsageRun } from '@shared/types'
import { callCost } from '@shared/costs'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { callTokens, cachedShare, compactTokens, deltaText, quotaDeltas, runDuration, shortDuration, statusLabel, summarize } from '@/lib/usageStats'
import { locale, t } from '@/lib/i18n'
import { costText, useMoney } from './CostPanel'
import { cx } from '../common/util'
import s from './UsageDialog.module.css'

type Summary = ReturnType<typeof summarize>

const when = (ts: number): string =>
  new Date(ts).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Minuto en que empezó una llamada, contado desde la petición («5,9»): los huecos entre pasos son esperas. */
const startMinute = (run: UsageRun, c: UsageCall): string =>
  (Math.max(0, c.ts - c.durationMs - run.startedAt) / 60_000).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const pct = (part: number, total: number): string => (total > 0 ? `${Math.round((part / total) * 100)} %` : '—')

function Card({ label, big, sub }: { label: string; big: string; sub: string }) {
  return (
    <div className={s.card}>
      <span className={s.cardLabel}>{label}</span>
      <span className={s.cardBig}>{big}</span>
      <span className={s.cardSub}>{sub}</span>
    </div>
  )
}

/** Lo gastado de un vistazo: peticiones (o el estado de una sola), tiempo, tokens, coordinar y caché. */
export function SummaryCards({ sum, runs, single }: { sum: Summary; runs: UsageRun[]; single?: UsageRun }) {
  const parallel = sum.wallMs > 0 ? sum.agentMs / sum.wallMs : 0
  const counts = [
    sum.ok && t('{ok} bien', { ok: sum.ok }),
    sum.failed && t('{failed} con errores', { failed: sum.failed }),
    sum.cancelled && (sum.cancelled === 1 ? t('1 cancelada') : t('{n} canceladas', { n: sum.cancelled })),
    sum.running && t('{running} en marcha', { running: sum.running })
  ].filter(Boolean)
  return (
    <div className={s.cards} data-focus-blur="">
      {single ? (
        <Card label={t('Estado')} big={statusLabel(single.status)} sub={t('{done}/{total} tareas completadas', { done: single.tasksDone, total: single.tasks })} />
      ) : (
        <Card label={t('Peticiones')} big={String(sum.runs)} sub={counts.join(' · ')} />
      )}
      <Card
        label={t('Tiempo')}
        big={shortDuration(sum.wallMs)}
        sub={t('{shortDuration} de trabajo de agentes{v2}', { shortDuration: shortDuration(sum.agentMs), v2: parallel >= 1.15 ? t(' (×{n} en paralelo)', { n: parallel.toLocaleString(locale(), { maximumFractionDigits: 1 }) }) : '' })}
      />
      <Card label="Tokens" big={compactTokens(sum.tokens)} sub={t('{compactTokens} sin contar caché', { compactTokens: compactTokens(sum.freshTokens) })} />
      <Card label={t('Coordinar')} big={pct(sum.planTokens, sum.tokens)} sub={t('de los tokens en planificar · {pct} en intentos fallidos', { pct: pct(sum.wastedTokens, sum.tokens) })} />
      <Card label={t('De caché')} big={`${Math.round(cachedShare(runs.flatMap((r) => r.calls)) * 100)} %`} sub={t('de los tokens salieron de la caché (cuestan mucho menos)')} />
    </div>
  )
}

/**
 * «Mapa del proyecto» (projectMap.ts): lo que se ahorraron los agentes consultando el mapa en vez de abrir archivos
 * enteros. Es una estimación (los archivos que nombra cada respuesta frente a lo que ocupa) y así se dice.
 */
export function MapSavings({ from, projectId }: { from: number; projectId?: string }) {
  const [saved, setSaved] = useState<ProjectMapSavings | null>(null)
  useEffect(() => {
    if (!api?.projectMapSavings) return
    let alive = true
    api.projectMapSavings(from, projectId).then(
      (x) => alive && setSaved(x),
      () => alive && setSaved(null)
    )
    return () => {
      alive = false
    }
  }, [from, projectId])
  if (!saved?.queries) return null
  return (
    <section className={s.section} aria-labelledby="usage-map">
      <h3 id="usage-map" className={s.h3}>
        {t('Ahorrado con el mapa del proyecto')}
      </h3>
      <p className={s.muted}>
        {t('Unos {tokens} tokens en {n} consultas de los agentes al mapa, en vez de abrir los archivos enteros.', { tokens: compactTokens(saved.tokens), n: saved.queries.toLocaleString(locale()) })}
      </p>
      <p className={s.note}>{t('Es una estimación: lo que ocupan los archivos que nombra cada respuesta del mapa menos lo que ocupa la respuesta.')}</p>
    </section>
  )
}

/**
 * «¿Dónde se van mis tokens?» (v1.30.44; idea de Token Optimizer): en qué se gastó cada token del periodo (hacer las
 * tareas, coordinar, comprobar, intentos que fallaron) y lo que kywai ahorró recortando salidas y parando bucles.
 */
export function WhereTokens({ sum }: { sum: Summary }) {
  if (!sum.tokens && !sum.trimmedTokens && !sum.loops) return null
  const coord = Math.max(0, sum.tokens - sum.workTokens - sum.verifyTokens - sum.wastedTokens)
  const parts = [
    { key: 'work', label: t('Hacer las tareas'), value: sum.workTokens, cls: s.segWork },
    { key: 'coord', label: t('Coordinar'), value: coord, cls: s.segCoord },
    { key: 'verify', label: t('Comprobar'), value: sum.verifyTokens, cls: s.segVerify },
    { key: 'failed', label: t('Intentos fallidos'), value: sum.wastedTokens, cls: s.segFailed }
  ].filter((x) => x.value > 0)
  const wasteShare = sum.tokens ? sum.wastedTokens / sum.tokens : 0
  return (
    <section className={s.section} aria-labelledby="usage-where">
      <h3 id="usage-where" className={s.h3}>
        {t('¿Dónde se van mis tokens?')}
      </h3>
      {sum.tokens > 0 && (
        <>
          <div className={s.stack} role="img" aria-label={parts.map((x) => `${x.label} ${pct(x.value, sum.tokens)}`).join(', ')}>
            {parts.map((x) => (
              <span key={x.key} className={cx(s.stackSeg, x.cls)} style={{ flexGrow: x.value }} />
            ))}
          </div>
          <ul className={s.legend}>
            {parts.map((x) => (
              <li key={x.key}>
                <span className={cx(s.dot, x.cls)} aria-hidden="true" />
                {x.label} <strong>{pct(x.value, sum.tokens)}</strong>
                <span className={s.muted}>{compactTokens(x.value)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className={s.muted}>
        {sum.trimmedTokens > 0
          ? t('Ahorrado: unos {tokens} tokens que los agentes no tuvieron que leer, en {n} tareas con salidas largas recortadas.', { tokens: compactTokens(sum.trimmedTokens), n: sum.trimmedCalls.toLocaleString(locale()) })
          : t('Ahorrado: todavía nada. Cuando un agente ejecute algo ruidoso (instalar, compilar, pasar pruebas), kywai recortará la salida y lo verás aquí.')}
        {sum.loops > 0 ? ' ' + t('kywai paró {n} bucles (el agente repetía lo mismo sin avanzar).', { n: sum.loops.toLocaleString(locale()) }) : ''}
      </p>
      {wasteShare >= 0.2 && (
        <p className={s.note}>{t('Más de la quinta parte se fue en intentos que fallaron: en «Por agente», abajo, verás cuál falla más.')}</p>
      )}
      <p className={s.note}>{t('El ahorro se calcula con unos 4 caracteres por token. Funciona con Claude Code (versión 2.1.119 o más nueva) y con Hermes.')}</p>
    </section>
  )
}

/** Cuánto subieron tus suscripciones con las peticiones del periodo. */
export function QuotaSpent({ sum }: { sum: Summary }) {
  return (
    <section className={s.section} aria-labelledby="usage-quota">
      <h3 id="usage-quota" className={s.h3}>
        {t('Cuota de tus suscripciones gastada')}
      </h3>
      {sum.quota.length ? (
        <ul className={s.quotaList}>
          {sum.quota.map((q) => (
            <li key={q.key}>
              <strong>
                {q.group} · {q.label}
              </strong>
              <span className={s.quotaDelta}>+{q.delta.toLocaleString(locale())} %</span>
              <span className={s.muted}>
                {t('en')} {q.runs} {q.runs === 1 ? t('petición medida') : t('peticiones medidas')}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.muted}>{t('Aún no hay medidas: se toma la cuota de Claude y GPT antes y después de cada petición.')}</p>
      )}
      <p className={s.note}>
        {t('Se mide antes y después de cada petición, así que incluye cualquier otro uso de la misma cuenta en ese rato (por ejemplo, Claude Code en otro equipo). Una petición corta puede no llegar a mover el porcentaje.')}
      </p>
    </section>
  )
}

export function RunItem({ run, now, open }: { run: UsageRun; now: number; open?: boolean }) {
  const tokens = run.calls.reduce((n, c) => n + callTokens(c), 0)
  const costs = useCowork((st) => st.config.costs)
  const money = useMoney()
  const callCosts = run.calls.map((c) => callCost(c, costs))
  const runUsd = callCosts.reduce((n, c) => n + (c.usd ?? 0), 0)
  const deltas = quotaDeltas(run.quotaBefore, run.quotaAfter).filter((d) => d.delta > 0)
  return (
    <li>
      <details className={s.run} open={open}>
        <summary className={s.runSummary}>
          <span className={s.runWhen}>{when(run.startedAt)}</span>
          <span className={s.runText} title={run.request}>
            {run.request || t('(sin texto)')}
          </span>
          <span className={cx(s.status, s[`st_${run.status}`])}>{statusLabel(run.status)}</span>
          <span className={s.runNums}>
            {shortDuration(runDuration(run, now))} · {compactTokens(tokens)} {t('tokens')}
            {runUsd > 0 && ` · ${money(runUsd)}`}
            {deltas.map((d) => ` · ${deltaText(d)}`).join('')}
          </span>
        </summary>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('Paso')}</th>
                <th scope="col">{t('Agente')}</th>
                <th scope="col">{t('Modelo')}</th>
                <th scope="col">{t('Entrada')}</th>
                <th scope="col">{t('Salida')}</th>
                <th scope="col">{t('De caché')}</th>
                <th scope="col" title={t('Minuto en que empezó, contado desde la petición: los huecos son esperas')}>
                  {t('Empieza')}
                </th>
                <th scope="col">{t('Tiempo')}</th>
                <th scope="col">{t('Resultado')}</th>
                <th scope="col">{t('Coste API')}</th>
              </tr>
            </thead>
            <tbody>
              {run.calls.map((c, i) => (
                <tr key={i}>
                  <td>{c.kind === 'plan' ? t('Planificar') : c.kind === 'verify' ? t('Verificar') : t('Tarea')}</td>
                  <th scope="row">{c.agentName}</th>
                  <td>{c.model ?? '—'}</td>
                  <td>{c.noTokens ? '—' : compactTokens(c.input)}</td>
                  <td>{c.noTokens ? '—' : compactTokens(c.output)}</td>
                  <td>{c.noTokens ? '—' : compactTokens(c.cached)}</td>
                  <td>{t('min')} {startMinute(run, c)}</td>
                  <td>{shortDuration(c.durationMs)}</td>
                  <td className={c.ok ? undefined : s.bad}>{c.ok ? t('Bien') : t('Falló')}</td>
                  <td title={callCosts[i].source === 'real' ? t('Lo dijo el propio CLI') : undefined}>{costText(callCosts[i], money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={s.runFoot}>
          {run.projectName} · {run.tasksDone}/{run.tasks} {t('tareas completadas')}
          {run.status !== 'running' && !run.quotaAfter && t(' · cuota final sin medir')}
        </p>
      </details>
    </li>
  )
}
