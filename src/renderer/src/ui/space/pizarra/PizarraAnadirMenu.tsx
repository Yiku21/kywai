// El menú «Añadir» de la barra (como el de Miro): lo más usado, directo; el resto, en la galería de plantillas.
import { Columns3, FileText, GitCommitHorizontal, Grid2x2, LayoutTemplate, Presentation, Table2, Users, Workflow } from 'lucide-react'
import { t } from '@/lib/i18n'
import { plantillaPorId, type CategoriaPlantilla } from './pizarraPlantillas'
import s from './PizarraView.module.css'

const ICONOS: Record<string, typeof Table2> = {
  diagrama: Workflow, tabla: Table2, linea: GitCommitHorizontal, kanban: Columns3, matriz: Grid2x2, documento: FileText, diapositivas: Presentation
}

interface Props {
  ids: string[]
  alElegir: (id: string) => void
  alGaleria: (categoria: CategoriaPlantilla | null) => void
}

export function PizarraAnadirMenu({ ids, alElegir, alGaleria }: Props) {
  return (
    <div className={s.anadir} role="menu" aria-label={t('Añadir a la pizarra')} onPointerDown={(e) => e.stopPropagation()}>
      {ids.map((id) => {
        const p = plantillaPorId(id)
        if (!p) return null
        const Icono = ICONOS[id] ?? LayoutTemplate
        return (
          <button key={id} type="button" role="menuitem" className={s.anadirItem} onClick={() => alElegir(id)}>
            <Icono size={16} aria-hidden="true" />
            {p.nombre()}
          </button>
        )
      })}
      <button type="button" role="menuitem" className={s.anadirItem} onClick={() => alGaleria('reuniones')}>
        <Users size={16} aria-hidden="true" />
        {t('Actividades')}
      </button>
      <div className={s.ctxSep} role="separator" />
      <button type="button" role="menuitem" className={s.anadirItem} onClick={() => alGaleria(null)}>
        <LayoutTemplate size={16} aria-hidden="true" />
        {t('Ver todas las plantillas…')}
      </button>
    </div>
  )
}
