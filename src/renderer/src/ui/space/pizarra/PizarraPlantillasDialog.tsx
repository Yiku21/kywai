// La galería de plantillas de la pizarra (como la de Miro): categorías a la izquierda, buscador y tarjetas.
import { useEffect, useState } from 'react'
import { LayoutTemplate, Save, Search, Trash2, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { CATEGORIAS, borrarMiPlantilla, buscarPlantillas, leerMisPlantillas, type CategoriaPlantilla } from './pizarraPlantillas'
import s from './PizarraPlantillas.module.css'

interface Props {
  /** Categoría con la que se abre (null = todas; 'mias' = mis plantillas). */
  inicial?: CategoriaPlantilla | 'mias' | null
  alElegir: (id: string) => void
  /** Guarda lo que hay en la pizarra como plantilla propia (false si no había nada que guardar). */
  alGuardarActual: (nombre: string) => boolean
  alCerrar: () => void
}

export function PizarraPlantillasDialog({ inicial = null, alElegir, alGuardarActual, alCerrar }: Props) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<CategoriaPlantilla | 'mias' | null>(inicial)
  const [nombreNueva, setNombreNueva] = useState('')
  const [nota, setNota] = useState<string | null>(null)
  const [, setRefresco] = useState(0)
  useEffect(() => {
    const fn = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        alCerrar()
      }
    }
    window.addEventListener('keydown', fn, true)
    return () => window.removeEventListener('keydown', fn, true)
  }, [alCerrar])
  const mias = leerMisPlantillas()
  const norm = (x: string): string => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const misFiltradas = mias.filter((m) => !q.trim() || norm(m.nombre).includes(norm(q.trim())))
  const lista = cat === 'mias' ? [] : buscarPlantillas(q, cat)
  const guardar = (): void => {
    const ok = alGuardarActual(nombreNueva)
    setNota(ok ? t('Plantilla guardada en Mis plantillas.') : t('No hay nada que guardar (o no cabe en este equipo).'))
    if (ok) {
      setNombreNueva('')
      setRefresco((n) => n + 1)
    }
  }
  return (
    <div className={s.fondo} onPointerDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div className={s.caja} role="dialog" aria-modal="true" aria-label={t('Plantillas')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
        <nav className={s.lateral} aria-label={t('Categorías')}>
          <button type="button" className={cx(s.cat, cat === null && s.catOn)} onClick={() => setCat(null)}>
            <LayoutTemplate size={15} aria-hidden="true" /> {t('Todas las plantillas')}
          </button>
          <button type="button" className={cx(s.cat, cat === 'mias' && s.catOn)} onClick={() => setCat('mias')}>
            <Save size={15} aria-hidden="true" /> {t('Mis plantillas')}
          </button>
          <h3 className={s.catTitulo}>{t('Casos de uso')}</h3>
          {CATEGORIAS.map((c) => (
            <button key={c.id} type="button" className={cx(s.cat, cat === c.id && s.catOn)} onClick={() => setCat(c.id)}>
              {c.nombre()}
            </button>
          ))}
        </nav>
        <div className={s.principal}>
          <div className={s.cabecera}>
            <label className={s.buscar}>
              <Search size={15} aria-hidden="true" />
              <input value={q} autoFocus placeholder={t('Buscar plantillas por nombre o categoría')} aria-label={t('Buscar plantillas por nombre o categoría')} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Cerrar')} title={t('Cerrar')}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <h2 className={s.titulo}>{cat === 'mias' ? t('Mis plantillas') : cat ? CATEGORIAS.find((c) => c.id === cat)?.nombre() : t('Todas las plantillas')}</h2>
          {cat === 'mias' && (
            <div className={s.guardar}>
              <input value={nombreNueva} maxLength={60} placeholder={t('Nombre de la plantilla')} aria-label={t('Nombre de la plantilla')} onChange={(e) => setNombreNueva(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && guardar()} />
              <button type="button" className={s.botonGuardar} onClick={guardar}>
                <Save size={15} aria-hidden="true" /> {t('Guardar esta pizarra como plantilla')}
              </button>
              <p className={s.notaGuardar}>{nota ?? t('Se guardan en este equipo, sin imágenes ni archivos.')}</p>
            </div>
          )}
          {cat === 'mias' && misFiltradas.length === 0 && <p className={s.vacio}>{t('Todavía no has guardado ninguna plantilla.')}</p>}
          {cat !== 'mias' && lista.length === 0 && misFiltradas.length === 0 ? (
            <p className={s.vacio}>{t('No hay plantillas con ese nombre.')}</p>
          ) : (
            <div className={s.rejilla}>
              {(cat === null ? misFiltradas : cat === 'mias' ? misFiltradas : []).map((m) => (
                <div key={m.id} className={s.tarjetaMia}>
                  <button type="button" className={s.tarjeta} onClick={() => alElegir(m.id)} aria-label={m.nombre}>
                    <span className={s.icono} aria-hidden="true">⭐</span>
                    <strong>{m.nombre}</strong>
                    <small>{t('Tu plantilla')}</small>
                  </button>
                  <button type="button" className={s.borrarMia} onClick={() => { borrarMiPlantilla(m.id); setRefresco((n) => n + 1) }} aria-label={t('Borrar la plantilla')} title={t('Borrar la plantilla')}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {lista.map((p) => (
                <button key={p.id} type="button" className={s.tarjeta} onClick={() => alElegir(p.id)} aria-label={p.nombre()}>
                  <span className={s.icono} aria-hidden="true">{p.icono}</span>
                  <strong>{p.nombre()}</strong>
                  <small>{p.descripcion()}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
