// El formato del texto en la barra de selección de kywai Colab, como en Miro: convertir en otra forma, fuente, tamaño con
// − y +, negrita, cursiva, subrayado, tachado, alineación, interlineado, color del texto y relleno de las formas. Sirve
// para un objeto o para varios a la vez (se aplica a todos los que tienen texto).
import { useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Minus, PanelTop, Plus, Shapes, StickyNote, Strikethrough, Type, Underline, UnfoldVertical } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { tamanoPorDefecto, tamanoVecino, tieneFormato } from './pizarraAcciones'
import { FUENTES, NOMBRE_FUENTE, tipoConvertible, type Convertible } from './pizarraEstilos'
import './pizarraFuentes'
import { PizarraFormasPanel } from './PizarraFormasPanel'
import v from './PizarraView.module.css'
import s from './PizarraBarraMiro.module.css'

const COLORES_TEXTO = ['#0f172a', '#475569', '#ffffff', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#2563eb', '#7c3aed', '#db2777']
const RELLENOS = ['', '#fff3bf', '#dcfce7', '#dbeafe', '#fce7f3', '#ede9fe', '#ffedd5', '#f1f5f9', '#94a3b8', '#1e293b']
const INTERLINEADOS = [1, 1.25, 1.5, 2]
const FORMAS = ['rectangle', 'ellipse', 'rhombus', 'triangle']

const ICONO_TIPO: Record<'documento' | 'text' | 'stickyNote', React.ComponentType<{ size?: number }>> = { documento: PanelTop, text: Type, stickyNote: StickyNote }
const nombreTipo = (k: 'documento' | 'text' | 'stickyNote'): string => ({ documento: t('Ficha'), stickyNote: t('Nota'), text: t('Texto') })[k]

interface Props {
  items: PizarraItem[]
  /** Mezcla estos datos en todos los objetos con texto (null en un campo lo quita). */
  alFormato: (patch: Record<string, unknown>) => void
  /** Convierte lo seleccionado en otro tipo (solo con un objeto). */
  alConvertir?: (a: Convertible) => void
}

export function PizarraBarraTexto({ items, alFormato, alConvertir }: Props) {
  const [abierto, setAbierto] = useState<'convertir' | 'fuente' | 'interlineado' | 'color' | 'relleno' | null>(null)
  const conTexto = items.filter((i) => !i.locked && tieneFormato(i.kind))
  if (!conTexto.length) return null
  const d = conTexto[0].data
  const todos = (k: string): boolean => conTexto.every((i) => i.data[k] === true)
  const tam = typeof d.tamano === 'number' ? d.tamano : tamanoPorDefecto(conTexto[0].kind)
  const fuente = typeof d.fuente === 'string' && FUENTES[d.fuente] ? d.fuente : 'sans'
  const colorTexto = typeof d.colorTexto === 'string' ? d.colorTexto : '#0f172a'
  const hayFormas = conTexto.some((i) => FORMAS.includes(i.kind))
  const relleno = typeof d.relleno === 'string' ? d.relleno : ''
  const alternar = (q: NonNullable<typeof abierto>): void => setAbierto((a) => (a === q ? null : q))
  const toggle = (k: 'negrita' | 'cursiva' | 'subrayado' | 'tachado', Icono: typeof Bold, nombre: string) => (
    <button type="button" className={cx(v.btnSel, todos(k) && v.btnSelOn)} onClick={() => alFormato({ [k]: !todos(k) })} title={nombre} aria-label={nombre} aria-pressed={todos(k)}>
      <Icono size={15} aria-hidden="true" />
    </button>
  )
  return (
    <>
      {alConvertir && conTexto.length === 1 && !(conTexto[0].kind === 'text' && d.documento === true) && (
        <button type="button" className={cx(v.btnSel, abierto === 'convertir' && v.btnSelOn)} onClick={() => alternar('convertir')} title={t('Convertir en')} aria-label={t('Convertir en')} aria-expanded={abierto === 'convertir'}>
          <Shapes size={15} aria-hidden="true" />
        </button>
      )}
      <button type="button" className={cx(s.fuente, abierto === 'fuente' && v.btnSelOn)} style={{ fontFamily: FUENTES[fuente] }} onClick={() => alternar('fuente')} title={t('Fuente')} aria-label={t('Fuente')} aria-expanded={abierto === 'fuente'}>
        {fuente === 'mano' ? t('A mano') : NOMBRE_FUENTE[fuente]}
      </button>
      <span className={s.tamano}>
        <button type="button" className={v.btnSel} onClick={() => alFormato({ tamano: tamanoVecino(tam, -1) })} title={t('Letra más pequeña')} aria-label={t('Letra más pequeña')}>
          <Minus size={13} aria-hidden="true" />
        </button>
        <span className={s.tamanoNum} aria-label={t('Tamaño de letra')}>{tam}</span>
        <button type="button" className={v.btnSel} onClick={() => alFormato({ tamano: tamanoVecino(tam, 1) })} title={t('Letra más grande')} aria-label={t('Letra más grande')}>
          <Plus size={13} aria-hidden="true" />
        </button>
      </span>
      <span className={v.sep} aria-hidden="true" />
      {toggle('negrita', Bold, t('Negrita'))}
      {toggle('cursiva', Italic, t('Cursiva'))}
      {toggle('subrayado', Underline, t('Subrayado'))}
      {toggle('tachado', Strikethrough, t('Tachado'))}
      <button type="button" className={v.btnSel} onClick={() => alFormato({ alinear: d.alinear === 'center' ? 'right' : d.alinear === 'right' ? 'left' : 'center' })} title={t('Alineación del texto')} aria-label={t('Alineación del texto')}>
        {d.alinear === 'center' ? <AlignCenter size={15} aria-hidden="true" /> : d.alinear === 'right' ? <AlignRight size={15} aria-hidden="true" /> : <AlignLeft size={15} aria-hidden="true" />}
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'interlineado' && v.btnSelOn)} onClick={() => alternar('interlineado')} title={t('Interlineado')} aria-label={t('Interlineado')} aria-expanded={abierto === 'interlineado'}>
        <UnfoldVertical size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'color' && v.btnSelOn)} onClick={() => alternar('color')} title={t('Color del texto')} aria-label={t('Color del texto')} aria-expanded={abierto === 'color'}>
        <span className={s.letraColor} style={{ borderBottomColor: colorTexto }} aria-hidden="true">A</span>
      </button>
      {hayFormas && (
        <button type="button" className={cx(v.btnSel, abierto === 'relleno' && v.btnSelOn)} onClick={() => alternar('relleno')} title={t('Relleno')} aria-label={t('Relleno')} aria-expanded={abierto === 'relleno'}>
          <span className={cx(s.muestra, !relleno && s.muestraVacia)} style={relleno ? { background: relleno } : undefined} aria-hidden="true" />
        </button>
      )}
      <span className={v.sep} aria-hidden="true" />
      {abierto === 'convertir' && alConvertir && (
        <div className={s.panelConvertir} role="menu" aria-label={t('Convertir en')}>
          <div className={s.convertirTipos}>
            {(['documento', 'text', 'stickyNote'] as const).filter((k) => k !== tipoConvertible(conTexto[0])).map((k) => {
              const Icono = ICONO_TIPO[k]
              return (
                <button key={k} type="button" role="menuitem" className={s.forma} onClick={() => { alConvertir(k); setAbierto(null) }} title={nombreTipo(k)} aria-label={nombreTipo(k)}>
                  <Icono size={22} />
                  <small>{nombreTipo(k)}</small>
                </button>
              )
            })}
          </div>
          <PizarraFormasPanel titulo={t('Convertir en')} sinIconos alElegir={(f) => { alConvertir('icono' in f ? 'rectangle' : 'silueta' in f ? f.silueta : f.kind); setAbierto(null) }} />
        </div>
      )}
      {abierto === 'fuente' && (
        <div className={cx(s.panel, s.panelFuentes)} role="listbox" aria-label={t('Fuente')}>
          {Object.keys(FUENTES).map((f) => (
            <button key={f} type="button" role="option" aria-selected={f === fuente} className={cx(s.opcionFuente, f === fuente && s.idiomaOn)} style={{ fontFamily: FUENTES[f] }} onClick={() => { alFormato({ fuente: f === 'sans' ? null : f }); setAbierto(null) }}>
              {f === 'mano' ? t('A mano') : NOMBRE_FUENTE[f]}
            </button>
          ))}
        </div>
      )}
      {abierto === 'interlineado' && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={t('Interlineado')}>
          {INTERLINEADOS.map((n) => (
            <button key={n} type="button" role="menuitem" className={cx(s.idioma, d.interlineado === n && s.idiomaOn)} onClick={() => { alFormato({ interlineado: n }); setAbierto(null) }}>{n.toLocaleString()}</button>
          ))}
        </div>
      )}
      {(abierto === 'color' || abierto === 'relleno') && (
        <div className={cx(s.panel, s.panelColores)} role="dialog" aria-label={abierto === 'color' ? t('Color del texto') : t('Relleno')}>
          {(abierto === 'color' ? COLORES_TEXTO : RELLENOS).map((c) => {
            const elegido = abierto === 'color' ? c === colorTexto : c === relleno
            const nombre = c ? t('Cambiar el color') : t('Sin relleno')
            return (
              <button
                key={c || 'nada'}
                type="button"
                className={cx(s.color, !c && s.muestraVacia, elegido && s.colorOn)}
                style={c ? { background: c } : undefined}
                title={nombre}
                aria-label={nombre}
                onClick={() => { alFormato(abierto === 'color' ? { colorTexto: c } : { relleno: c || null }); setAbierto(null) }}
              />
            )
          })}
        </div>
      )}
    </>
  )
}
