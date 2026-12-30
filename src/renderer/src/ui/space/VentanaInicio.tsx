// Los atajos de Inicio que no son un chat (Archivos, Rutinas, En vivo) se abren en primer plano, en una ventana encima
// de Inicio, como «Uso y coste» (7 dic 2026: «si le doy a En vivo me lleva a chat en vez de ponerlo igual»).
// Se estira, se maximiza y recuerda su tamaño (ResizableWin), y se cierra con Esc, la X o pulsando fuera.
import type { ReactNode } from 'react'
import { CalendarClock, FolderOpen, MonitorPlay, X } from 'lucide-react'
import { useEscapeClose } from '../common/hooks'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './VentanaInicio.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { FilesView } from '../left/FilesView'
import { PlantillasRutinas } from '../left/PlantillasRutinas'
import { RoutinesView } from '../left/RoutinesView'
import { LiveScreensTab } from '../preview/LiveScreens'

export type VentanaInicioId = 'archivos' | 'rutinas' | 'plantillas' | 'vivo'

interface Cuerpo {
  onClose: () => void
  /** Con «rutinas», la rutina lista que se abre ya rellena. */
  plantilla?: string
  /** Con «plantillas», lo que pasa al elegir una. */
  onElegirPlantilla?: (id: string) => void
}

const VENTANAS: Record<VentanaInicioId, { titulo: () => string; icono: typeof X; cuerpo: (c: Cuerpo) => ReactNode }> = {
  archivos: { titulo: () => t('Archivos'), icono: FolderOpen, cuerpo: () => <FilesView /> },
  rutinas: { titulo: () => t('Rutinas'), icono: CalendarClock, cuerpo: ({ plantilla }) => <RoutinesView plantilla={plantilla} /> },
  // «Ver todas» de Inicio: todas las rutinas listas con sus filtros (24 dic 2026).
  plantillas: { titulo: () => t('Rutinas listas'), icono: CalendarClock, cuerpo: ({ onElegirPlantilla }) => <PlantillasRutinas onElegir={(id) => onElegirPlantilla?.(id)} /> },
  // «En vivo» se cierra sola cuando ya nadie trabaja (15 dic 2026).
  vivo: { titulo: () => t('En vivo'), icono: MonitorPlay, cuerpo: ({ onClose }) => <LiveScreensTab onEmpty={onClose} /> }
}

export function VentanaInicio({ id, plantilla, onClose, onElegirPlantilla }: { id: VentanaInicioId } & Cuerpo) {
  const rz = useResizableWin(`inicio-${id}`)
  useEscapeClose(onClose)
  const v = VENTANAS[id]
  const Icono = v.icono
  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="ventana-inicio-titulo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, s.dialog)} data-ventana={id} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <Icono size={20} aria-hidden="true" className={r.headIcon} />
          <h2 id="ventana-inicio-titulo" className={cx(r.title, s.titulo)}>
            {v.titulo()}
          </h2>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className={s.cuerpo}>{v.cuerpo({ onClose, plantilla, onElegirPlantilla })}</div>
      </div>
    </div>
  )
}
