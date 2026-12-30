// Un objeto del lienzo (PizarraItem) dibujado en el mundo. Cada tipo se dibuja a su manera (notas, formas,
// líneas, garabatos, imágenes, tablas…); la selección, el movimiento y el redimensionar los gestiona
// PizarraView (aquí solo se pinta y se recibe el doble clic para editar el texto).
import { useEffect, useRef } from 'react'
import { Clapperboard, FileText, Frame, PlayCircle, Link2, List } from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { parseDocumento } from '@shared/pizarraDocumento'
import { COLORES_TONO, campoDeLinea, enlaceSeguro, esCampoEstado, esCampoPosit, positVacio, segmentosRicos, tonoDe, tonoDeFicha } from '@shared/pizarraFicha'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { fondoClaro, formatoTam, mimeDeNombre } from './pizarraUtil'
import { FUENTES, siluetaDe } from './pizarraEstilos'
import { IconoLucide } from './PizarraIconos'
import './pizarraFuentes'
import { caminoLinea, opcionesLinea, puntaSvg, rayasDe } from './pizarraLineas'
import { colorEtiqueta, etiquetasDe } from './pizarraEtiquetas'
import { recorteDe } from './PizarraBarraImagen'
import s from './PizarraItemView.module.css'

interface Props {
  item: PizarraItem
  seleccionado: boolean
  editando: boolean
  soloLectura: boolean
  /** La url de una imagen por su huella y su tipo (o '' si aún no ha llegado). */
  urlImagen: (sha: string, tipo: string) => string
  /** El objeto quiere arrastrarse (seleccionar y mover). */
  alArrastrar: (e: React.PointerEvent) => void
  /** El doble clic: editar el texto (o el contenido). */
  alEditar: (e: React.MouseEvent) => void
  /** Guarda el texto editado (se llama al salir del editor). */
  alGuardarTexto: (t: string) => void
  /** Guarda el contenido (data) entero: lo usan las tablas y las listas al editarse. */
  alCambiarData?: (data: Record<string, unknown>) => void
  /** El nombre de quien lo creó (se ve si el objeto tiene «Ver autor» puesto, como en Miro). */
  autor?: string
  /** Para el enlace a un marco (como «Enlazar a» de Miro): el nombre del marco y cómo ir. */
  marcoEnlazado?: string
  alIrAlEnlace?: () => void
}

const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const texto = (v: unknown): string => (typeof v === 'string' ? v : '')

/** El texto editable (notas y texto libre): al salir o con Enter se guarda. */
function TextoEditable({ item, editando, alGuardar }: { item: PizarraItem; editando: boolean; alGuardar: (texto: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!editando || !ref.current) return
    const el = ref.current
    el.textContent = texto(item.data.texto)
    el.focus()
    const r = document.createRange()
    r.selectNodeContents(el)
    r.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando])
  if (!editando) {
    const t = texto(item.data.texto)
    if (!t) return <div className={s.textoVacio} aria-hidden="true" />
    return <div className={s.texto}>{t}</div>
  }
  return (
    <div
      ref={ref}
      className={s.textoEditar}
      contentEditable
      suppressContentEditableWarning
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={(e) => alGuardar((e.currentTarget.textContent ?? '').trim())}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** El formato del texto (fuente, tamaño, negrita, cursiva, subrayado, tachado, alineación, interlineado y color) como variables CSS: lo que no se eligió usa lo de siempre. */
function formatoTexto(d: Record<string, unknown>): React.CSSProperties {
  const estilo: Record<string, string> = {}
  const tam = typeof d.tamano === 'number' && d.tamano > 0 ? d.tamano : 0
  if (tam) estilo['--fs'] = `${tam}px`
  if (d.negrita === true) estilo['--fw'] = '700'
  if (d.alinear === 'center' || d.alinear === 'right') estilo['--ta'] = d.alinear
  if (typeof d.fuente === 'string' && FUENTES[d.fuente]) estilo['--ff'] = FUENTES[d.fuente]
  if (d.cursiva === true) estilo['--fst'] = 'italic'
  const decor = [d.subrayado === true && 'underline', d.tachado === true && 'line-through'].filter(Boolean).join(' ')
  if (decor) estilo['--td'] = decor
  if (typeof d.interlineado === 'number' && d.interlineado >= 1 && d.interlineado <= 3) estilo['--lh'] = String(d.interlineado)
  if (typeof d.colorTexto === 'string' && /^#[0-9a-f]{6}$/i.test(d.colorTexto)) estilo['--tc'] = d.colorTexto
  return estilo as React.CSSProperties
}

/** Un «documento»: todo el texto junto en una página (títulos, listas y negritas), editable como un solo texto Markdown. */
function DocumentoVista({ item, editando, alGuardar }: { item: PizarraItem; editando: boolean; alGuardar: (texto: string) => void }) {
  const d = item.data
  const md = texto(d.texto)
  const estilo = formatoTexto(d)
  if (editando) {
    return (
      <div className={s.documento} style={estilo}>
        <textarea
          className={s.documentoEditar}
          defaultValue={md}
          autoFocus
          aria-label={t('Texto del documento (títulos con #, listas con -)')}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') e.currentTarget.blur()
          }}
          onBlur={(e) => alGuardar(e.currentTarget.value.trim())}
        />
      </div>
    )
  }
  const tono = tonoDeFicha(md)
  const colorFranja = tono ? COLORES_TONO[tono].fuerte : undefined
  // Con un «Estilo» de la barra la ficha toma un tinte suave de ese color y una franja a la izquierda (el texto sigue oscuro y legible).
  const fondo = /^#[0-9a-f]{6}$/i.test(texto(d.fondo)) ? texto(d.fondo) : ''
  const estiloFondo = (fondo ? { '--estilo': fondo } : {}) as React.CSSProperties
  return (
    <div className={cx(s.documento, tono && s.documentoTono, fondo && s.documentoEstilo)} style={{ ...estilo, ...estiloFondo, ...(colorFranja ? { borderTopColor: colorFranja } : {}) }}>
      {parseDocumento(md).map((b, i) => {
        switch (b.t) {
          case 'h1':
            return <h1 key={i} className={s.docH1}>{enLinea(b.texto)}</h1>
          case 'h2':
            return <h2 key={i} className={s.docH2}>{enLinea(b.texto)}</h2>
          case 'h3':
            return <h3 key={i} className={s.docH3}>{enLinea(b.texto)}</h3>
          case 'li':
            return <div key={i} className={s.docLi}><span className={s.docPunto} aria-hidden="true">•</span><span>{enLinea(b.texto)}</span></div>
          case 'oli':
            return <div key={i} className={s.docLi}><span className={s.docPunto} aria-hidden="true">{b.n}.</span><span>{enLinea(b.texto)}</span></div>
          case 'cita':
            return <div key={i} className={s.docCita}>{enLinea(b.texto)}</div>
          case 'meta':
            return <p key={i} className={s.docMeta}>{metaConTipo(b.texto)}</p>
          case 'hr':
            return <hr key={i} className={s.docHr} />
          default:
            return <CampoOParrafo key={i} texto={b.texto} />
        }
      })}
    </div>
  )
}

/** Abre un enlace de una ficha en el navegador (solo http/https), sin arrastrar ni editar la ficha. */
function Enlace({ url, children }: { url: string; children: React.ReactNode }) {
  if (!enlaceSeguro(url)) return <span>{children}</span>
  return (
    <a
      className={s.docEnlace}
      href={url}
      title={url}
      target="_blank"
      rel="noreferrer noopener"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (api?.openExternal) void api.openExternal(url)
        else window.open(url, '_blank', 'noopener,noreferrer')
      }}
    >
      {children}
    </a>
  )
}

/** Una línea con negritas y enlaces que se pueden pulsar. */
function enLinea(txt: string): React.ReactNode {
  return segmentosRicos(txt).map((p, i) => {
    const contenido = p.negrita ? <strong>{p.t}</strong> : p.t
    return p.url ? <Enlace key={i} url={p.url}>{contenido}</Enlace> : <span key={i}>{contenido}</span>
  })
}

/** La línea gris «fecha · quién · tipo»: el tipo (arreglo, fallo, idea…) sale como etiqueta de su color. */
function metaConTipo(txt: string): React.ReactNode {
  const partes = txt.split(/\s+·\s+/)
  const ultimo = partes.length > 1 ? partes[partes.length - 1] : ''
  const tono = ultimo ? tonoDe(ultimo) : null
  if (!tono) return enLinea(txt)
  const c = COLORES_TONO[tono]
  return (
    <>
      {enLinea(partes.slice(0, -1).join(' · '))}
      <span className={s.docTipo} style={{ background: c.suave, color: c.texto }}>{ultimo}</span>
    </>
  )
}

/** Un párrafo; si es un campo de ficha («**Estado:** Hecho»), el nombre en gris pequeño y el valor al lado; el estado como etiqueta de color y lo pendiente o una nota como pósit. */
function CampoOParrafo({ texto: txt }: { texto: string }) {
  const c = campoDeLinea(txt)
  if (!c) return <p className={s.docP}>{enLinea(txt)}</p>
  if (esCampoPosit(c.nombre) && !positVacio(c.valor)) {
    return (
      <div className={s.docPosit}>
        <span className={s.docCampoNombre}>{c.nombre}</span>
        <span>{enLinea(c.valor)}</span>
      </div>
    )
  }
  const tono = esCampoEstado(c.nombre) ? tonoDe(c.valor) : null
  const col = tono ? COLORES_TONO[tono] : null
  return (
    <div className={s.docCampo}>
      <span className={s.docCampoNombre}>{c.nombre}</span>
      {col ? (
        <span className={s.docEstado} style={{ background: col.suave, color: col.texto }}>
          <span className={s.docEstadoPunto} style={{ background: col.fuerte }} aria-hidden="true" />
          {enLinea(c.valor)}
        </span>
      ) : (
        <span className={s.docCampoValor}>{enLinea(c.valor)}</span>
      )}
    </div>
  )
}

/** El dibujo de cada tipo, dentro de la caja del objeto. */
function Dibujo({ item, editando, soloLectura, urlImagen, alEditar, alGuardarTexto, alCambiarData }: Omit<Props, 'alArrastrar' | 'seleccionado'>) {
  const d = item.data
  const color = texto(d.color) || '#207efe'
  // El relleno de las formas (como en Miro); sin él, transparentes como siempre.
  const relleno = /^#[0-9a-f]{6}$/i.test(texto(d.relleno)) ? texto(d.relleno) : ''
  switch (item.kind) {
    case 'stickyNote':
      return (
        <div className={s.nota} style={{ background: texto(d.color) || '#fff3bf', ...(/^#[0-9a-f]{6}$/i.test(texto(d.color)) && !fondoClaro(texto(d.color)) ? ({ '--tc': '#f8fafc' } as React.CSSProperties) : {}), ...formatoTexto(d) }}>
          <TextoEditable item={item} editando={editando && !soloLectura} alGuardar={alGuardarTexto} />
        </div>
      )
    case 'text':
      if (d.documento === true) return <DocumentoVista item={item} editando={editando && !soloLectura} alGuardar={alGuardarTexto} />
      return (
        <div className={cx(s.textoLibre, d.pegatina === true && s.pegatina)} style={{ color, ...formatoTexto(d) }}>
          <TextoEditable item={item} editando={editando && !soloLectura} alGuardar={alGuardarTexto} />
        </div>
      )
    case 'rectangle': {
      const icono = texto(d.icono)
      if (icono)
        return (
          <div className={s.formaIcono} style={{ color, ...(relleno ? { background: relleno, borderRadius: 12 } : {}) }}>
            <IconoLucide nombre={icono} />
            {texto(d.texto) && <div className={s.iconoTexto} style={formatoTexto(d)}>{texto(d.texto)}</div>}
          </div>
        )
      const sil = siluetaDe(item)
      if (sil) {
        const [ar, de, ab, iz] = sil.texto ?? [6, 6, 6, 6]
        const caja: React.CSSProperties = { ...formatoTexto(d), inset: `${ar}% ${de}% ${ab}% ${iz}%` }
        return (
          <div className={s.formaSvg}>
            <svg className={s.svg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d={sil.d} fill={sil.abierta ? 'none' : relleno || 'none'} stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {editando && !soloLectura ? <div className={cx(s.textoForma, s.textoFormaCentro)} style={{ ...caja, pointerEvents: 'auto' }}><TextoEditable item={item} editando alGuardar={alGuardarTexto} /></div> : texto(d.texto) && <div className={cx(s.textoForma, s.textoFormaCentro)} style={caja}>{texto(d.texto)}</div>}
          </div>
        )
      }
      return (
        <div className={s.forma} style={{ border: `2px solid ${color}`, ...(relleno ? { background: relleno } : {}) }}>
          {editando && !soloLectura ? <div className={s.textoForma} style={formatoTexto(d)}><TextoEditable item={item} editando alGuardar={alGuardarTexto} /></div> : texto(d.texto) && <div className={s.textoForma} style={formatoTexto(d)}>{texto(d.texto)}</div>}
        </div>
      )
    }
    case 'ellipse':
      return (
        <div className={cx(s.forma, s.elipse)} style={{ border: `2px solid ${color}`, ...(relleno ? { background: relleno } : {}) }}>
          {editando && !soloLectura ? <div className={s.textoForma} style={formatoTexto(d)}><TextoEditable item={item} editando alGuardar={alGuardarTexto} /></div> : texto(d.texto) && <div className={s.textoForma} style={formatoTexto(d)}>{texto(d.texto)}</div>}
        </div>
      )
    case 'rhombus':
    case 'triangle':
      return (
        <div className={s.formaSvg}>
          <svg className={s.svg} viewBox={`0 0 ${item.w} ${item.h}`} preserveAspectRatio="none" aria-hidden="true">
            {item.kind === 'rhombus' ? (
              <polygon points={`${item.w / 2},2 ${item.w - 2},${item.h / 2} ${item.w / 2},${item.h - 2} 2,${item.h / 2}`} fill={relleno || 'none'} stroke={color} strokeWidth="2" />
            ) : (
              <polygon points={`${item.w / 2},2 ${item.w - 2},${item.h - 2} 2,${item.h - 2}`} fill={relleno || 'none'} stroke={color} strokeWidth="2" />
            )}
          </svg>
          {editando && !soloLectura ? <div className={cx(s.textoForma, s.textoFormaCentro)} style={{ ...formatoTexto(d), pointerEvents: 'auto' }}><TextoEditable item={item} editando alGuardar={alGuardarTexto} /></div> : texto(d.texto) && <div className={cx(s.textoForma, s.textoFormaCentro)} style={formatoTexto(d)}>{texto(d.texto)}</div>}
        </div>
      )
    case 'line':
    case 'arrow':
    case 'connector': {
      const p1 = Array.isArray(d.p1) ? d.p1 : [0, 0]
      const p2 = Array.isArray(d.p2) ? d.p2 : [item.w, item.h]
      const x1 = num(p1[0])
      const y1 = num(p1[1])
      const x2 = num(p2[0])
      const y2 = num(p2[1])
      const o = opcionesLinea(item.kind, d)
      const cam = caminoLinea([x1, y1], [x2, y2], o.trazado)
      const c = cajaLinea(item)
      const punta = (tipo: typeof o.inicio, x: number, y: number, ang: number) => {
        const pt = puntaSvg(tipo, o.grosor)
        if (!pt) return null
        return <path d={pt.d} fill={pt.relleno ? color : 'none'} stroke={color} strokeWidth={pt.relleno ? 1 : o.grosor} strokeLinecap="round" strokeLinejoin="round" transform={`translate(${x},${y}) rotate(${(ang * 180) / Math.PI})`} />
      }
      return (
        <svg className={s.svgLinea} viewBox={`${c.vx} ${c.vy} ${c.w} ${c.h}`} aria-hidden="true">
          <path d={cam.d} fill="none" stroke={color} strokeWidth={o.grosor} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={rayasDe(o.estilo, o.grosor)} />
          {punta(o.inicio, x1, y1, cam.angInicio)}
          {punta(o.fin, x2, y2, cam.angFin)}
          {texto(d.texto) && (
            <foreignObject x={(x1 + x2) / 2 - 80} y={(y1 + y2) / 2 - 14} width="160" height="28">
              <div className={s.textoLinea} style={formatoTexto(d)}>{texto(d.texto)}</div>
            </foreignObject>
          )}
        </svg>
      )
    }
    case 'freehand': {
      const pts = Array.isArray(d.puntos) ? d.puntos : []
      const str = pts
        .map((p: unknown) => (Array.isArray(p) ? `${num(p[0])},${num(p[1])}` : ''))
        .filter(Boolean)
        .join(' ')
      if (!str) return null
      return (
        <svg className={s.svg} viewBox={`0 0 ${Math.max(item.w, 1)} ${Math.max(item.h, 1)}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={str} fill="none" stroke={color} strokeWidth={num(d.grosor, 3)} strokeOpacity={d.marcador === true ? 0.45 : 1} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )
    }
    case 'image':
    case 'gif': {
      const src = texto(d.src)
      if (!src) return <div className={s.tarjeta}><FileText size={26} aria-hidden="true" />{texto(d.nombre) || t('Imagen')}</div>
      const nombre = texto(d.nombre)
      const url = urlImagen(src, texto(d.tipo) || mimeDeNombre(nombre))
      if (!url) return <div className={s.tarjeta}><FileText size={26} aria-hidden="true" />{nombre || t('Imagen')}</div>
      const [ra, rd, rb, ri] = recorteDe(d)
      const estiloImg = {
        ...(ra || rd || rb || ri ? { objectViewBox: `inset(${ra}% ${rd}% ${rb}% ${ri}%)` } : {}),
        ...(d.voltearH === true || d.voltearV === true ? { transform: `scale(${d.voltearH === true ? -1 : 1}, ${d.voltearV === true ? -1 : 1})` } : {}),
        ...(typeof d.esquinas === 'number' ? { borderRadius: d.esquinas } : {}),
        ...(/^#[0-9a-f]{6}$/i.test(texto(d.borde)) ? { outline: `3px solid ${texto(d.borde)}`, outlineOffset: -3 } : {})
      } as React.CSSProperties
      return <img className={s.imagen} src={url} alt={nombre || t('Imagen')} draggable={false} style={estiloImg} />
    }
    case 'video':
      return <div className={s.tarjeta}><Clapperboard size={26} aria-hidden="true" />{texto(d.nombre) || t('Vídeo')}</div>
    case 'embed':
      return <div className={s.tarjeta}><Link2 size={26} aria-hidden="true" />{texto(d.texto) || t('Enlace')}</div>
    case 'file': {
      const tam = formatoTam(num(d.tamano, 0))
      if (Array.isArray(d.talktrack)) {
        const seg = Math.round(num(d.duracion, 0) / 1000)
        return (
          <div className={cx(s.tarjeta, s.archivo)} title={t('Doble clic para verlo')}>
            <PlayCircle size={30} aria-hidden="true" className={s.archivoIcono} />
            <span className={s.archivoTextos}>
              <strong>{t('Talktrack de {name}', { name: texto(d.autorNombre) || t('Alguien') })}</strong>
              <small>{[`${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`, t('Doble clic para verlo')].join(' · ')}</small>
            </span>
          </div>
        )
      }
      return (
        <div className={cx(s.tarjeta, s.archivo)} title={t('Doble clic para descargar')}>
          <FileText size={30} aria-hidden="true" className={s.archivoIcono} />
          <span className={s.archivoTextos}>
            <strong>{texto(d.nombre) || t('Archivo')}</strong>
            <small>{[tam, t('Doble clic para descargar')].filter(Boolean).join(' · ')}</small>
          </span>
        </div>
      )
    }
    case 'swipe': {
      const paginas: string[] = Array.isArray(d.paginas) ? d.paginas.map((p) => texto(p)) : texto(d.texto) ? [texto(d.texto)] : []
      return (
        <div className={s.swipe}>
          <div className={s.texto}>{texto(d.texto) || (paginas[0] ?? '')}</div>
          <span className={s.swipePag} aria-hidden="true">{(num(d.pagina, 0) + 1) || 1} / {paginas.length || 1}</span>
        </div>
      )
    }
    case 'list': {
      const filas = Array.isArray(d.filas) ? d.filas.map((f) => texto(f)) : []
      if (editando && !soloLectura && alCambiarData) {
        return (
          <div className={s.lista}>
            <List size={15} aria-hidden="true" className={s.listaIcono} />
            <textarea
              className={s.listaEditar}
              defaultValue={filas.join('\n')}
              autoFocus
              aria-label={t('Filas de la lista (una por línea)')}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Escape') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                alCambiarData({ ...d, filas: e.currentTarget.value.split('\n') })
                alGuardarTexto('')
              }}
            />
          </div>
        )
      }
      // Con color propio (la lista de un tablero) es un panel de ese color con las filas pegadas y separadas por una línea; cada
      // fila «Título — detalle» enseña el título en negrita y el detalle debajo. Sin color, la lista de siempre.
      const propia = texto(d.color)
      const estiloLista: React.CSSProperties | undefined = propia
        ? { background: propia, color: fondoClaro(propia) ? '#0f172a' : '#f8fafc', borderColor: fondoClaro(propia) ? 'rgba(15, 23, 42, 0.12)' : 'rgba(248, 250, 252, 0.25)', ...formatoTexto(d), fontSize: typeof d.tamano === 'number' && d.tamano > 0 ? d.tamano : 14 }
        : undefined
      return (
        <div className={cx(s.lista, propia && s.listaPanel)} style={estiloLista}>
          {!propia && <List size={15} aria-hidden="true" className={s.listaIcono} />}
          <div className={s.listaFilas}>
            {filas.map((f, i) => {
              const corte = propia ? f.indexOf(' — ') : -1
              return (
                <div key={i} className={s.listaFila}>
                  {corte > 0 ? (
                    <>
                      <strong className={s.listaTitulo}>{f.slice(0, corte)}</strong>
                      <span className={s.listaDetalle}>{f.slice(corte + 3)}</span>
                    </>
                  ) : (
                    f || ' '
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )
    }
    case 'table': {
      const celdas: string[][] = Array.isArray(d.celdas) ? d.celdas.map((fila: unknown) => (Array.isArray(fila) ? fila.map((c: unknown) => texto(c)) : [])) : []
      const columnas = celdas.reduce((m, f) => Math.max(m, f.length), 1)
      const rejilla = { gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }
      if (editando && !soloLectura && alCambiarData) {
        // Una caja por celda; al salir de la tabla (el foco sale de todas) se guarda todo junto.
        const guardar = (el: HTMLElement, extra?: 'fila' | 'columna'): void => {
          const cajas = Array.from(el.querySelectorAll('input')) as HTMLInputElement[]
          const m: string[][] = celdas.map((f) => Array.from({ length: columnas }, (_, j) => f[j] ?? ''))
          for (const c of cajas) m[Number(c.dataset.i)][Number(c.dataset.j)] = c.value
          if (extra === 'fila') m.push(Array.from({ length: columnas }, () => ''))
          if (extra === 'columna') m.forEach((f) => f.push(''))
          alCambiarData({ ...d, celdas: m })
        }
        return (
          <div
            className={s.tabla}
            onBlur={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
              guardar(e.currentTarget)
              alGuardarTexto('')
            }}
          >
            <div className={s.tablaGrid} style={rejilla}>
              {celdas.map((fila, i) =>
                Array.from({ length: columnas }, (_, j) => (
                  <input
                    key={`${i}-${j}`}
                    className={cx(s.tablaCelda, s.tablaCeldaEditar, i === 0 && s.tablaCabecera)}
                    defaultValue={fila[j] ?? ''}
                    data-i={i}
                    data-j={j}
                    autoFocus={i === 0 && j === 0}
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Escape') e.currentTarget.blur()
                    }}
                  />
                ))
              )}
            </div>
            <div className={s.tablaAcciones}>
              <button type="button" className={s.tablaBoton} onPointerDown={(e) => e.preventDefault()} onClick={(e) => guardar(e.currentTarget.closest(`.${s.tabla}`) as HTMLElement, 'fila')}>{t('+ fila')}</button>
              <button type="button" className={s.tablaBoton} onPointerDown={(e) => e.preventDefault()} onClick={(e) => guardar(e.currentTarget.closest(`.${s.tabla}`) as HTMLElement, 'columna')}>{t('+ columna')}</button>
            </div>
          </div>
        )
      }
      return (
        <div className={s.tabla}>
          <div className={s.tablaGrid} style={rejilla}>
            {celdas.map((fila, i) =>
              Array.from({ length: columnas }, (_, j) => (
                <div key={`${i}-${j}`} className={cx(s.tablaCelda, i === 0 && s.tablaCabecera)}>{fila[j] ?? ''}</div>
              ))
            )}
          </div>
        </div>
      )
    }
    default:
      return <div className={s.tarjeta}>{texto(d.texto) || item.kind}</div>
  }
}

/** Líneas y flechas: la caja es el recuadro de p1→p2 con un margen (para poder cogerlas y que quepa la punta). Devuelve esa caja en el mundo y el viewBox que la hace coincidir con el dibujo, sin escalar. */
const MARGEN_LINEA = 12
function cajaLinea(item: PizarraItem): { x: number; y: number; w: number; h: number; vx: number; vy: number } {
  const d = (item.data ?? {}) as Record<string, unknown>
  const p1 = Array.isArray(d.p1) ? d.p1 : [0, 0]
  const p2 = Array.isArray(d.p2) ? d.p2 : [item.w, item.h]
  const x1 = num(p1[0]), y1 = num(p1[1]), x2 = num(p2[0]), y2 = num(p2[1])
  const vx = Math.min(x1, x2) - MARGEN_LINEA
  const vy = Math.min(y1, y2) - MARGEN_LINEA
  return { x: item.x + vx, y: item.y + vy, w: Math.abs(x2 - x1) + MARGEN_LINEA * 2, h: Math.abs(y2 - y1) + MARGEN_LINEA * 2, vx, vy }
}

/** Lo que Miro pone encima de cualquier objeto: el enlace, las etiquetas y el autor. */
function Extras({ item, autor, marcoEnlazado, alIrAlEnlace }: { item: PizarraItem; autor?: string; marcoEnlazado?: string; alIrAlEnlace?: () => void }) {
  const d = item.data
  const enlace = texto(d.enlace)
  const etiquetas = etiquetasDe(d)
  const verAutor = d.verAutor === true && !!autor
  const aMarco = !!marcoEnlazado && !!alIrAlEnlace
  if (!enlace && !etiquetas.length && !verAutor && !aMarco) return null
  return (
    <>
      {aMarco && (
        <button type="button" className={cx(s.extraEnlace, s.extraMarco)} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); alIrAlEnlace?.() }} title={t('Ir a {name}', { name: marcoEnlazado })} aria-label={t('Ir a {name}', { name: marcoEnlazado })}>
          <Frame size={13} aria-hidden="true" />
        </button>
      )}
      {enlace && enlaceSeguro(enlace) && (
        <span className={s.extraEnlace}>
          <Enlace url={enlace}>
            <Link2 size={13} aria-hidden="true" />
          </Enlace>
        </span>
      )}
      {(etiquetas.length > 0 || verAutor) && (
        <span className={s.extraPie}>
          {etiquetas.map((e) => (
            <span key={e} className={s.etiqueta} style={{ background: colorEtiqueta(e) }}>{e}</span>
          ))}
          {verAutor && <span className={s.autor}>{autor}</span>}
        </span>
      )}
    </>
  )
}

export function PizarraItemView(props: Props) {
  const { item, seleccionado, soloLectura } = props
  // «Ocultar» de la barra: quien solo mira no lo ve; quien edita lo ve tenue y con borde de puntos.
  const oculto = item.data.oculto === true
  if (oculto && soloLectura) return null
  // Las líneas y flechas pueden tener w/h negativos (van de p1 a p2): se normaliza la caja y se refleja el dibujo.
  const negW = item.w < 0
  const negH = item.h < 0
  const x = negW ? item.x + item.w : item.x
  const y = negH ? item.y + item.h : item.y
  const w = Math.abs(item.w)
  const h = Math.abs(item.h)
  const esTrazoRecto = item.kind === 'line' || item.kind === 'arrow' || item.kind === 'connector'
  const lin = esTrazoRecto ? cajaLinea(item) : null
  return (
    <div
      className={cx(s.objeto, seleccionado && !soloLectura && s.objetoSel, soloLectura && s.objetoRo, oculto && s.objetoOculto)}
      style={lin ? { left: lin.x, top: lin.y, width: lin.w, height: lin.h, transform: `rotate(${item.rotation}deg)` } : { left: x, top: y, width: Math.max(w, 1), height: Math.max(h, 1), transform: `rotate(${item.rotation}deg)` }}
      data-pizarra-item={item.id}
      onPointerDown={(e) => props.alArrastrar(e)}
      onDoubleClick={(e) => {
        e.stopPropagation()
        props.alEditar(e)
      }}
    >
      <Dibujo item={item} editando={props.editando} soloLectura={soloLectura} urlImagen={props.urlImagen} alEditar={props.alEditar} alGuardarTexto={props.alGuardarTexto} alCambiarData={props.alCambiarData} />
      <Extras item={item} autor={props.autor} marcoEnlazado={props.marcoEnlazado} alIrAlEnlace={props.alIrAlEnlace} />
      {seleccionado && (
        <span className={s.selAnillo} aria-hidden="true" />
      )}
    </div>
  )
}
