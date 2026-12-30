// La barra de las imágenes de kywai Colab, como la de Miro: recortar (cuánto quitar de cada lado), voltear, esquinas
// redondeadas y borde de color. Todo va en `data`: recorte [arriba, derecha, abajo, izquierda] en %, voltearH, voltearV,
// esquinas (px) y borde (#color).
import { useState } from 'react'
import { Crop, FlipHorizontal2, FlipVertical2, SquareRoundCorner } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import v from './PizarraView.module.css'
import s from './PizarraBarraMiro.module.css'

export const esImagen = (kind: string): boolean => kind === 'image' || kind === 'gif'

const BORDES = ['', '#ffffff', '#0f172a', '#2563eb', '#16a34a', '#dc2626', '#f59e0b', '#9333ea']

/** El recorte guardado, o [0, 0, 0, 0]. Cada lado entre 0 y 45 %. */
export function recorteDe(d: Record<string, unknown>): [number, number, number, number] {
  const r = Array.isArray(d.recorte) ? d.recorte : []
  const lado = (i: number): number => (typeof r[i] === 'number' && Number.isFinite(r[i]) ? Math.max(0, Math.min(45, r[i] as number)) : 0)
  return [lado(0), lado(1), lado(2), lado(3)]
}

interface Props {
  items: PizarraItem[]
  alDatos: (patch: Record<string, unknown>) => void
}

export function PizarraBarraImagen({ items, alDatos }: Props) {
  const [abierto, setAbierto] = useState<'recortar' | 'borde' | null>(null)
  const imgs = items.filter((i) => !i.locked && esImagen(i.kind))
  if (!imgs.length) return null
  const d = imgs[0].data
  const rec = recorteDe(d)
  const esquinas = typeof d.esquinas === 'number' ? d.esquinas : 0
  const borde = typeof d.borde === 'string' ? d.borde : ''
  const alternar = (q: NonNullable<typeof abierto>): void => setAbierto((a) => (a === q ? null : q))
  const lados = [t('Arriba'), t('Derecha'), t('Abajo'), t('Izquierda')]
  return (
    <>
      <button type="button" className={cx(v.btnSel, (abierto === 'recortar' || rec.some((x) => x > 0)) && v.btnSelOn)} onClick={() => alternar('recortar')} title={t('Recortar')} aria-label={t('Recortar')} aria-expanded={abierto === 'recortar'}>
        <Crop size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, d.voltearH === true && v.btnSelOn)} onClick={() => alDatos({ voltearH: d.voltearH === true ? null : true })} title={t('Voltear en horizontal')} aria-label={t('Voltear en horizontal')}>
        <FlipHorizontal2 size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, d.voltearV === true && v.btnSelOn)} onClick={() => alDatos({ voltearV: d.voltearV === true ? null : true })} title={t('Voltear en vertical')} aria-label={t('Voltear en vertical')}>
        <FlipVertical2 size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, esquinas > 0 && v.btnSelOn)} onClick={() => alDatos({ esquinas: esquinas >= 24 ? null : esquinas >= 12 ? 24 : 12 })} title={t('Esquinas redondeadas')} aria-label={t('Esquinas redondeadas')}>
        <SquareRoundCorner size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, abierto === 'borde' && v.btnSelOn)} onClick={() => alternar('borde')} title={t('Borde')} aria-label={t('Borde')} aria-expanded={abierto === 'borde'}>
        <span className={cx(s.muestra, !borde && s.muestraVacia)} style={borde ? { background: 'transparent', boxShadow: `inset 0 0 0 3px ${borde}` } : undefined} aria-hidden="true" />
      </button>
      <span className={v.sep} aria-hidden="true" />
      {abierto === 'recortar' && (
        <div className={s.panel} role="dialog" aria-label={t('Recortar')}>
          {lados.map((nombre, i) => (
            <label key={nombre} className={s.filaRango}>
              <span>{nombre}</span>
              <input type="range" min={0} max={45} step={1} value={rec[i]} onChange={(e) => { const n = [...rec]; n[i] = Number(e.currentTarget.value); alDatos({ recorte: n.some((x) => x > 0) ? n : null }) }} />
              <span className={s.grosorNum}>{rec[i]}%</span>
            </label>
          ))}
          <button type="button" className={s.idioma} onClick={() => { alDatos({ recorte: null }); setAbierto(null) }}>{t('Volver a la imagen entera')}</button>
        </div>
      )}
      {abierto === 'borde' && (
        <div className={cx(s.panel, s.panelColores)} role="dialog" aria-label={t('Borde')}>
          {BORDES.map((c) => (
            <button key={c || 'nada'} type="button" className={cx(s.color, !c && s.muestraVacia, c === borde && s.colorOn)} style={c ? { background: c } : undefined} onClick={() => { alDatos({ borde: c || null }); setAbierto(null) }} title={c ? t('Cambiar el color') : t('Sin borde')} aria-label={c ? t('Cambiar el color') : t('Sin borde')} />
          ))}
        </div>
      )}
    </>
  )
}
