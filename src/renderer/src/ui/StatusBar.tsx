import { useEffect, useMemo, useState } from 'react'
import { BellDot, CircleAlert, Coins, Cpu, HardDrive, MemoryStick } from 'lucide-react'
import type { SystemStats } from '@shared/types'
import { avisosPendientes } from '@shared/inbox'
import { fallidasDeHoy } from '@shared/tareasFallidas'
import { formatMoney, usdTo } from '@shared/costs'
import { shortTokens, todayUsage } from '@shared/todayUsage'
import { currentData, useCowork, useData, type DataSlice } from '@/store/cowork'
import { api } from '@/lib/api'
import { useInboxAlert } from '@/lib/inboxAlert'
import { locale, t } from '@/lib/i18n'
import { useMediaQuery } from './common/hooks'
import { TABS_QUERY } from './left/chatWidth'
import { cx } from './common/util'
import { abrirFallidas } from './trace/irALaTarea'
import s from './StatusBar.module.css'

/** Cada cuánto se piden la CPU y la memoria (solo con la ventana a la vista). */
const STATS_MS = 5_000

function busyCount(d: DataSlice): number {
  let busy = 0
  for (const id of d.agentOrder) {
    const a = d.runtimes[id]?.activity
    if (a === 'working' || a === 'thinking') busy++
  }
  return busy
}

const failedToday = (d: DataSlice): number => fallidasDeHoy(Object.values(d.tasks)).length

const gb = (b: number): string => (b / 1024 ** 3).toFixed(1)

/** Disco casi lleno (idea de Orca): menos del 10 % libre o menos de 10 GB. */
export function diskLow(free: number, total: number): boolean {
  return free < 10 * 1024 ** 3 || free / total < 0.1
}

/** Tokens y valor de lo que llevan gastado hoy los agentes; se pulsa para abrir «Uso y coste». */
function TodayUsageItem() {
  const runs = useCowork((st) => st.usageRuns)
  const costs = useCowork((st) => st.config.costs)
  const hour = Math.floor(Date.now() / 3600_000)
  const u = useMemo(() => todayUsage(Object.values(runs), Date.now(), costs), [runs, costs, hour])
  if (u.calls === 0) return null
  const money = formatMoney(usdTo(u.usd, costs), costs?.currency ?? 'USD', locale())
  const text = t('Hoy: {tokens} tokens · {money}', { tokens: shortTokens(u.tokens, locale()), money: (u.approx ? '≈' : '') + money })
  return (
    <button
      type="button"
      className={cx(s.item, s.btn)}
      onClick={() => useCowork.setState({ modelosOpen: 'uso', usageRunId: null })}
      title={t('Lo que llevan usado hoy los agentes. {n} de esos tokens son texto que ya habían leído y vuelven a usar, que vale mucho menos. El dinero es lo que costaría a precios de API, no un cobro: con suscripción no lo pagas aparte. Pulsa para ver «Uso y coste».', { n: shortTokens(u.cached, locale()) })}
    >
      <Coins size={12} aria-hidden="true" />
      {text}
    </button>
  )
}

/** CPU y memoria del equipo donde corre el motor, cada pocos segundos mientras la ventana está a la vista. */
function useSystemStats(): SystemStats | null {
  const [stats, setStats] = useState<SystemStats | null>(null)
  const mode = useCowork((st) => st.mode)
  useEffect(() => {
    const get = api?.getSystemStats
    if (mode !== 'live' || !get) return
    let alive = true
    const tick = (): void => {
      if (document.hidden) return
      get().then(
        (v) => alive && setStats(v),
        () => alive && setStats(null)
      )
    }
    tick()
    const id = window.setInterval(tick, STATS_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [mode])
  return stats
}

/**
 * Barra de estado de abajo (idea de OpenCognit, 7 dic 2026): cuántos agentes trabajan, lo que te espera, las tareas que
 * fallaron hoy y la CPU y memoria del equipo. De Orca (7 dic 2026): lo gastado hoy y el disco libre, en rojo si queda poco. Cada parte que se pulsa lleva a donde se arregla.
 */
export function StatusBar() {
  const narrow = useMediaQuery(TABS_QUERY)
  const busy = useData(busyCount)
  const total = useData((d) => d.agentOrder.length)
  const failed = useData(failedToday)
  const project = useData((d) => d.project?.name)
  const inbox = useCowork((st) => st.inbox)
  const waiting = useMemo(() => avisosPendientes(inbox).length, [inbox])
  const stats = useSystemStats()
  if (narrow) return null
  const memPct = stats ? Math.round((100 * stats.memUsed) / stats.memTotal) : 0
  return (
    <footer className={s.bar} aria-label={t('Barra de estado')}>
      {project && <span className={s.item}>{project}</span>}
      <span className={s.item}>
        <span className={cx(s.dot, busy > 0 && s.dotBusy)} aria-hidden="true" />
        {t('{n} de {m} trabajando', { n: busy, m: total })}
      </span>
      {waiting > 0 && (
        <button type="button" className={cx(s.item, s.btn, s.warn)} onClick={() => useInboxAlert.getState().requestOpen()}>
          <BellDot size={12} aria-hidden="true" />
          {waiting === 1 ? t('Te necesita: 1 aviso') : t('Te necesita: {count} avisos', { count: waiting })}
        </button>
      )}
      {failed > 0 && (
        <button
          type="button"
          className={cx(s.item, s.btn, s.bad)}
          onClick={() => abrirFallidas(fallidasDeHoy(Object.values(currentData().tasks)), 'hoy')}
          title={t('Ver qué falló y por qué')}
        >
          <CircleAlert size={12} aria-hidden="true" />
          {failed === 1 ? t('1 tarea falló hoy') : t('{n} tareas fallaron hoy', { n: failed })}
        </button>
      )}
      {stats && (
        <span
          className={s.right}
          title={
            stats.space
              ? t('Tu espacio de kywai Cloud: {ram} GB de RAM y {n} CPU de tu plan (no las del servidor)', {
                  ram: gb(stats.memTotal),
                  n: stats.cores
                })
              : undefined
          }
        >
          <TodayUsageItem />
          {stats.diskFree != null && stats.diskTotal != null && (
            <span
              className={cx(s.item, diskLow(stats.diskFree, stats.diskTotal) && s.bad)}
              title={diskLow(stats.diskFree, stats.diskTotal) ? t('Queda poco disco: borra proyectos o entregables que ya no uses.') : undefined}
            >
              <HardDrive size={12} aria-hidden="true" />
              {diskLow(stats.diskFree, stats.diskTotal)
                ? t('Disco casi lleno: {free} GB libres', { free: gb(stats.diskFree) })
                : stats.space
                  ? t('Disco {used} de {total} GB', { used: gb(stats.diskTotal - stats.diskFree), total: gb(stats.diskTotal) })
                  : t('Disco {free} GB libres', { free: gb(stats.diskFree) })}
            </span>
          )}
          <span className={cx(s.item, stats.cpu >= 85 && s.bad)} title={t('{n} núcleos', { n: stats.cores })}>
            <Cpu size={12} aria-hidden="true" />
            {t('CPU {n} %', { n: stats.cpu })}
          </span>
          <span className={cx(s.item, memPct >= 90 && s.bad)}>
            <MemoryStick size={12} aria-hidden="true" />
            {t('Memoria {used} de {total} GB', { used: gb(stats.memUsed), total: gb(stats.memTotal) })}
          </span>
        </span>
      )}
    </footer>
  )
}

/** Arriba, junto a la cuota: el primer aviso que te espera, en una píldora que abre la bandeja «Te necesita». */
export function WaitingPill() {
  const inbox = useCowork((st) => st.inbox)
  const first = useMemo(() => avisosPendientes(inbox).sort((a, b) => a.createdAt - b.createdAt)[0], [inbox])
  if (!first) return null
  const text = t('{what} te está esperando', { what: first.title })
  return (
    <button type="button" className={s.pill} onClick={() => useInboxAlert.getState().requestOpen()} title={text}>
      <span className={s.pillDot} aria-hidden="true" />
      <span className={s.pillText}>{text}</span>
    </button>
  )
}
