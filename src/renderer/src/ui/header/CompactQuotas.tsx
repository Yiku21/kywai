import { useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { QuotaInfo } from '@shared/types'
import { useCowork, useData, type DataSlice } from '@/store/cowork'
import { Popover } from '../common/Popover'
import { cx, plural } from '../common/util'
import { QuotaChip } from '../quota/QuotaChip'
import { agentsInUse, describeQuota, levelColor, summarizeQuotas } from '../quota/quotaView'
import s from './CompactQuotas.module.css'
import { t } from '@/lib/i18n'

/** Los agentes en uso como un solo texto: así el botón no se vuelve a pintar con cada avance de una tarea. */
function inUseKey(d: DataSlice): string {
  return agentsInUse(Object.values(d.tasks)).join('\n')
}

/**
 * Una sola ficha de cuota en la cabecera (antes, una por suscripción): el anillo, el nombre y el % del agente en uso
 * al que MENOS le queda (ver `summarizeQuotas`) y un punto si alguno va justo. Al pulsarla salen todas, cada una con su detalle.
 */
export function CompactQuotas({ quotas }: { quotas: QuotaInfo[] }) {
  const thresholds = useCowork((st) => st.config.thresholds)
  const plannerOrder = useCowork((st) => st.config.plannerOrder)
  const main = useData((d) => plannerOrder.find((id) => d.agents[id]?.enabled))
  const inUse = useData(inUseKey)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const popId = useId()

  const sum = summarizeQuotas(quotas, thresholds, { inUse: inUse ? inUse.split('\n') : [], main })
  const shown =
    sum.shownPct != null && sum.shownLabel != null
      ? { label: sum.shownLabel, pct: sum.shownPct, text: `${sum.shownEstimate ? '≈' : ''}${sum.shownPct}`, color: sum.shownColor }
      : null
  // El borde solo se tiñe cuando ningún agente tiene margen; con alguno, basta el punto.
  const tone = sum.available > 0 ? undefined : sum.dot === 'warn' ? s.warn : sum.dot ? s.alert : undefined
  const detail = quotas.map((q) => describeQuota(q, thresholds, undefined).sentence).join('. ')
  const lead = shown
    ? sum.shownIsMain
      ? t('Tu agente principal: {label} ({pct} %)', { label: shown.label, pct: shown.text })
      : t('La cuota más justa: {label} ({pct} %)', { label: shown.label, pct: shown.text })
    : ''
  const summary = lead ? `${lead}. ${detail}` : detail
  const label = sum.flagged > 0 ? t('Cuotas: {n}', { n: plural(sum.flagged, t('aviso'), t('avisos')) }) : t('Cuotas')
  // Anillo: la parte llena es lo que queda (r=6 → perímetro ≈ 37,7).
  const dash = shown ? (37.7 * shown.pct) / 100 : 0

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={cx(s.btn, tone)}
        aria-label={`${label}. ${summary}`}
        title={summary}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <svg className={s.ring} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6" className={s.ringTrack} />
          {shown && <circle cx="8" cy="8" r="6" className={s.ringFill} style={{ stroke: shown.color }} strokeDasharray={`${dash} 40`} />}
        </svg>
        <span className={s.text}>
          {shown ? (
            <>
              <span className={s.name}>{shown.label}</span> {t('{pct} %', { pct: shown.text })}
            </>
          ) : (
            t('Cuotas')
          )}
        </span>
        {sum.dot && <span className={s.dot} style={{ background: levelColor(sum.dot, undefined) }} aria-hidden="true" />}
        <ChevronDown size={14} className={s.chev} aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={ref}
        align="end"
        role="dialog"
        ariaLabel={t('Cuota restante')}
        id={popId}
        className={s.pop}
      >
        <div className={s.caption}>{t('Cuota restante')}</div>
        <ul className={s.list}>
          {quotas.map((q) => (
            <li key={q.id}>
              <QuotaChip quota={q} block />
            </li>
          ))}
        </ul>
      </Popover>
    </>
  )
}
