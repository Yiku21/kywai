import { useMemo, useRef, useState } from 'react'
import { Gauge, Rocket, Sparkles, Users, Zap, type LucideIcon } from 'lucide-react'
import type { ChatEffort } from '@shared/types'
import { menuKeyNav, Popover } from '../common/Popover'
import { cx } from '../common/util'
import { playUi } from '@/lib/audio'
import { locale, t } from '@/lib/i18n'
import { effortCosts } from '@/lib/usageStats'
import { useCowork } from '@/store/cowork'
import { useAllUsageRuns } from '../usage/usageShared'
import u from '../common/ui.module.css'
import s from './Composer.module.css'

const KEY = 'kywai.chatEffort'

/** El esfuerzo elegido la última vez en este equipo («auto» si nunca se cambió o no se puede leer). */
export function savedEffort(): ChatEffort {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'low' || v === 'high' || v === 'team' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

function saveEffort(v: ChatEffort): void {
  try {
    if (v === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, v)
  } catch {
    /* sin almacenamiento: vale para esta sesión */
  }
}

const OPTIONS: { id: ChatEffort; icon: LucideIcon; label: () => string; detail: () => string }[] = [
  {
    id: 'auto',
    icon: Sparkles,
    label: () => t('Automático'),
    detail: () => t('kywai elige según la petición: lo sencillo al momento, lo importante con el equipo completo y revisión.')
  },
  {
    id: 'low',
    icon: Zap,
    label: () => t('Rápido'),
    detail: () => t('Modelos rápidos, menos esfuerzo y sin revisión. Gasta menos.')
  },
  {
    id: 'high',
    icon: Rocket,
    label: () => t('Máximo'),
    detail: () => t('Modelos más potentes y todo revisado. Para trabajos muy importantes o complicados; tarda y gasta más.')
  },
  {
    id: 'team',
    icon: Users,
    label: () => t('Equipo a fondo'),
    detail: () => t('Reparte entre agentes de empresas distintas que se pasan hallazgos y se corrigen entre ellos antes de responder. Lo más fiable; es lo que más tarda y más gasta.')
  }
]

/**
 * Selector de esfuerzo del chat, junto a adjuntar y dictar: Automático (por defecto), Rápido, Máximo o Equipo a fondo. Se recuerda en
 * este equipo y va con cada mensaje que envías.
 */
export function EffortPicker({ value, onChange, disabled }: { value: ChatEffort; onChange: (v: ChatEffort) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const current = OPTIONS.find((o) => o.id === value) ?? OPTIONS[0]
  const Icon = value === 'auto' ? Gauge : current.icon
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={cx(u.iconBtn, s.tool, value !== 'auto' && s.effortOn)}
        data-tour="esfuerzo"
        onClick={() => {
          playUi(open ? 'close' : 'open')
          setOpen(!open)
        }}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('Esfuerzo: {name}', { name: current.label() })}
        title={t('Esfuerzo: {name}', { name: current.label() })}
      >
        <Icon size={18} aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={ref}
        side="above"
        role="menu"
        ariaLabel={t('Esfuerzo')}
        className={s.effortMenu}
        initialFocus="first"
        onKeyDown={menuKeyNav}
      >
        <EffortOptions
          value={value}
          onPick={(id) => {
            saveEffort(id)
            onChange(id)
            setOpen(false)
          }}
        />
      </Popover>
    </>
  )
}

/** Los modos, cada uno con lo que gasta frente a Automático según tus propias peticiones (si ya hay bastantes). */
function EffortOptions({ value, onPick }: { value: ChatEffort; onPick: (v: ChatEffort) => void }) {
  useAllUsageRuns()
  const runs = useCowork((st) => st.usageRuns)
  const costs = useMemo(() => effortCosts(Object.values(runs)), [runs])
  const known = Object.keys(costs).length > 0
  return (
    <>
      {OPTIONS.map((o) => {
        const x = o.id === 'auto' ? (known ? 1 : undefined) : costs[o.id]
        return (
          <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === value} className={cx(s.effortItem, o.id === value && s.effortItemOn)} onClick={() => onPick(o.id)}>
            <o.icon size={16} aria-hidden="true" />
            <span>
              <strong>
                {o.label()}
                {x !== undefined && <em className={s.effortCost}>{t('gasta ×{n}', { n: x.toLocaleString(locale(), { maximumFractionDigits: 1 }) })}</em>}
              </strong>
              <small>{o.detail()}</small>
            </span>
          </button>
        )
      })}
      <p className={s.effortNote}>
        {known
          ? t('Lo que gasta cada modo sale de tus propias peticiones, comparado con Automático. Es orientativo: depende de lo que pidas.')
          : t('Cuando uses cada modo unas cuantas veces, aquí verás cuánto gasta comparado con Automático.')}
      </p>
    </>
  )
}
