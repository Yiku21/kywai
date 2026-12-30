// El menú de clic derecho de la pizarra (como el de Miro): sobre un objeto (copiar, pegar, duplicar, borrar, editar
// el texto, copiar y pegar el estilo, ordenar, bloquear, descargar) y sobre el lienzo vacío (pegar, añadir, ajustar,
// exportar). Solo pinta y avisa de la acción elegida: la hace PizarraView.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BringToFront, ChevronRight, ClipboardPaste, Copy, CopyPlus, Download, FileText, Grid3x3, Image as ImagenIcon, Layers, Lock, LockOpen,
  Maximize2, Paintbrush, PaintBucket, Pencil, Scissors, SendToBack, StickyNote, Trash2, Type, ArrowDown, ArrowUp,
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal,
  AlignStartVertical, AlignVerticalSpaceBetween, BoxSelect, MessageSquarePlus, Save, Send, ImageDown, Frame, Sheet, Info, Eraser
} from 'lucide-react'
import type { PizarraItem } from '@shared/pizarraItems'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { tieneColor, tieneTexto } from './pizarraAcciones'
import { COMPARTIBLES } from './pizarraExportTexto'
import s from './PizarraView.module.css'

export type AccionMenu =
  | 'copiar' | 'cortar' | 'pegar' | 'duplicar' | 'borrar' | 'editar' | 'copiarEstilo' | 'pegarEstilo'
  | 'frente' | 'subir' | 'bajar' | 'fondo' | 'bloquear' | 'descargar'
  | 'nota' | 'texto' | 'ajustar' | 'reticula' | 'png' | 'jpg' | 'webp' | 'pdf' | 'md' | 'json' | 'comentar' | 'plantilla' | 'chat'
  | 'imagen' | 'crearMarco' | 'csv' | 'info' | 'vaciar'
  | 'todo' | 'izquierda' | 'centro' | 'derecha' | 'arriba' | 'medio' | 'abajo' | 'repartirH' | 'repartirV'

interface Props {
  /** Dónde se abrió, en píxeles dentro del lienzo. */
  x: number
  y: number
  /** El tamaño del lienzo, para que el menú no se salga. */
  limites: { w: number; h: number }
  /** El objeto sobre el que se hizo clic derecho (null = el lienzo vacío). */
  item: PizarraItem | null
  /** Cuántos objetos hay seleccionados (con más de uno el menú actúa sobre todos). */
  multiples: number
  soloLectura: boolean
  hayCopiados: boolean
  hayEstilo: boolean
  reticula: boolean
  alElegir: (a: AccionMenu) => void
}

const ANCHO = 252

type Fila = { sep: true } | { id: AccionMenu; texto: string; icono: typeof Copy; atajo?: string; off?: boolean; sub?: Array<{ id: AccionMenu; texto: string; icono: typeof Copy; atajo?: string }> }

export function PizarraMenuContextual({ x, y, limites, item, multiples, soloLectura, hayCopiados, hayEstilo, reticula, alElegir }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  const [sub, setSub] = useState<string | null>(null)
  // Al ir hacia el submenú el ratón puede salirse un instante de la fila: se cierra con un pequeño retraso que se anula al volver.
  const cierre = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abrirSub = (texto: string): void => {
    if (cierre.current) clearTimeout(cierre.current)
    cierre.current = null
    setSub(texto)
  }
  const cerrarSub = (): void => {
    if (cierre.current) clearTimeout(cierre.current)
    cierre.current = setTimeout(() => setSub(null), 350)
  }
  useEffect(() => () => {
    if (cierre.current) clearTimeout(cierre.current)
  }, [])

  // Se coloca donde se hizo clic, pero sin salirse del lienzo (si no cabe abajo o a la derecha, se abre al otro lado).
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    const alto = r?.height ?? 300
    setPos({ left: Math.max(6, Math.min(x, limites.w - ANCHO - 6)), top: Math.max(6, Math.min(y, limites.h - alto - 6)) })
  }, [x, y, limites.w, limites.h, item?.id])

  const esc = !soloLectura
  const filas: Fila[] = []
  const orden = (): Fila => ({
    id: 'frente', texto: t('Ordenar'), icono: Layers, off: !esc,
    sub: [
      { id: 'frente', texto: t('Traer al frente'), icono: BringToFront },
      { id: 'subir', texto: t('Subir un puesto'), icono: ArrowUp },
      { id: 'bajar', texto: t('Bajar un puesto'), icono: ArrowDown },
      { id: 'fondo', texto: t('Enviar al fondo'), icono: SendToBack }
    ]
  })
  if (item && multiples > 1) {
    filas.push(
      { id: 'copiar', texto: t('Copiar'), icono: Copy, atajo: 'Ctrl+C' },
      { id: 'cortar', texto: t('Cortar'), icono: Scissors, atajo: 'Ctrl+X', off: !esc },
      { id: 'duplicar', texto: t('Duplicar'), icono: CopyPlus, atajo: 'Ctrl+D', off: !esc },
      { id: 'borrar', texto: t('Borrar'), icono: Trash2, atajo: 'Supr', off: !esc },
      { sep: true },
      {
        id: 'izquierda', texto: t('Alinear'), icono: AlignStartVertical, off: !esc,
        sub: [
          { id: 'izquierda', texto: t('A la izquierda'), icono: AlignStartVertical },
          { id: 'centro', texto: t('Al centro'), icono: AlignCenterVertical },
          { id: 'derecha', texto: t('A la derecha'), icono: AlignEndVertical },
          { id: 'arriba', texto: t('Arriba'), icono: AlignStartHorizontal },
          { id: 'medio', texto: t('En medio'), icono: AlignCenterHorizontal },
          { id: 'abajo', texto: t('Abajo'), icono: AlignEndHorizontal }
        ]
      },
      {
        id: 'repartirH', texto: t('Repartir'), icono: AlignHorizontalSpaceBetween, off: !esc || multiples < 3,
        sub: [
          { id: 'repartirH', texto: t('En horizontal'), icono: AlignHorizontalSpaceBetween },
          { id: 'repartirV', texto: t('En vertical'), icono: AlignVerticalSpaceBetween }
        ]
      },
      orden(),
      { sep: true },
      { id: 'imagen', texto: t('Copiar como imagen'), icono: ImageDown },
      { id: 'crearMarco', texto: t('Crear un marco'), icono: Frame, off: !esc },
      { id: 'csv', texto: t('Exportar a CSV'), icono: Sheet },
      { sep: true },
      { id: 'bloquear', texto: t('Bloquear'), icono: Lock, atajo: 'Ctrl+L', off: !esc }
    )
  } else if (item) {
    const bloqueado = item.locked
    const puedeEditar = esc && !bloqueado
    filas.push(
      { id: 'copiar', texto: t('Copiar'), icono: Copy, atajo: 'Ctrl+C' },
      { id: 'cortar', texto: t('Cortar'), icono: Scissors, atajo: 'Ctrl+X', off: !puedeEditar },
      { id: 'duplicar', texto: t('Duplicar'), icono: CopyPlus, atajo: 'Ctrl+D', off: !esc },
      { id: 'borrar', texto: t('Borrar'), icono: Trash2, atajo: 'Supr', off: !puedeEditar },
      { sep: true }
    )
    if (tieneTexto(item.kind)) filas.push({ id: 'editar', texto: t('Editar el texto'), icono: Pencil, atajo: 'Enter', off: !puedeEditar })
    if (tieneColor(item.kind)) {
      filas.push(
        { id: 'copiarEstilo', texto: t('Copiar estilo'), icono: Paintbrush, atajo: 'Ctrl+Alt+C' },
        { id: 'pegarEstilo', texto: t('Pegar estilo'), icono: PaintBucket, atajo: 'Ctrl+Alt+V', off: !puedeEditar || !hayEstilo }
      )
    }
    if (tieneTexto(item.kind) || tieneColor(item.kind)) filas.push({ sep: true })
    filas.push(orden())
    filas.push({ sep: true })
    filas.push({ id: 'imagen', texto: t('Copiar como imagen'), icono: ImageDown })
    filas.push({ id: 'crearMarco', texto: t('Crear un marco'), icono: Frame, off: !esc })
    if (tieneTexto(item.kind)) filas.push({ id: 'vaciar', texto: t('Borrar el contenido'), icono: Eraser, off: !puedeEditar })
    filas.push({ id: 'info', texto: t('Información'), icono: Info })
    filas.push({ sep: true })
    if (COMPARTIBLES.includes(item.kind)) filas.push({ id: 'chat', texto: t('Compartir en el chat…'), icono: Send })
    filas.push({ id: 'comentar', texto: t('Añadir un comentario'), icono: MessageSquarePlus, atajo: 'C', off: !esc })
    filas.push({ id: 'bloquear', texto: bloqueado ? t('Desbloquear') : t('Bloquear'), icono: bloqueado ? LockOpen : Lock, atajo: 'Ctrl+L', off: !esc })
    if (item.kind === 'file' || item.kind === 'image' || item.kind === 'gif') filas.push({ id: 'descargar', texto: t('Descargar'), icono: Download })
  } else {
    filas.push(
      { id: 'pegar', texto: t('Pegar'), icono: ClipboardPaste, atajo: 'Ctrl+V', off: !esc || !hayCopiados },
      { sep: true },
      { id: 'nota', texto: t('Añadir una nota aquí'), icono: StickyNote, atajo: 'N', off: !esc },
      { id: 'comentar', texto: t('Añadir un comentario aquí'), icono: MessageSquarePlus, atajo: 'C', off: !esc },
      { id: 'texto', texto: t('Añadir texto aquí'), icono: Type, atajo: 'T', off: !esc },
      { sep: true },
      { id: 'todo', texto: t('Seleccionar todo'), icono: BoxSelect, atajo: 'Ctrl+A' },
      { id: 'ajustar', texto: t('Ajustar a la ventana'), icono: Maximize2 },
      { id: 'reticula', texto: reticula ? t('Ocultar la retícula') : t('Mostrar la retícula'), icono: Grid3x3, off: !esc },
      { sep: true },
      { id: 'plantilla', texto: t('Guardar como plantilla'), icono: Save, off: !esc },
      {
        id: 'png', texto: t('Exportar'), icono: Download,
        sub: [
          { id: 'png', texto: t('Imagen (PNG)'), icono: ImagenIcon },
          { id: 'jpg', texto: t('Imagen (JPG)'), icono: ImagenIcon },
          { id: 'webp', texto: t('Imagen (WebP)'), icono: ImagenIcon },
          { id: 'pdf', texto: t('Documento (PDF)'), icono: FileText },
          { id: 'md', texto: t('Texto (Markdown)'), icono: FileText },
          { id: 'json', texto: t('Datos (JSON)'), icono: FileText }
        ]
      }
    )
  }

  // El submenú se abre a la derecha; si no cabe, a la izquierda.
  const aLaIzquierda = pos.left + ANCHO * 2 + 12 > limites.w

  return (
    <div ref={ref} className={s.ctx} style={{ left: pos.left, top: pos.top, width: ANCHO }} role="menu" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => e.stopPropagation()}>
      {filas.map((f, i) => {
        if ('sep' in f) return <div key={'s' + i} className={s.ctxSep} role="separator" />
        const Icono = f.icono
        if (f.sub) {
          return (
            <div key={f.texto} className={s.ctxSubWrap} onPointerEnter={() => abrirSub(f.texto)} onPointerLeave={cerrarSub}>
              <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={sub === f.texto} disabled={f.off} className={cx(s.ctxItem, sub === f.texto && s.ctxItemOn)} onClick={() => (sub === f.texto ? setSub(null) : abrirSub(f.texto))}>
                <Icono size={15} aria-hidden="true" />
                <span className={s.ctxTexto}>{f.texto}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
              {sub === f.texto && !f.off && (
                <div className={cx(s.ctx, s.ctxSub, aLaIzquierda && s.ctxSubIzq)} role="menu" style={{ width: ANCHO }}>
                  {f.sub.map((g) => {
                    const GI = g.icono
                    return (
                      <button key={g.id} type="button" role="menuitem" className={s.ctxItem} onClick={() => alElegir(g.id)}>
                        <GI size={15} aria-hidden="true" />
                        <span className={s.ctxTexto}>{g.texto}</span>
                        {g.atajo && <span className={s.ctxAtajo}>{g.atajo}</span>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        }
        return (
          <button key={f.id} type="button" role="menuitem" disabled={f.off} className={s.ctxItem} onClick={() => alElegir(f.id)}>
            <Icono size={15} aria-hidden="true" />
            <span className={s.ctxTexto}>{f.texto}</span>
            {f.atajo && <span className={s.ctxAtajo}>{f.atajo}</span>}
          </button>
        )
      })}
    </div>
  )
}
