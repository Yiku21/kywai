// El menú del tablero (el ⋮ de la cabecera, como el de Miro): Tablero, Editar, Ver, Preferencias y Accesibilidad,
// cada uno con su submenú. Solo pinta; PizarraView le da las entradas y lo que hace cada una.
import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { cx } from '../../common/util'
import s from './PizarraView.module.css'

type Icono = React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>

export type Entrada =
  | { sep: true }
  | {
      texto: string
      icono?: Icono
      atajo?: string
      /** Interruptor: se pinta la pastilla encendida o apagada. */
      interruptor?: boolean
      /** Opción elegida de un grupo: se pinta una marca. */
      marcado?: boolean
      off?: boolean
      /** Si se pone, el menú sigue abierto al elegirla (los interruptores). */
      mantener?: boolean
      alElegir?: () => void
      sub?: Entrada[]
    }

interface Props {
  entradas: Entrada[]
  alCerrar: () => void
}

function Lista({ entradas, alCerrar, nivel }: { entradas: Entrada[]; alCerrar: () => void; nivel: number }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  return (
    <>
      {entradas.map((e, i) => {
        if ('sep' in e) return <div key={'s' + i} className={s.ctxSep} role="separator" />
        const Icono = e.icono
        if (e.sub) {
          const on = abierto === e.texto
          return (
            <div key={e.texto} className={s.ctxSubWrap} onPointerEnter={() => setAbierto(e.texto)} onPointerLeave={() => setAbierto(null)}>
              <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={on} disabled={e.off} className={cx(s.ctxItem, on && s.ctxItemOn)} onClick={() => setAbierto(on ? null : e.texto)}>
                {Icono ? <Icono size={15} aria-hidden="true" /> : <span className={s.ctxHueco} aria-hidden="true" />}
                <span className={s.ctxTexto}>{e.texto}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
              {on && !e.off && (
                <div className={cx(s.ctx, s.ctxSub)} role="menu" style={{ width: 280 }}>
                  <Lista entradas={e.sub} alCerrar={alCerrar} nivel={nivel + 1} />
                </div>
              )}
            </div>
          )
        }
        return (
          <button
            key={e.texto}
            type="button"
            role={e.interruptor !== undefined ? 'menuitemcheckbox' : e.marcado !== undefined ? 'menuitemradio' : 'menuitem'}
            aria-checked={e.interruptor !== undefined ? e.interruptor : e.marcado}
            disabled={e.off}
            className={s.ctxItem}
            onClick={() => {
              e.alElegir?.()
              if (!e.mantener) alCerrar()
            }}
          >
            {Icono ? <Icono size={15} aria-hidden="true" /> : <span className={s.ctxHueco} aria-hidden="true" />}
            <span className={s.ctxTexto}>{e.texto}</span>
            {e.atajo && <span className={s.ctxAtajo}>{e.atajo}</span>}
            {e.interruptor !== undefined && <span className={cx(s.pastilla, e.interruptor && s.pastillaOn)} aria-hidden="true" />}
            {e.marcado && <Check size={14} aria-hidden="true" />}
          </button>
        )
      })}
    </>
  )
}

export function PizarraMenuTablero({ entradas, alCerrar }: Props) {
  return (
    <div className={cx(s.ctx, s.menuTablero)} role="menu" onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <Lista entradas={entradas} alCerrar={alCerrar} nivel={0} />
    </div>
  )
}
