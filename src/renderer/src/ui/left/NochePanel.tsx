import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { BoardCard } from '@shared/board'
import { TOPES_DE_NOCHE, TURNO_DE_FABRICA, type TurnoNoche } from '@shared/turnoNoche'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import s from './RepoPanel.module.css'
import n from './NochePanel.module.css'

const HORAS = Array.from({ length: 24 }, (_, h) => h)
const hora = (h: number): string => `${String(h).padStart(2, '0')}:00`

/**
 * «Turno de noche» en el Tablero: encenderlo, elegir las horas y cuánta cuota puede gastar. Vale para todos los
 * proyectos; las tareas las eliges tú con la luna de cada tarjeta.
 */
export function NochePanel({ cards }: { cards: BoardCard[] }) {
  const turno = useCowork((st) => st.config?.turnoNoche)
  const [open, setOpen] = useState(false)
  const [ultimo, setUltimo] = useState<TurnoNoche>(turno ?? TURNO_DE_FABRICA)
  const [error, setError] = useState<string | null>(null)
  if (!api?.setTurnoNoche) return null

  const guardar = (next: TurnoNoche | null): void => {
    setError(null)
    // La zona es la de quien lo enciende: kywai Cloud corre en otra.
    const con = next && { ...next, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }
    if (con) setUltimo(con)
    api!.setTurnoNoche(con).catch((e) => setError(errorText(e)))
  }
  const v = turno ?? ultimo
  const esperan = cards.filter((c) => c.night && c.status === 'todo').length
  const resumen = turno ? t('de {a} a {b}, {n} tarjeta(s)', { a: hora(turno.desde), b: hora(turno.hasta), n: esperan }) : t('apagado')

  return (
    <section className={s.panel} aria-label={t('Turno de noche')}>
      <div className={s.head}>
        <button type="button" className={s.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronRight size={14} className={cx(s.chev, open && s.chevOpen)} aria-hidden="true" />
          {t('Turno de noche')}
          <span className={s.repo}>{resumen}</span>
        </button>
      </div>
      {open && (
        <div className={s.body}>
          <label className={n.on}>
            <input type="checkbox" checked={!!turno} onChange={(e) => guardar(e.target.checked ? ultimo : null)} />
            {t('Que el equipo haga de noche las tarjetas que yo marque con la luna')}
          </label>
          <div className={n.row}>
            <label>
              {t('Desde')}
              <select className={n.select} value={v.desde} disabled={!turno} onChange={(e) => guardar({ ...v, desde: Number(e.target.value) })}>
                {HORAS.filter((h) => h !== v.hasta).map((h) => (
                  <option key={h} value={h}>
                    {hora(h)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Hasta')}
              <select className={n.select} value={v.hasta} disabled={!turno} onChange={(e) => guardar({ ...v, hasta: Number(e.target.value) })}>
                {HORAS.filter((h) => h !== v.desde).map((h) => (
                  <option key={h} value={h}>
                    {hora(h)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Tope de cuota por agente')}
              <select className={n.select} value={v.tope} disabled={!turno} onChange={(e) => guardar({ ...v, tope: Number(e.target.value) })}>
                {[...new Set([...TOPES_DE_NOCHE, v.tope])].sort((a, b) => a - b).map((p) => (
                  <option key={p} value={p}>
                    {p} %
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className={s.note}>{t('Al llegar al tope, para. No borra, paga, publica ni envía nada: te lo deja preparado, con un resumen por la mañana.')}</p>
          <p className={s.note}>{t('Este equipo tiene que estar encendido. El tope no cuenta a los agentes que no dicen cuánta cuota les queda.')}</p>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
