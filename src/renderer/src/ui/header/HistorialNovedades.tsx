import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { History, X } from 'lucide-react'
import type { PatchNote } from '@shared/patchNotes'
import { noteText, notesFor, sortForDisplay } from '@shared/patchNotesUtil'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './RemoteAccess.module.css'
import n from './WhatsNewDialog.module.css'
import h from './HistorialNovedades.module.css'
import { lang, locale, t } from '@/lib/i18n'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { myAccountUrl } from './myAccount'
import { SeDibuja } from '../common/SeDibuja'

/**
 * «Novedades…» del menú ⚙ / de la cuenta (19 dic 2026: «si quiero ver lo que se actualizó en el último momento
 * tengo que irme hasta la página web»). Todas las notas de parche (src/shared/patchNotes.ts), por días, de la más nueva
 * a la más vieja; dentro de cada día, primero lo destacado. Las notas viajan con la app, así que salen sin conexión y
 * siempre van a juego con la versión que tienes. Se cargan aparte (import dinámico) para no engordar el arranque.
 */

/** Días que se enseñan de golpe; «Ver más antiguas» añade otros tantos. */
export const DIAS_POR_PAGINA = 10

export interface DiaDeNovedades {
  fecha: string
  notas: PatchNote[]
}

/** Agrupa por día (de la más nueva a la más vieja) y ordena cada día con lo destacado primero. */
export function agruparPorDia(notas: PatchNote[]): DiaDeNovedades[] {
  const porDia = new Map<string, PatchNote[]>()
  for (const nota of notas) {
    const lista = porDia.get(nota.fecha)
    if (lista) lista.push(nota)
    else porDia.set(nota.fecha, [nota])
  }
  return [...porDia.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([fecha, lista]) => ({ fecha, notas: sortForDisplay(lista) }))
}

function nombreDelDia(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number)
  if (!y || !m || !d) return fecha
  try {
    return new Date(y, m - 1, d).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return fecha
  }
}

export function HistorialNovedades({ onClose }: { onClose: () => void }) {
  const rz = useResizableWin('historial-novedades')
  const [dias, setDias] = useState<DiaDeNovedades[] | null>(null)
  const [fallo, setFallo] = useState(false)
  const [cuantos, setCuantos] = useState(DIAS_POR_PAGINA)

  useEffect(() => {
    let alive = true
    import('@shared/patchNotes').then(
      (m) => alive && setDias(agruparPorDia(notesFor(m.PATCH_NOTES, !!myAccountUrl()))),
      () => alive && setFallo(true)
    )
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const l = lang()
  const visibles = useMemo(() => dias?.slice(0, cuantos) ?? [], [dias, cuantos])

  return createPortal(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="historial-novedades-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(s.dialog, n.dialog)} style={rz.style}>
        <header className={s.head} onDoubleClick={titleDoubleClick(rz)}>
          <History size={20} aria-hidden="true" className={s.headIcon} />
          <div>
            <h2 id="historial-novedades-title" className={s.title}>
              {t('Novedades de kywai')}
            </h2>
            <p className={s.subtitle}>{t('Todas las actualizaciones, de la más nueva a la más vieja')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {fallo ? (
            <p className={s.rowHint}>{t('No se pudieron cargar las novedades.')}</p>
          ) : !dias ? (
            <SeDibuja label={t('Cargando novedades…')} />
          ) : (
            <div className={cx(n.scroll, h.scroll)}>
              {visibles.map((dia) => (
                <section key={dia.fecha} className={h.dia} aria-label={nombreDelDia(dia.fecha)}>
                  <h3 className={h.fecha}>{nombreDelDia(dia.fecha)}</h3>
                  <ul className={h.lista}>
                    {dia.notas.map((nota) => (
                      <li key={nota.id} className={cx(nota.tipo === 'destacado' && h.destacado)}>
                        <span className={cx(n.badge, nota.tipo === 'destacado' ? h.badgeTop : nota.tipo === 'arreglo' ? n.badgeFix : n.badgeImp)}>
                          {nota.tipo === 'destacado' ? t('Destacado') : nota.tipo === 'arreglo' ? t('Arreglo') : t('Mejora')}
                        </span>
                        <span className={h.texto}>
                          <span className={h.titulo}>{noteText(nota.titulo, l)}</span>
                          {nota.tipo === 'destacado' && nota.texto && <span className={h.detalle}>{noteText(nota.texto, l)}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {dias.length > cuantos && (
                <button type="button" className={cx(u.btn, h.mas)} onClick={() => setCuantos((c) => c + DIAS_POR_PAGINA)}>
                  {t('Ver más antiguas')}
                </button>
              )}
            </div>
          )}

          <div className={n.foot}>
            <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={onClose}>
              {t('Cerrar')}
            </button>
          </div>
        </div>
      </div>
      {rz.grips}
    </div>,
    document.body
  )
}
