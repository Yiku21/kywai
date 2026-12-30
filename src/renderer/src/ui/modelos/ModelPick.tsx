import { useState } from 'react'
import { Plus, Server } from 'lucide-react'
import type { KeyProvider } from '@shared/keyProviders'
import { agentLogo } from '@/lib/agentLogo'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './Modelos.module.css'

export function ProviderIcon({ p }: { p: Pick<KeyProvider, 'id' | 'name' | 'logo'> }) {
  const logo = p.logo ? agentLogo(p.logo) : undefined
  return (
    <span className={s.logo} aria-hidden="true">
      {logo ? <img src={logo} alt="" width={20} height={20} /> : p.id === 'custom' ? <Server size={16} /> : p.name[0]}
    </span>
  )
}

/** Los modelos que ofrece un proveedor, con buscador si son muchos: se añade el que se pulse. */
export function ModelPick({ models, disabled, onPick }: { models: string[]; disabled: boolean; onPick: (model: string) => void }) {
  const [filter, setFilter] = useState('')
  const shown = models.filter((m) => m.toLowerCase().includes(filter.trim().toLowerCase()))
  return (
    <>
      {models.length > 8 && <input className={s.input} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('Buscar entre {n} modelos', { n: models.length })} aria-label={t('Buscar entre {n} modelos', { n: models.length })} />}
      <ul className={cx(s.rows, s.modelList)}>
        {shown.map((m) => (
          <li key={m} className={s.row}>
            <span className={s.rowText}>
              <strong>{m}</strong>
            </span>
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={disabled} onClick={() => onPick(m)} aria-label={t('Añadir {name}', { name: m })}>
              <Plus size={13} aria-hidden="true" /> {t('Añadir')}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
