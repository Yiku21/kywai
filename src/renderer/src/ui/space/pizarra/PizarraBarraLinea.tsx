// La barra de las líneas y flechas de kywai Colab, como la de Miro: recta, en codo o curva; grosor; continua, de rayas o
// de puntos; la punta de cada extremo; y dar la vuelta. Sirve para una línea o para varias a la vez.
import { useState } from 'react'
import { ArrowLeftRight, Spline, TrendingUp, CornerDownRight } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { ESTILOS_LINEA, GROSORES, PUNTAS, opcionesLinea, puntaSvg, rayasDe, type EstiloLinea, type Punta, type Trazado } from './pizarraLineas'
import v from './PizarraView.module.css'
import s from './PizarraBarraMiro.module.css'

export const esLineaEditable = (kind: string): boolean => ['line', 'arrow', 'connector'].includes(kind)

const NOMBRE_PUNTA: Record<Punta, string> = { nada: 'Sin punta', flecha: 'Flecha', abierta: 'Flecha abierta', circulo: 'Círculo', rombo: 'Rombo', barra: 'Barra' }
const NOMBRE_ESTILO: Record<EstiloLinea, string> = { continua: 'Continua', rayas: 'De rayas', puntos: 'De puntos' }

function MuestraPunta({ p, invertir }: { p: Punta; invertir?: boolean }) {
  const pt = puntaSvg(p, 2)
  return (
    <svg width="34" height="16" viewBox="-30 -8 34 16" aria-hidden="true" style={invertir ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M-28,0 L0,0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {pt && <path d={pt.d} fill={pt.relleno ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={pt.relleno ? 1 : 2} strokeLinejoin="round" />}
    </svg>
  )
}

interface Props {
  items: PizarraItem[]
  /** Mezcla estos datos en todas las líneas (null en un campo lo quita). */
  alCambiar: (patch: Record<string, unknown>) => void
  /** Da la vuelta a cada línea (cambia el principio por el final). */
  alInvertir: () => void
}

export function PizarraBarraLinea({ items, alCambiar, alInvertir }: Props) {
  const [abierto, setAbierto] = useState<'grosor' | 'estilo' | 'inicio' | 'fin' | null>(null)
  const lineas = items.filter((i) => !i.locked && esLineaEditable(i.kind))
  if (!lineas.length) return null
  const o = opcionesLinea(lineas[0].kind, lineas[0].data)
  const alternar = (q: NonNullable<typeof abierto>): void => setAbierto((a) => (a === q ? null : q))
  const trazado = (tr: Trazado, Icono: typeof Spline, nombre: string) => (
    <button type="button" className={cx(v.btnSel, o.trazado === tr && v.btnSelOn)} onClick={() => alCambiar({ trazado: tr === 'recta' ? null : tr })} title={t(nombre)} aria-label={t(nombre)} aria-pressed={o.trazado === tr}>
      <Icono size={15} aria-hidden="true" />
    </button>
  )
  return (
    <>
      {trazado('recta', TrendingUp, 'Línea recta')}
      {trazado('codo', CornerDownRight, 'Línea en codo')}
      {trazado('curva', Spline, 'Línea curva')}
      <span className={v.sep} aria-hidden="true" />
      <button type="button" className={cx(v.btnSel, abierto === 'grosor' && v.btnSelOn)} onClick={() => alternar('grosor')} title={t('Grosor')} aria-label={t('Grosor')} aria-expanded={abierto === 'grosor'}>
        <span className={s.grosorNum}>{Math.round(o.grosor)}</span>
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'estilo' && v.btnSelOn)} onClick={() => alternar('estilo')} title={t('Tipo de trazo')} aria-label={t('Tipo de trazo')} aria-expanded={abierto === 'estilo'}>
        <svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><path d="M1,5 H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={rayasDe(o.estilo, 2)} /></svg>
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'inicio' && v.btnSelOn)} onClick={() => alternar('inicio')} title={t('Punta del principio')} aria-label={t('Punta del principio')} aria-expanded={abierto === 'inicio'}>
        <MuestraPunta p={o.inicio} invertir />
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'fin' && v.btnSelOn)} onClick={() => alternar('fin')} title={t('Punta del final')} aria-label={t('Punta del final')} aria-expanded={abierto === 'fin'}>
        <MuestraPunta p={o.fin} />
      </button>
      <button type="button" className={v.btnSel} onClick={alInvertir} title={t('Dar la vuelta')} aria-label={t('Dar la vuelta')}>
        <ArrowLeftRight size={15} aria-hidden="true" />
      </button>
      <span className={v.sep} aria-hidden="true" />
      {abierto === 'grosor' && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={t('Grosor')}>
          {GROSORES.map((g) => (
            <button key={g} type="button" role="menuitem" className={cx(s.idioma, s.opcionGrosor, Math.round(o.grosor) === g && s.idiomaOn)} onClick={() => { alCambiar({ grosor: g }); setAbierto(null) }}>
              <svg width="60" height="14" viewBox="0 0 60 14" aria-hidden="true"><path d="M4,7 H56" stroke="currentColor" strokeWidth={g} strokeLinecap="round" /></svg>
              <span>{g}</span>
            </button>
          ))}
        </div>
      )}
      {abierto === 'estilo' && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={t('Tipo de trazo')}>
          {ESTILOS_LINEA.map((e) => (
            <button key={e} type="button" role="menuitem" className={cx(s.idioma, s.opcionGrosor, o.estilo === e && s.idiomaOn)} onClick={() => { alCambiar({ estilo: e === 'continua' ? null : e }); setAbierto(null) }}>
              <svg width="60" height="14" viewBox="0 0 60 14" aria-hidden="true"><path d="M4,7 H56" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={rayasDe(e, 2.5)} /></svg>
              <span>{t(NOMBRE_ESTILO[e])}</span>
            </button>
          ))}
        </div>
      )}
      {(abierto === 'inicio' || abierto === 'fin') && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={abierto === 'inicio' ? t('Punta del principio') : t('Punta del final')}>
          {PUNTAS.map((p) => {
            const actual = abierto === 'inicio' ? o.inicio : o.fin
            return (
              <button key={p} type="button" role="menuitem" className={cx(s.idioma, s.opcionGrosor, actual === p && s.idiomaOn)} onClick={() => { alCambiar({ [abierto]: p }); setAbierto(null) }}>
                <MuestraPunta p={p} invertir={abierto === 'inicio'} />
                <span>{t(NOMBRE_PUNTA[p])}</span>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
