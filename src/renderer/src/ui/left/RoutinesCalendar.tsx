import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Routine, RoutineRun } from '@shared/types'
import { WEEK_ORDER, dayKey, dayShort, describeTrigger, isScheduled, monthGrid, routineSlots, type RoutineSlot } from '@shared/routines'
import { locale, t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import c from './RoutinesCalendar.module.css'

/** Chips que caben en un día antes de «+N más». */
const SHOWN = 3

const STATUS_TEXT: Record<RoutineRun['status'], string> = {
  running: t('En marcha'),
  waiting: t('Esperando tu visto bueno'),
  ok: t('Hecha'),
  failed: t('Falló'),
  skipped: t('Saltada'),
  interrupted: t('Interrumpida')
}

const hour = (ts: number): string => new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })

function chipClass(slot: RoutineSlot): string {
  if (slot.kind === 'past') return slot.status === 'failed' || slot.status === 'interrupted' ? c.chipBad : slot.status === 'ok' ? c.chipOk : c.chipPast
  return slot.enabled ? c.chipNext : c.chipOff
}

function chipTitle(slot: RoutineSlot): string {
  const when = new Date(slot.at).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  if (slot.kind === 'past') return `${slot.name} · ${when} · ${slot.status ? STATUS_TEXT[slot.status] : ''}`
  return `${slot.name} · ${when}${slot.enabled ? '' : ` · ${t('apagada')}`}`
}

/**
 * Calendario de las rutinas (1.103.0): el mes con lo que ya pasó (su historial, en verde o rojo) y lo que viene según
 * su horario (azul; atenuadas las apagadas). Las que no tienen hora (webhook, carpeta, app) salen debajo.
 */
export function RoutinesCalendar({ routines, now = Date.now() }: { routines: Routine[]; now?: number }) {
  const today = new Date(now)
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const days = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor])
  const slots = useMemo(() => routineSlots(routines, days[0].getTime(), days[41].getTime() + 24 * 3_600_000, now), [routines, days, now])
  const byDay = useMemo(() => {
    const m = new Map<string, RoutineSlot[]>()
    for (const sl of slots) {
      const k = dayKey(sl.at)
      m.set(k, [...(m.get(k) ?? []), sl])
    }
    return m
  }, [slots])
  const loose = routines.filter((r) => !isScheduled(r.trigger))
  const month = cursor.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })
  const move = (by: number): void => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + by, 1))
  const todayKey = dayKey(today)
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => days.slice(w * 7, w * 7 + 7))

  return (
    <div className={c.wrap}>
      <div className={c.bar}>
        <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Mes anterior')} title={t('Mes anterior')} onClick={() => move(-1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className={c.month} aria-live="polite">
          {month}
        </span>
        <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Mes siguiente')} title={t('Mes siguiente')} onClick={() => move(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <button type="button" className={cx(u.btn, u.btnSm, c.todayBtn)} onClick={() => setCursor(new Date(today.getFullYear(), today.getMonth(), 1))}>
          {t('Hoy')}
        </button>
      </div>

      <table className={c.grid}>
        <thead>
          <tr>
            {WEEK_ORDER.map((d) => (
              <th key={d} scope="col" className={c.dow}>
                {dayShort(d)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={dayKey(week[0])}>
              {week.map((d) => {
                const k = dayKey(d)
                const list = byDay.get(k) ?? []
                const outside = d.getMonth() !== cursor.getMonth()
                return (
                  <td key={k} className={cx(c.day, outside && c.outside, k === todayKey && c.today)}>
                    <span className={c.num}>{d.getDate()}</span>
                    {list.length > 0 && (
                      <ul className={c.chips}>
                        {list.slice(0, SHOWN).map((sl, i) => (
                          <li key={`${sl.routineId}-${sl.at}-${i}`} className={cx(c.chip, chipClass(sl))} title={chipTitle(sl)}>
                            <span className={c.time}>{hour(sl.at)}</span> <span className={c.name}>{sl.name}</span>
                          </li>
                        ))}
                        {list.length > SHOWN && (
                          <li className={c.more} title={list.slice(SHOWN).map(chipTitle).join('\n')}>
                            {t('+{n} más', { n: list.length - SHOWN })}
                          </li>
                        )}
                      </ul>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className={c.legend}>
        <span className={cx(c.key, c.chipNext)}>{t('Próximas')}</span>
        <span className={cx(c.key, c.chipOff)}>{t('Apagadas')}</span>
        <span className={cx(c.key, c.chipOk)}>{t('Hechas')}</span>
        <span className={cx(c.key, c.chipBad)}>{t('Fallaron')}</span>
      </p>

      {loose.length > 0 && (
        <div className={c.loose}>
          <span className={c.looseLabel}>{t('Sin hora fija')}</span>
          <ul>
            {loose.map((r) => (
              <li key={r.id} className={r.enabled ? undefined : c.looseOff}>
                <b>{r.name}</b> · {describeTrigger(r.trigger)}
                {r.enabled ? '' : ` · ${t('apagada')}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
