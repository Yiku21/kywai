// Lo que la barra de Miro tiene para las notas y demás objetos con texto: tamaño de la nota (S, M, L), ver el autor,
// etiquetas y un enlace. Sirve para uno o varios objetos a la vez.
import { useState } from 'react'
import { Link2, Tag, UserRound } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { enlaceSeguro } from '@shared/pizarraFicha'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { alternarEtiqueta, colorEtiqueta, etiquetasDe } from './pizarraEtiquetas'
import v from './PizarraView.module.css'
import s from './PizarraBarraMiro.module.css'

export const TAMANOS_NOTA = { S: 160, M: 220, L: 320 } as const

export const conExtras = (kind: string): boolean => ['stickyNote', 'text', 'rectangle', 'ellipse', 'rhombus', 'triangle', 'image', 'file', 'embed', 'table', 'list'].includes(kind)

interface Props {
  items: PizarraItem[]
  /** Mezcla estos datos en cada objeto (null en un campo lo quita). */
  alDatos: (patch: Record<string, unknown>) => void
  /** Cambia el tamaño de las notas (lado en píxeles). */
  alTamanoNota: (lado: number) => void
  /** Los marcos de la pizarra, para enlazar a uno (como «Enlazar a» de Miro). */
  marcos?: Array<{ id: string; nombre: string }>
}

export function PizarraBarraNota({ items, alDatos, alTamanoNota, marcos = [] }: Props) {
  const [abierto, setAbierto] = useState<'tamano' | 'etiquetas' | 'enlace' | null>(null)
  const [nueva, setNueva] = useState('')
  const lista = items.filter((i) => !i.locked && conExtras(i.kind))
  if (!lista.length) return null
  const notas = lista.filter((i) => i.kind === 'stickyNote')
  const d = lista[0].data
  const etiquetas = etiquetasDe(d)
  const verAutor = lista.every((i) => i.data.verAutor === true)
  const enlace = typeof d.enlace === 'string' ? d.enlace : ''
  const enlaceMarco = typeof d.enlaceMarco === 'string' ? d.enlaceMarco : ''
  const alternar = (q: NonNullable<typeof abierto>): void => setAbierto((a) => (a === q ? null : q))
  const tamActual = notas.length ? (Object.entries(TAMANOS_NOTA).find(([, n]) => Math.abs(Math.abs(notas[0].w) - n) < 8)?.[0] ?? '') : ''
  const ponerEtiqueta = (e: string): void => alDatos({ etiquetas: alternarEtiqueta(etiquetas, e) })
  return (
    <>
      {notas.length > 0 && (
        <button type="button" className={cx(v.btnSel, abierto === 'tamano' && v.btnSelOn)} onClick={() => alternar('tamano')} title={t('Tamaño de la nota')} aria-label={t('Tamaño de la nota')} aria-expanded={abierto === 'tamano'}>
          <span className={s.grosorNum}>{tamActual || '·'}</span>
        </button>
      )}
      <button type="button" className={cx(v.btnSel, verAutor && v.btnSelOn)} onClick={() => alDatos({ verAutor: verAutor ? null : true })} title={verAutor ? t('Ocultar el autor') : t('Ver el autor')} aria-label={verAutor ? t('Ocultar el autor') : t('Ver el autor')} aria-pressed={verAutor}>
        <UserRound size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, (abierto === 'etiquetas' || etiquetas.length > 0) && v.btnSelOn)} onClick={() => alternar('etiquetas')} title={t('Etiquetas')} aria-label={t('Etiquetas')} aria-expanded={abierto === 'etiquetas'}>
        <Tag size={15} aria-hidden="true" />
      </button>
      <button type="button" className={cx(v.btnSel, (abierto === 'enlace' || !!enlace || !!enlaceMarco) && v.btnSelOn)} onClick={() => alternar('enlace')} title={t('Enlace')} aria-label={t('Enlace')} aria-expanded={abierto === 'enlace'}>
        <Link2 size={15} aria-hidden="true" />
      </button>
      <span className={v.sep} aria-hidden="true" />
      {abierto === 'tamano' && (
        <div className={cx(s.panel, s.panelIdiomas)} role="menu" aria-label={t('Tamaño de la nota')}>
          {(Object.keys(TAMANOS_NOTA) as Array<keyof typeof TAMANOS_NOTA>).map((k) => (
            <button key={k} type="button" role="menuitem" className={cx(s.idioma, tamActual === k && s.idiomaOn)} onClick={() => { alTamanoNota(TAMANOS_NOTA[k]); setAbierto(null) }}>
              {k === 'S' ? t('Pequeña') : k === 'M' ? t('Mediana') : t('Grande')}
            </button>
          ))}
        </div>
      )}
      {abierto === 'etiquetas' && (
        <div className={s.panel} role="dialog" aria-label={t('Etiquetas')}>
          <form
            className={s.filaEntrada}
            onSubmit={(e) => {
              e.preventDefault()
              if (nueva.trim()) ponerEtiqueta(nueva)
              setNueva('')
            }}
          >
            <input className={s.entrada} value={nueva} onChange={(e) => setNueva(e.currentTarget.value)} placeholder={t('Nueva etiqueta')} aria-label={t('Nueva etiqueta')} maxLength={40} autoFocus onKeyDown={(e) => e.stopPropagation()} />
            <button type="submit" className={s.botonEntrada} disabled={!nueva.trim()}>{t('Añadir')}</button>
          </form>
          {etiquetas.length > 0 && (
            <div className={s.listaEtiquetas}>
              {etiquetas.map((e) => (
                <button key={e} type="button" className={s.etiquetaBoton} style={{ background: colorEtiqueta(e) }} onClick={() => ponerEtiqueta(e)} title={t('Quitar')} aria-label={`${t('Quitar')}: ${e}`}>
                  {e} ×
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {abierto === 'enlace' && (
        <div className={s.panel} role="dialog" aria-label={t('Enlace')}>
          <form
            className={s.filaEntrada}
            onSubmit={(e) => {
              e.preventDefault()
              const url = new FormData(e.currentTarget).get('url')
              const u = typeof url === 'string' ? url.trim() : ''
              if (!u) alDatos({ enlace: null })
              else if (enlaceSeguro(u)) alDatos({ enlace: u })
              else if (enlaceSeguro(`https://${u}`)) alDatos({ enlace: `https://${u}` })
              setAbierto(null)
            }}
          >
            <input name="url" className={s.entrada} defaultValue={enlace} placeholder="https://…" aria-label={t('Enlace')} autoFocus onKeyDown={(e) => e.stopPropagation()} />
            <button type="submit" className={s.botonEntrada}>{t('Guardar')}</button>
          </form>
          {enlace && (
            <button type="button" className={s.idioma} onClick={() => { alDatos({ enlace: null }); setAbierto(null) }}>
              {t('Quitar el enlace')}
            </button>
          )}
          {marcos.length > 0 && (
            <>
              <span className={s.subtitulo}>{t('O enlaza a un marco de esta pizarra')}</span>
              {marcos.map((m) => (
                <button key={m.id} type="button" className={cx(s.idioma, enlaceMarco === m.id && s.idiomaOn)} onClick={() => { alDatos({ enlaceMarco: enlaceMarco === m.id ? null : m.id }); setAbierto(null) }}>
                  {m.nombre || t('Marco')}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </>
  )
}
