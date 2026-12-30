// Los botones «Estilos», «Traducir» y «Ocultar» de la barra de selección de kywai Colab (como en Miro), con sus ventanitas.
// Las cuentas están en pizarraEstilos.ts; aquí solo se pinta y se avisa a PizarraView de lo elegido.
import { useState } from 'react'
import { ChevronDown, Eye, EyeOff, Languages, Palette } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { IDIOMAS_TRADUCIR, PALETAS, coloresAplicados, tiposEnSeleccion, todosOcultos } from './pizarraEstilos'
import v from './PizarraView.module.css'
import s from './PizarraBarraMiro.module.css'

interface Props {
  items: PizarraItem[]
  alEstilo: (paleta: string[]) => void
  alQuitarEstilo: () => void
  alTraducir: (idioma: string) => void
  alOcultar: (ocultar: boolean) => void
}

export function PizarraBarraMiro({ items, alEstilo, alQuitarEstilo, alTraducir, alOcultar }: Props) {
  const [abierto, setAbierto] = useState<'estilos' | 'traducir' | null>(null)
  const ocultos = todosOcultos(items)
  const aplicados = coloresAplicados(items)
  const alternar = (q: 'estilos' | 'traducir'): void => setAbierto((a) => (a === q ? null : q))
  return (
    <>
      <button type="button" className={cx(v.btnSel, abierto === 'estilos' && v.btnSelOn)} onClick={() => alternar('estilos')} title={t('Estilos')} aria-label={t('Estilos')} aria-expanded={abierto === 'estilos'}>
        <Palette size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'traducir' && v.btnSelOn)} onClick={() => alternar('traducir')} title={t('Traducir')} aria-label={t('Traducir')} aria-expanded={abierto === 'traducir'}>
        <Languages size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={cx(v.btnSel, ocultos && v.btnSelOn)}
        onClick={() => alOcultar(!ocultos)}
        title={ocultos ? t('Mostrar a todos') : t('Ocultar a quien solo mira')}
        aria-label={ocultos ? t('Mostrar a todos') : t('Ocultar a quien solo mira')}
        aria-pressed={ocultos}
      >
        {ocultos ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
      </button>
      {abierto === 'estilos' && (
        <div className={s.panel} role="dialog" aria-label={t('Estilos')}>
          <div className={s.cabecera}>
            <strong>{t('Estilo aplicado')}</strong>
            <button type="button" className={s.quitar} onClick={() => { alQuitarEstilo(); setAbierto(null) }}>{t('Quitar estilos')}</button>
          </div>
          {aplicados.length ? (
            <span className={s.paleta} aria-hidden="true">{aplicados.map((c) => <span key={c} style={{ background: c }} />)}</span>
          ) : (
            <span className={s.nada}>{t('Ninguno')}</span>
          )}
          <strong className={s.titulo}>{t('Todos los estilos')}</strong>
          <div className={s.rejilla}>
            {PALETAS.map((p, i) => (
              <button key={i} type="button" className={cx(s.paleta, s.paletaBoton)} onClick={() => alEstilo(p)} title={t('Aplicar este estilo')} aria-label={t('Aplicar este estilo')}>
                {p.map((c) => <span key={c} style={{ background: c }} />)}
              </button>
            ))}
          </div>
        </div>
      )}
      {abierto === 'traducir' && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={t('Traducir')}>
          {IDIOMAS_TRADUCIR.map((i) => (
            <button key={i.id} type="button" role="menuitem" className={s.idioma} onClick={() => { alTraducir(i.id); setAbierto(null) }}>{i.nombre}</button>
          ))}
        </div>
      )}
    </>
  )
}

const nombreDelTipo = (k: string): string =>
  ({
    stickyNote: t('Notas'), text: t('Textos'), documento: t('Fichas'), rectangle: t('Rectángulos'), ellipse: t('Elipses'), rhombus: t('Rombos'),
    triangle: t('Triángulos'), line: t('Líneas'), arrow: t('Flechas'), connector: t('Flechas'), freehand: t('Dibujos'), image: t('Imágenes'), gif: t('Imágenes'),
    file: t('Archivos'), list: t('Listas'), table: t('Tablas'), embed: t('Enlaces'), video: t('Vídeos')
  })[k] ?? k

/** El «Filtro» de Miro: cuántos hay seleccionados y, al abrirlo, quedarse solo con un tipo (las notas, las fichas…). */
export function PizarraFiltro({ items, alFiltrar }: { items: PizarraItem[]; alFiltrar: (kind: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const tipos = tiposEnSeleccion(items)
  return (
    <span className={s.filtro}>
      <button type="button" className={cx(s.filtroBoton, abierto && v.btnSelOn)} onClick={() => setAbierto((a) => !a)} disabled={tipos.length < 2} aria-expanded={abierto} title={t('Filtrar la selección')}>
        <small>{t('Filtro')}</small>
        <strong>{t('{n} seleccionados', { n: items.length })}</strong>
        {tipos.length > 1 && <ChevronDown size={13} aria-hidden="true" />}
      </button>
      {abierto && (
        <div className={cx(s.panel, s.panelIdiomas, s.panelIzq)} role="menu" aria-label={t('Filtrar la selección')}>
          {tipos.map((x) => (
            <button key={x.kind} type="button" role="menuitem" className={s.idioma} onClick={() => { alFiltrar(x.kind); setAbierto(false) }}>
              {nombreDelTipo(x.kind)} <span className={s.cuenta}>{x.n}</span>
            </button>
          ))}
        </div>
      )}
    </span>
  )
}
