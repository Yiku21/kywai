// Pizarras colaborativas: exportar la pizarra a PNG o a PDF. El dibujo es el mismo que ve la interfaz
// (misma caja, colores y orden de apilamiento): se dibuja sobre un canvas fuera de pantalla y, para el
// PDF, ese canvas se mete en la página (A4, ajustado).
import { jsPDF } from 'jspdf'
import type { PizarraAjustes, PizarraItem } from '@shared/pizarraItems'
import { siluetaDe } from './pizarraEstilos'
import { caminoLinea, opcionesLinea, puntaSvg, rayasDe } from './pizarraLineas'

export interface PizarraCaja {
  x: number
  y: number
  w: number
  h: number
}

/** El rectángulo que contiene todos los objetos (con un margen); si la pizarra está vacía, una página. */
export function cajaPizarra(items: PizarraItem[]): PizarraCaja {
  if (!items.length) return { x: 0, y: 0, w: 900, h: 640 }
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  for (const it of items) {
    x1 = Math.min(x1, Math.min(it.x, it.x + it.w))
    y1 = Math.min(y1, Math.min(it.y, it.y + it.h))
    x2 = Math.max(x2, Math.max(it.x, it.x + it.w))
    y2 = Math.max(y2, Math.max(it.y, it.y + it.h))
  }
  const m = 48
  return { x: x1 - m, y: y1 - m, w: Math.max(1, x2 - x1 + 2 * m), h: Math.max(1, y2 - y1 + 2 * m) }
}

/** Parte un texto en líneas que caben en `maxW` (usa measureText del canvas). */
export function envolverTexto(ctx: { measureText: (t: string) => { width: number } }, texto: string, maxW: number): string[] {
  const lineas: string[] = []
  for (const parrafo of texto.split('\n')) {
    if (!parrafo.trim()) {
      lineas.push('')
      continue
    }
    let actual = ''
    for (const palabra of parrafo.split(' ')) {
      const prueba = actual ? `${actual} ${palabra}` : palabra
      if (!actual || ctx.measureText(prueba).width <= maxW) actual = prueba
      else {
        lineas.push(actual)
        actual = palabra
      }
    }
    lineas.push(actual)
  }
  return lineas
}

export interface PizarraExportOpciones {
  items: PizarraItem[]
  ajustes: PizarraAjustes
  /** Imágenes cargadas, por huella (las que falten se dibujan como una tarjeta). */
  imagenes: Record<string, HTMLImageElement>
  /** Píxeles por unidad de lienzo (1 = lo que se ve; 2 = más nitidez). */
  escala?: number
}

type Ctx = CanvasRenderingContext2D

const FUENTE = "'Inter Variable', 'Segoe UI', system-ui, sans-serif"
const tDe = (d: Record<string, unknown>, k: string): string => (typeof d[k] === 'string' ? (d[k] as string) : '')
const cDe = (d: Record<string, unknown>, k: string, defecto: string): string => (typeof d[k] === 'string' && d[k] ? (d[k] as string) : defecto)

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const q = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + q, y)
  ctx.arcTo(x + w, y, x + w, y + h, q)
  ctx.arcTo(x + w, y + h, x, y + h, q)
  ctx.arcTo(x, y + h, x, y, q)
  ctx.arcTo(x, y, x + w, y, q)
  ctx.closePath()
}

/** Dibuja un texto (con salto de líneas) en la caja dada. */
function texto(ctx: Ctx, texto: string, x: number, y: number, w: number, h: number, px: number, color: string, centrar: boolean): void {
  if (!texto) return
  const lh = px * 1.4
  const lineas = envolverTexto(ctx, texto, w)
  ctx.fillStyle = color
  ctx.font = `${px}px ${FUENTE}`
  ctx.textBaseline = 'top'
  ctx.textAlign = centrar ? 'center' : 'left'
  const cx = centrar ? x + w / 2 : x
  let ty = centrar ? y + (h - lineas.length * lh) / 2 : y
  for (const l of lineas) {
    if (ty > y + h - lh) break
    ctx.fillText(l, cx, ty)
    ty += lh
  }
}

/** Un objeto en sus coordenadas del lienzo (el lienzo ya está trasladado al origen de la caja). */
function objeto(ctx: Ctx, it: PizarraItem, imagenes: Record<string, HTMLImageElement>): void {
  const d = it.data
  const color = cDe(d, 'color', '#207efe')
  ctx.save()
  ctx.translate(it.x, it.y)
  if (it.rotation) {
    ctx.translate(it.w / 2, it.h / 2)
    ctx.rotate((it.rotation * Math.PI) / 180)
    ctx.translate(-it.w / 2, -it.h / 2)
  }
  const w = it.w
  const h = it.h
  switch (it.kind) {
    case 'stickyNote': {
      ctx.fillStyle = cDe(d, 'color', '#fff3bf')
      rr(ctx, 0, 0, w, h, 2)
      ctx.fill()
      texto(ctx, tDe(d, 'texto'), 14, 14, w - 28, h - 28, 14, '#1f2937', false)
      break
    }
    case 'text':
      texto(ctx, tDe(d, 'texto'), 0, 0, w, h, 20, cDe(d, 'color', '#111827'), false)
      break
    case 'rectangle':
    case 'ellipse': {
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      const sil = siluetaDe(it)
      if (sil && typeof Path2D !== 'undefined') {
        // La forma está en una caja de 100 × 100: se estira al objeto y el borde se dibuja ya sin estirar.
        const camino = new Path2D()
        camino.addPath(new Path2D(sil.d), new DOMMatrix().scale(w / 100, h / 100))
        const relleno = cDe(d, 'relleno', '')
        if (relleno && !sil.abierta) {
          ctx.fillStyle = relleno
          ctx.fill(camino)
        }
        ctx.stroke(camino)
      } else if (it.kind === 'rectangle') {
        rr(ctx, 1, 1, w - 2, h - 2, 8)
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - 1), Math.max(1, h / 2 - 1), 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      texto(ctx, tDe(d, 'texto'), 12, 8, w - 24, h - 16, 14, '#111827', true)
      break
    }
    case 'rhombus':
    case 'triangle': {
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      if (it.kind === 'rhombus') {
        ctx.moveTo(w / 2, 1)
        ctx.lineTo(w - 1, h / 2)
        ctx.lineTo(w / 2, h - 1)
        ctx.lineTo(1, h / 2)
      } else {
        ctx.moveTo(w / 2, 1)
        ctx.lineTo(w - 1, h - 1)
        ctx.lineTo(1, h - 1)
      }
      ctx.closePath()
      ctx.stroke()
      texto(ctx, tDe(d, 'texto'), w * 0.2, h * 0.2, w * 0.6, h * 0.6, 14, '#111827', true)
      break
    }
    case 'line':
    case 'arrow':
    case 'connector': {
      const p1 = Array.isArray(d.p1) ? (d.p1 as number[]) : [0, 0]
      const p2 = Array.isArray(d.p2) ? (d.p2 as number[]) : [w, h]
      const x1 = p1[0] ?? 0
      const y1 = p1[1] ?? 0
      const x2 = p2[0] ?? w
      const y2 = p2[1] ?? h
      const o = opcionesLinea(it.kind, d)
      ctx.strokeStyle = color
      ctx.fillStyle = color
      ctx.lineWidth = o.grosor
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (typeof Path2D === 'undefined') {
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
        break
      }
      const cam = caminoLinea([x1, y1], [x2, y2], o.trazado)
      const rayas = rayasDe(o.estilo, o.grosor)
      ctx.setLineDash(rayas ? rayas.split(' ').map(Number) : [])
      ctx.stroke(new Path2D(cam.d))
      ctx.setLineDash([])
      for (const [tipo, x, y, ang] of [[o.inicio, x1, y1, cam.angInicio], [o.fin, x2, y2, cam.angFin]] as const) {
        const pt = puntaSvg(tipo, o.grosor)
        if (!pt) continue
        const camino = new Path2D()
        camino.addPath(new Path2D(pt.d), new DOMMatrix().translate(x, y).rotate((ang * 180) / Math.PI))
        if (pt.relleno) ctx.fill(camino)
        else ctx.stroke(camino)
      }
      break
    }
    case 'freehand': {
      const pts = Array.isArray(d.puntos) ? (d.puntos as number[][]) : []
      if (pts.length > 1) {
        ctx.strokeStyle = color
        ctx.lineWidth = typeof d.grosor === 'number' && d.grosor > 0 ? d.grosor : 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.globalAlpha = d.marcador === true ? 0.45 : 1
        ctx.beginPath()
        ctx.moveTo(pts[0][0] ?? 0, pts[0][1] ?? 0)
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] ?? 0, pts[i][1] ?? 0)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      break
    }
    case 'image':
    case 'gif': {
      const sha = tDe(d, 'src')
      const img = sha ? imagenes[sha] : undefined
      if (img) ctx.drawImage(img, 0, 0, w, h)
      else tarjeta(ctx, w, h, tDe(d, 'nombre') || 'Imagen')
      break
    }
    case 'video':
      tarjeta(ctx, w, h, tDe(d, 'nombre') || 'Vídeo')
      break
    case 'embed':
      tarjeta(ctx, w, h, tDe(d, 'texto') || 'Enlace')
      break
    case 'file':
      tarjeta(ctx, w, h, tDe(d, 'nombre') || 'Archivo')
      break
    case 'swipe':
    case 'list': {
      ctx.fillStyle = '#f3f4f6'
      rr(ctx, 0, 0, w, h, 8)
      ctx.fill()
      ctx.strokeStyle = '#d1d5db'
      ctx.lineWidth = 1
      rr(ctx, 0.5, 0.5, w - 1, h - 1, 8)
      ctx.stroke()
      const lineas = it.kind === 'list' && Array.isArray(d.filas) ? (d.filas as string[]).map((f) => tDe({ v: f }, 'v')) : [tDe(d, 'texto')]
      texto(ctx, lineas.filter(Boolean).join('\n'), 14, 12, w - 28, h - 24, 13, '#111827', false)
      break
    }
    case 'table': {
      const celdas = Array.isArray(d.celdas) ? (d.celdas as unknown[][]) : []
      ctx.fillStyle = '#f3f4f6'
      rr(ctx, 0, 0, w, h, 8)
      ctx.fill()
      if (celdas.length) {
        const fh = Math.min(28, (h - 16) / celdas.length)
        celdas.forEach((fila, i) => {
          if (!Array.isArray(fila)) return
          const cw = w / Math.max(1, fila.length)
          fila.forEach((c, j) => {
            ctx.strokeStyle = '#d1d5db'
            ctx.lineWidth = 0.5
            ctx.strokeRect(j * cw, 8 + i * fh, cw, fh)
            texto(ctx, tDe({ v: c }, 'v'), j * cw + 6, 8 + i * fh + 4, cw - 12, fh - 8, 12, '#111827', false)
          })
        })
      }
      break
    }
    default:
      tarjeta(ctx, w, h, tDe(d, 'texto') || it.kind)
  }
  ctx.restore()
}

/** Una tarjeta gris con un nombre (lo que aún no se dibuja a color en la exportación). */
function tarjeta(ctx: Ctx, w: number, h: number, nombre: string): void {
  ctx.fillStyle = '#f3f4f6'
  rr(ctx, 0, 0, w, h, 8)
  ctx.fill()
  ctx.strokeStyle = '#d1d5db'
  ctx.lineWidth = 1
  rr(ctx, 0.5, 0.5, w - 1, h - 1, 8)
  ctx.stroke()
  texto(ctx, nombre, 14, 12, w - 28, h - 24, 13, '#374151', false)
}

/** Dibuja la pizarra completa en un contexto 2D (el origen del canvas es la esquina de `caja`). */
export function dibujarPizarra(ctx: Ctx, caja: PizarraCaja, opts: PizarraExportOpciones): void {
  // Fondo (el de la pizarra si se eligió; si no, blanco: los exports se comparten por fuera de la app).
  ctx.fillStyle = opts.ajustes.fondo || '#ffffff'
  ctx.fillRect(0, 0, caja.w, caja.h)
  // Retícula (si está encendida en la pizarra).
  if (opts.ajustes.reticulas) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)'
    ctx.lineWidth = 1
    const paso = 40
    for (let x = 0; x <= caja.w; x += paso) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, caja.h)
      ctx.stroke()
    }
    for (let y = 0; y <= caja.h; y += paso) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(caja.w, y)
      ctx.stroke()
    }
  }
  ctx.save()
  ctx.translate(-caja.x, -caja.y)
  for (const it of [...opts.items].sort((a, b) => a.z - b.z)) objeto(ctx, it, opts.imagenes)
  ctx.restore()
}

/** Prepara el canvas con la pizarra (escala ajustada para no superar 4096 px de lado). */
function canvasPizarra(opts: PizarraExportOpciones): { canvas: HTMLCanvasElement; caja: PizarraCaja; escala: number } {
  const caja = cajaPizarra(opts.items)
  let escala = opts.escala && opts.escala > 0 ? opts.escala : 2
  escala = Math.min(escala, 4096 / caja.w, 4096 / caja.h)
  escala = Math.max(escala, 0.25)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(caja.w * escala))
  canvas.height = Math.max(1, Math.round(caja.h * escala))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('El canvas no está disponible en este dispositivo')
  ctx.scale(escala, escala)
  dibujarPizarra(ctx, caja, opts)
  return { canvas, caja, escala }
}

export interface PizarraExport {
  blob: Blob
  dataUrl: string
  /** Píxeles reales del PNG. */
  width: number
  height: number
}

/** La pizarra como imagen en el formato que se pida (PNG, JPG o WebP). */
export function exportarImagen(opts: PizarraExportOpciones, formato: 'png' | 'jpg' | 'webp', calidad = 0.92): Promise<Blob> {
  const mime = formato === 'jpg' ? 'image/jpeg' : formato === 'webp' ? 'image/webp' : 'image/png'
  return new Promise((resolver, rechazar) => {
    try {
      const { canvas } = canvasPizarra(opts)
      canvas.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear la imagen'))), mime, calidad)
    } catch (e) {
      rechazar(e)
    }
  })
}

/** La pizarra como PDF (A4, en el orientación que quepa mejor, con márgenes). */
export async function exportarPDF(opts: PizarraExportOpciones): Promise<Blob> {
  const { canvas, caja } = canvasPizarra({ ...opts, escala: 1.5 })
  const horizontal = caja.w >= caja.h
  const pdf = new jsPDF({ orientation: horizontal ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' })
  const ancho = pdf.internal.pageSize.getWidth() - 18
  const alto = pdf.internal.pageSize.getHeight() - 18
  const escala = Math.min(ancho / caja.w, alto / caja.h)
  const w = caja.w * escala
  const h = caja.h * escala
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (pdf.internal.pageSize.getWidth() - w) / 2, (pdf.internal.pageSize.getHeight() - h) / 2, w, h)
  return pdf.output('blob')
}
