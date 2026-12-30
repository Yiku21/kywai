import { useState } from 'react'
import { Clock3, Plus } from 'lucide-react'
import { describeTrigger } from '@shared/routines'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import { CATEGORIAS_RUTINA, PLANTILLAS_EN_INICIO, plantillasRutinas, RUTINA_EN_BLANCO, type CategoriaRutina } from './rutinasListas'
import s from './PlantillasRutinas.module.css'

type Elegir = (plantilla: string) => void

/** Todas las rutinas listas, con filtros por categoría: qué hace cada una y cuándo, y «Empezar de cero» al final. */
export function PlantillasRutinas({ onElegir }: { onElegir: Elegir }) {
  const [categoria, setCategoria] = useState<CategoriaRutina | 'todas'>('todas')
  const todas = plantillasRutinas()
  const filtros: Array<{ id: CategoriaRutina | 'todas'; nombre: string }> = [{ id: 'todas', nombre: t('Todas') }, ...CATEGORIAS_RUTINA]
  return (
    <div className={s.todo}>
      <div className={s.filtros} role="group" aria-label={t('Categorías de rutinas')}>
        {filtros.map((f) => (
          <button key={f.id} type="button" className={s.filtro} aria-pressed={categoria === f.id} onClick={() => setCategoria(f.id)}>
            {f.nombre}
            <span>{f.id === 'todas' ? todas.length : todas.filter((p) => p.categoria === f.id).length}</span>
          </button>
        ))}
      </div>
      <ul className={s.rejilla} aria-label={t('Plantillas de rutinas')} data-reflow>
        {todas
          .filter((p) => categoria === 'todas' || p.categoria === categoria)
          .map(({ id, nombre, resumen, cuando, icono: Icono }) => (
            <li key={id}>
              <button type="button" className={s.tarjeta} onClick={() => onElegir(id)}>
                <span className={s.cabeza}>
                  <span className={s.icono} aria-hidden="true">
                    <Icono size={16} />
                  </span>
                  <b>{nombre}</b>
                </span>
                <span className={s.resumen}>{resumen}</span>
                <span className={s.cuando}>
                  <Clock3 size={12} aria-hidden="true" />
                  {describeTrigger(cuando)}
                </span>
              </button>
            </li>
          ))}
        <li>
          <button type="button" className={cx(s.tarjeta, s.blanco)} onClick={() => onElegir(RUTINA_EN_BLANCO)}>
            <Plus size={18} aria-hidden="true" />
            <b>{t('Empezar de cero')}</b>
            <span className={s.cuando}>{t('Escribe qué hacer y cuándo')}</span>
          </button>
        </li>
      </ul>
    </div>
  )
}

/** Las primeras, en casillas finas para Inicio: icono, nombre y cuándo (lo que hace sale al pasar el ratón). */
export function RutinasDeInicio({ onElegir }: { onElegir: Elegir }) {
  return (
    <ul className={s.finas} aria-label={t('Plantillas de rutinas')}>
      {plantillasRutinas()
        .slice(0, PLANTILLAS_EN_INICIO)
        .map(({ id, nombre, resumen, cuando, icono: Icono }) => (
          <li key={id}>
            <button type="button" className={s.fina} title={resumen} onClick={() => onElegir(id)}>
              <Icono size={16} aria-hidden="true" />
              <span>
                <b>{nombre}</b>
                <small>{describeTrigger(cuando)}</small>
              </span>
            </button>
          </li>
        ))}
    </ul>
  )
}
