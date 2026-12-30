import { useEffect, useState } from 'react'
import type { PendingUpdate } from '@shared/types'
import { cloudUpdateProgress, UPDATE_STEPS, withAskedAt } from '@/lib/cloudUpdateProgress'
import { api } from '@/lib/api'
import { useCowork } from '@/store/cowork'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import s from './CloudUpdateProgress.module.css'

/**
 * La barra de «Actualizar ahora» en kywai Cloud (1.30.30): pasos reales del servidor y el tiempo que falta. Sale en el
 * aviso de abajo y en ⚙ → Buscar actualizaciones. Al terminar, la página se recarga sola con la versión nueva.
 *
 * 1.30.48: sale en cuanto se pulsa (con la hora del clic si el proceso de la app aún no ha contestado) y pregunta ella
 * misma cada 3 s en qué paso va el servidor, sin depender de que llegue el evento. Así nadie piensa que se ha roto.
 */
export function CloudUpdateProgress({ pending, askedAt = null }: { pending: PendingUpdate; askedAt?: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    const a = api
    if (!a?.updatePending) return
    const id = setInterval(() => {
      a.updatePending().then(
        (p) => {
          if (p?.cloud) useCowork.setState({ updatePending: p })
        },
        () => undefined
      )
    }, 3000)
    return () => clearInterval(id)
  }, [])
  const progress = cloudUpdateProgress(withAskedAt(pending, askedAt), now)
  if (!progress) return null
  const left = progress.secondsLeft >= 60 ? t('Unos {n} min más', { n: Math.round(progress.secondsLeft / 60) }) : t('Unos {n} s más', { n: progress.secondsLeft })
  return (
    <div className={s.wrap}>
      <div className={s.track} role="progressbar" aria-label={t('Actualizando tu espacio')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.pct)}>
        <div className={s.fill} style={{ width: progress.pct + '%' }} />
      </div>
      <div className={s.steps}>
        {UPDATE_STEPS.map((step, i) => (
          <span key={step.label} className={cx(i < progress.step && s.done, i === progress.step && s.now)}>
            {i < progress.step ? '✓ ' : ''}
            {t(step.label)}
          </span>
        ))}
      </div>
      <span className={s.left}>{left}. {t('Lo que tengas en marcha sigue solo y la página se recarga sola.')}</span>
    </div>
  )
}
