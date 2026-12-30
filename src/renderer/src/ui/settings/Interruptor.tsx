import { useEffect, useState, type ReactNode } from 'react'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './SettingsDialog.module.css'

/**
 * Interruptor de Ajustes. Responde al instante (umbral de Doherty): cambia de lado al pulsarlo aunque el ajuste tarde
 * en guardarse; si no llega a cambiar (falló o pidió confirmar), vuelve a como estaba.
 */
export function Switch({ on, label, onChange, color, disabled }: { on: boolean; label: string; onChange: () => void; color?: string; disabled?: boolean }) {
  const [flip, setFlip] = useState<boolean | null>(null)
  useEffect(() => setFlip(null), [on])
  // Mientras está ocupado (disabled) se espera; si deja de estarlo sin cambiar, vuelve.
  useEffect(() => {
    if (!disabled) setFlip(null)
  }, [disabled])
  useEffect(() => {
    if (flip === null || disabled) return
    const id = window.setTimeout(() => setFlip(null), 2500)
    return () => window.clearTimeout(id)
  }, [flip, disabled])
  const shown = flip ?? on
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      aria-label={label}
      disabled={disabled}
      className={cx(s.switchBtn)}
      onClick={() => {
        setFlip(!shown)
        onChange()
      }}
    >
      <span className={cx(u.switch, shown && u.switchOn)} style={color ? { ['--sw' as string]: color } : undefined} aria-hidden="true" />
    </button>
  )
}

export function ActionButton({ children, onClick, disabled, title, danger }: { children: ReactNode; onClick: () => void; disabled?: boolean; title?: string; danger?: boolean }) {
  return (
    <button type="button" className={cx(u.btn, u.btnSm, danger && u.btnDanger)} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  )
}
