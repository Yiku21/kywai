import { useEffect, useId, useRef, useState } from 'react'
import { Check, Code2, Copy, Download, Maximize2, Workflow, X } from 'lucide-react'
import mermaid from 'mermaid'
import { t } from '@/lib/i18n'
import { esOscuro, useApariencia } from '@/lib/theme'
import { copyText } from '@/lib/clipboard'
import { useEscapeClose } from '../common/hooks'
import { toBody } from '../common/toBody'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import s from './AFondo.module.css'

/** Los colores de la app, ya resueltos: Mermaid calcula con ellos y no entiende las variables de CSS. */
function tema(): Record<string, string> {
  const sonda = document.body.appendChild(document.createElement('span'))
  const color = (v: string, reserva: string): string => {
    sonda.style.color = ''
    sonda.style.color = `var(${v})`
    const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(getComputedStyle(sonda).color)
    return m ? `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')}` : reserva
  }
  const [fondo, caja, texto, suave] = [color('--bg-surface', '#202226'), color('--bg-elevated', '#272a2e'), color('--text-1', '#ededee'), color('--text-3', '#90949b')]
  sonda.remove()
  return {
    background: fondo, primaryColor: caja, primaryTextColor: texto, primaryBorderColor: suave, secondaryColor: fondo, tertiaryColor: fondo, lineColor: suave, textColor: texto, mainBkg: caja, nodeBorder: suave,
    clusterBkg: fondo, clusterBorder: suave, edgeLabelBackground: fondo, actorBkg: caja, actorBorder: suave, actorTextColor: texto, actorLineColor: suave, signalColor: suave, signalTextColor: texto,
    labelBoxBkgColor: caja, labelBoxBorderColor: suave, labelTextColor: texto, loopTextColor: texto, noteBkgColor: caja, noteTextColor: texto, noteBorderColor: suave,
    fontFamily: 'system-ui, sans-serif', fontSize: '14px'
  }
}

/** En los de secuencia, Mermaid dibuja las comillas que en los demás solo delimitan el texto. */
export const sinComillas = (x: string): string => (/^\s*sequenceDiagram/.test(x) ? x.replace(/(\bas[ \t]+|:[ \t]*)"([^"\n]*)"[ \t]*$/gm, '$1$2') : x)

/** Como imagen y no como HTML: sale de código que puede ser ajeno, y dentro de una imagen no se ejecuta ni se carga nada. */
export const comoImagen = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
export const ancho = (svg: string): number | undefined => Number(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(svg)?.[1]) || undefined

let sueltos = 0
/** El mismo dibujo en claro, para la guía descargada (se imprime y se ve sobre blanco). */
export async function dibujarSuelto(codigo: string): Promise<string> {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: 'neutral', themeVariables: { fontFamily: 'system-ui, sans-serif', fontSize: '14px' } })
  return (await mermaid.render(`suelto-${sueltos++}`, sinComillas(codigo))).svg
}

/** Un diagrama de Mermaid con su código, copiar, descargar y ampliar. Si no se puede dibujar, se enseña el código. */
export function Diagrama({ codigo }: { codigo: string }) {
  const id = `d${useId().replace(/[^a-z0-9]/gi, '')}`
  const oscuro = esOscuro(useApariencia())
  const [svg, setSvg] = useState('')
  const [malo, setMalo] = useState(false)
  const [verCodigo, setVerCodigo] = useState(false)
  const [grande, setGrande] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const vuelta = useRef(0)

  useEffect(() => {
    let vivo = true
    // strict: ni HTML ni clics dentro del diagrama (el texto sale de código que puede ser ajeno).
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: 'base', themeVariables: tema() })
    mermaid.render(`${id}-${vuelta.current++}`, sinComillas(codigo)).then(
      (r) => vivo && (setSvg(r.svg), setMalo(false)),
      () => vivo && setMalo(true)
    )
    return () => {
      vivo = false
    }
  }, [codigo, id, oscuro])

  useEffect(() => {
    if (!copiado) return
    const x = window.setTimeout(() => setCopiado(false), 1600)
    return () => window.clearTimeout(x)
  }, [copiado])

  const bajar = (): void => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'diagrama.svg' })
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const enCodigo = verCodigo || malo
  return (
    <figure className={s.diagrama}>
      <figcaption>
        <Workflow size={14} aria-hidden="true" />
        <span>{malo ? t('Diagrama (no se pudo dibujar: este es su código)') : t('Diagrama')}</span>
        {!malo && (
          <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} aria-pressed={verCodigo} onClick={() => setVerCodigo(!verCodigo)}>
            <Code2 size={13} aria-hidden="true" />
            {t('Código')}
          </button>
        )}
        <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={copiado ? t('Copiado') : t('Copiar el código')} title={t('Copiar el código')} onClick={() => void copyText(codigo).then(() => setCopiado(true), () => undefined)}>
          {copiado ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
        {svg && !malo && (
          <>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Descargar')} title={t('Descargar')} onClick={bajar}>
              <Download size={14} aria-hidden="true" />
            </button>
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} aria-label={t('Ampliar')} title={t('Ampliar')} onClick={() => setGrande(true)}>
              <Maximize2 size={14} aria-hidden="true" />
            </button>
          </>
        )}
      </figcaption>
      {enCodigo ? (
        <pre>{codigo}</pre>
      ) : (
        <div className={s.dibujo}>{svg && <img alt={t('Diagrama')} src={comoImagen(svg)} width={ancho(svg)} />}</div>
      )}
      {grande && <Grande svg={svg} cerrar={() => setGrande(false)} />}
    </figure>
  )
}

function Grande({ svg, cerrar }: { svg: string; cerrar: () => void }) {
  useEscapeClose(cerrar)
  return toBody(
    <div className={s.grande} role="dialog" aria-modal="true" aria-label={t('Diagrama')} onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <button type="button" autoFocus className={u.iconBtn} aria-label={t('Cerrar')} title={t('Cerrar')} onClick={cerrar}>
        <X size={18} aria-hidden="true" />
      </button>
      <img alt={t('Diagrama')} src={comoImagen(svg)} />
    </div>
  )
}
