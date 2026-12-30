// Pizarras: las barras de desplazamiento del lienzo (como las de Miro). Solo cuentas: dónde va cada pulgar.
import type { Caja } from './pizarraSeleccion'

export interface GeoBarra {
  /** Dónde empieza el pulgar y cuánto mide, en píxeles de la barra. */
  inicio: number
  largo: number
  /** Cuánto se mueve la vista (en píxeles de pantalla) por cada píxel que se arrastra el pulgar. */
  escala: number
}

function una(inicioVista: number, largoVista: number, inicioCont: number, largoCont: number, pista: number, zoom: number): GeoBarra | null {
  const minimo = Math.min(inicioVista, inicioCont)
  const maximo = Math.max(inicioVista + largoVista, inicioCont + largoCont)
  const total = maximo - minimo
  const sobra = total - largoVista
  // Si todo lo que hay cabe en pantalla no hace falta barra.
  if (sobra < 1 || pista <= 0) return null
  const largo = Math.max(30, Math.min(pista, (pista * largoVista) / total))
  const libre = pista - largo
  const inicio = libre <= 0 ? 0 : (libre * (inicioVista - minimo)) / sobra
  return { inicio, largo, escala: libre <= 0 ? 0 : (sobra * zoom) / libre }
}

/** La geometría de las dos barras para una vista (x, y, zoom), el tamaño del lienzo y la caja de todo el contenido. */
export function geometriaBarras(
  vista: { x: number; y: number; zoom: number },
  ancho: number,
  alto: number,
  contenido: Caja | null
): { h: GeoBarra | null; v: GeoBarra | null } {
  const vx = -vista.x / vista.zoom
  const vy = -vista.y / vista.zoom
  const vw = ancho / vista.zoom
  const vh = alto / vista.zoom
  const c = contenido ?? { x: vx, y: vy, w: vw, h: vh }
  return {
    h: una(vx, vw, c.x, c.w, ancho - 16, vista.zoom),
    v: una(vy, vh, c.y, c.h, alto - 16, vista.zoom)
  }
}
