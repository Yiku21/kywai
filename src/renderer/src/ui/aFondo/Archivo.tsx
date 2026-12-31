import { useEffect, useRef, useState } from 'react'
import { ExternalLink, X } from 'lucide-react'
import type { AFondoCita, AFondoTrozo } from '@shared/aFondo'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useEscape } from '../common/hooks'
import { errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './AFondo.module.css'
import { nombreDe } from './nombreDe'

/** El archivo citado, con sus líneas marcadas y a la vista. */
export function Archivo({ id, cita, direccion, cerrar }: { id: string; cita: AFondoCita; direccion?: string; cerrar: () => void }) {
  const [trozo, setTrozo] = useState<AFondoTrozo | null>(null)
  const [fallo, setFallo] = useState('')
  const marca = useRef<HTMLDivElement>(null)
  useEscape(true, cerrar)
  useEffect(() => {
    let vivo = true
    setFallo('')
    setTrozo((x) => (x?.ruta === cita.ruta ? x : null))
    api?.aFondoTrozo?.(id, cita.ruta).then((x) => vivo && setTrozo(x), (e) => vivo && setFallo(errorText(e)))
    return () => {
      vivo = false
    }
  }, [id, cita.ruta])
  useEffect(() => {
    if (trozo) marca.current?.scrollIntoView?.({ block: 'center' })
  }, [trozo, cita])
  const dentro = (n: number): boolean => !!cita.desde && n >= cita.desde && n <= (cita.hasta ?? cita.desde)
  return (
    <aside className={s.archivo} aria-label={nombreDe(cita.ruta)}>
      <header>
        <span title={direccion ?? nombreDe(cita.ruta)}>{nombreDe(cita.ruta)}</span>
        {direccion && (
          <a className={u.iconBtn} href={direccion} target="_blank" rel="noreferrer noopener" aria-label={t('Abrir la página original')} title={t('Abrir la página original')}>
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        )}
        <button type="button" className={u.iconBtn} aria-label={t('Cerrar')} title={t('Cerrar')} onClick={cerrar}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      {fallo && <p className={s.aviso} role="alert">{fallo}</p>}
      {trozo && (
        <div className={s.codigo} data-prosa={nombreDe(cita.ruta) !== cita.ruta || undefined} tabIndex={0}>
          <div>
            {trozo.lineas.map((l, i) => (
              <div key={i} ref={i + 1 === cita.desde ? marca : undefined} data-marca={dentro(i + 1) || undefined}>
                <i>{i + 1}</i>
                <code>{l || ' '}</code>
              </div>
            ))}
            {trozo.total > trozo.lineas.length && <p className={s.pista}>{t('El archivo sigue: aquí salen sus primeras {n} líneas.', { n: trozo.lineas.length })}</p>}
          </div>
        </div>
      )}
    </aside>
  )
}
