import { useEffect, useRef } from 'react'
import { ShieldAlert } from 'lucide-react'
import { FULL_ACCESS_POINTS } from '@shared/accesoCompleto'
import { t } from '@/lib/i18n'
import { useEscape } from '../common/hooks'
import { toBody } from '../common/toBody'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from '../header/RemoteAccess.module.css'

/** El paso explícito antes de dar «Acceso completo»: dice qué implica y no cambia nada hasta que se confirma. */
export function FullAccessDialog({ project, onConfirm, onClose }: { project?: string; onConfirm: () => void; onClose: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null)
  useEscape(true, onClose)
  useEffect(() => cancel.current?.focus(), [])
  return toBody(
    <div
      className={s.backdrop}
      // Por encima del menú de la rueda ⚙, desde donde también se abre.
      style={{ zIndex: 1100 }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="full-access-title"
      aria-describedby="full-access-text"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      // Que las flechas no muevan el menú de debajo.
      onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
    >
      <div className={s.dialog} style={{ width: 'min(460px, 100%)' }}>
        <header className={s.head}>
          <ShieldAlert size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="full-access-title" className={s.title}>
              {t('¿Dar acceso completo a los agentes?')}
            </h2>
            <p className={s.subtitle}>{project ? t('En el proyecto «{name}», los agentes trabajarán sin pedirte permiso:', { name: project }) : t('Los agentes trabajarán sin pedirte permiso:')}</p>
          </div>
        </header>
        <div className={s.body}>
          <ul id="full-access-text" className={s.rowText} style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8, fontSize: 14, lineHeight: 1.45, color: 'var(--text-1)' }}>
            {FULL_ACCESS_POINTS.map((p) => (
              <li key={p}>{t(p)}</li>
            ))}
          </ul>
          <p className={s.note}>{t('Vale para las tareas nuevas. Puedes volver a limitarlos cuando quieras.')}</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button ref={cancel} type="button" className={cx(u.btn, u.btnGhost)} onClick={onClose}>
              {t('Cancelar')}
            </button>
            <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={onConfirm}>
              {t('Dar acceso completo')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
