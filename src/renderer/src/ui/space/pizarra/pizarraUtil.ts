// Pizarras: utilidades del lienzo (huellas de las imágenes, descarga de exports, tamaños).
/** La huella SHA-256 en hexadecimal (la llave con la que el servidor guarda las imágenes). */
export async function hexSha256(buf: Uint8Array<ArrayBuffer>): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(d))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** El ancho y alto naturales de una imagen (para crear el objeto con sus proporciones). */
export function dimensionesImagen(archivo: File): Promise<{ w: number; h: number }> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo)
    const im = new Image()
    im.onload = () => {
      URL.revokeObjectURL(url)
      resolver({ w: Math.max(1, im.naturalWidth), h: Math.max(1, im.naturalHeight) })
    }
    im.onerror = () => {
      URL.revokeObjectURL(url)
      rechazar(new Error('imagen ilegible'))
    }
    im.src = url
  })
}

/** Descarga un blob como archivo (el navegador lo guarda). */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** El tipo de un archivo por su nombre, cuando el navegador no lo dice (lo necesitan las imágenes para mostrarse). */
export function mimeDeNombre(nombre: string): string {
  const ext = nombre.toLowerCase().split('.').pop() ?? ''
  const tabla: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    bmp: 'image/bmp', avif: 'image/avif', pdf: 'application/pdf'
  }
  return tabla[ext] ?? 'application/octet-stream'
}

/** «1,4 MB», «320 KB»… para la tarjeta de un archivo. */
export function formatoTam(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** ¿El color de fondo (#rrggbb) es claro? Para que la retícula se vea sobre blanco y sobre negro. */
export function fondoClaro(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return false
  const n = parseInt(m[1], 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6
}

/**
 * El fondo de un marco: SIEMPRE un color opaco (un hex, nunca una mezcla con el fondo de la pizarra), como la hoja de un
 * marco de Miro. Gris sólido (2 dic: «más oscuro», para que las fichas blancas destaquen) si la pizarra es clara; gris pizarra oscuro si es oscura. Con un tono sacado del fondo de la
 * pizarra (1.165) el marco parecía transparente (2 dic 2026: «que siempre el fondo sea sólido»).
 */
export const MARCO_FONDO_CLARO = '#d6dbe2'
export const MARCO_FONDO_OSCURO = '#1e293b'
export function colorMarco(fondo: string): string {
  return /^#[0-9a-f]{6}$/i.test(fondo) && !fondoClaro(fondo) ? MARCO_FONDO_OSCURO : MARCO_FONDO_CLARO
}

/**
 * Lo que va dentro de un marco y se mueve con él: los objetos sin candado cuyo centro cae dentro (como en Miro). Antes
 * tenían que caber enteros y una ficha que sobresalía un poco se quedaba atrás.
 */
export function hijosDeMarco<T extends { id: string; x: number; y: number; w: number; h: number; locked?: boolean }>(
  m: { x: number; y: number; w: number; h: number },
  items: readonly T[]
): T[] {
  return items.filter((i) => {
    if (i.locked) return false
    const cx = i.x + i.w / 2
    const cy = i.y + i.h / 2
    return cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + m.h
  })
}

/** Lo que cada uno elige para sí (no se comparte con los demás): cómo mueve la vista y qué ve de los otros. */
export interface PizarraPrefs {
  /**
   * La rueda: «zoom» (por defecto) siempre acerca y aleja, y Mayús + rueda mueve de lado; «auto» intenta adivinar si es un
   * ratón (acerca) o un trackpad (mueve); «pan» siempre mueve (el zoom, con Ctrl).
   */
  rueda: 'auto' | 'zoom' | 'pan'
  /** Ver los cursores de los demás. */
  cursores: boolean
  /** Ver los comentarios en la pizarra. */
  comentarios: boolean
  /** Enseñar el ancho y el alto de lo seleccionado. */
  dimensiones: boolean
  /** Enseñar los botones de deshacer y rehacer. */
  deshacer: boolean
  /** Enseñar las barras de desplazamiento. */
  barras: boolean
  /** Enseñar la barra del asistente de kywai (abajo). */
  asistente: boolean
}
const PREFS_CLAVE = 'kywai.pizarra.prefs'
export const PREFS_POR_DEFECTO: PizarraPrefs = { rueda: 'zoom', cursores: true, comentarios: true, dimensiones: false, deshacer: true, barras: true, asistente: true }

export function leerPrefs(): PizarraPrefs {
  try {
    const x = JSON.parse(window.localStorage.getItem(PREFS_CLAVE) ?? '{}') as Partial<PizarraPrefs>
    return {
      // Desde 1.161.0 la rueda por defecto es «zoom» (adivinar si era ratón o trackpad fallaba con algunos ratones). Un «auto»
      // guardado antes de eso era el valor por defecto de entonces, no una elección: pasa a «zoom» (sin `ruedaV`).
      rueda: x.rueda === 'pan' ? 'pan' : x.rueda === 'auto' && (x as { ruedaV?: number }).ruedaV === 2 ? 'auto' : 'zoom',
      cursores: x.cursores !== false,
      comentarios: x.comentarios !== false,
      dimensiones: x.dimensiones === true,
      deshacer: x.deshacer !== false,
      barras: x.barras !== false,
      asistente: x.asistente !== false
    }
  } catch {
    return PREFS_POR_DEFECTO
  }
}

export function guardarPrefs(p: PizarraPrefs): void {
  try {
    window.localStorage.setItem(PREFS_CLAVE, JSON.stringify({ ...p, ruedaV: 2 }))
  } catch {
    /* sin almacenamiento: se queda solo en esta sesión */
  }
}

/** El tamaño del lienzo en cuatro escalones (y «bajo»: menos de 780 px de alto, donde la barra de herramientas no cabe en vertical), para que todo se adapte (como un «responsive» pero medido sobre el propio panel, no sobre la ventana). */
export type AnchoLienzo = 'xs' | 's' | 'm' | 'l'
export function escalonesLienzo(w: number, h: number): { ancho: AnchoLienzo; bajo: boolean } {
  // Sin medidas (aún no pintado, o un entorno sin layout) se trata como grande.
  if (!w || !h) return { ancho: 'l', bajo: false }
  return { ancho: w < 520 ? 'xs' : w < 760 ? 's' : w < 1000 ? 'm' : 'l', bajo: h < 780 }
}

/**
 * ¿Este evento de rueda viene de una rueda de ratón (con pasos) y no de un trackpad? Una rueda de ratón manda saltos de
 * paso: 100 o 120, o lo que sale de repartirlos entre la escala de la pantalla de Windows (80, 66,7, 50…) o de ampliarlos
 * (150…), siempre en vertical y siempre «redondos» (múltiplos de un tercio); o va por líneas. El trackpad manda deltas
 * pequeños, con decimales sueltos, o en horizontal.
 */
export function esRuedaDeRaton(e: { deltaX: number; deltaY: number; deltaMode: number }, dpr = 1): boolean {
  if (e.deltaMode !== 0) return true
  if (e.deltaX !== 0) return false
  const dy = Math.abs(e.deltaY)
  if (dy >= 45 && Math.abs(dy * 3 - Math.round(dy * 3)) < 0.02) return true
  // Con una escala de pantalla rara (110 %, 175 %…) el paso 100 o 120 llega dividido por la escala y ya no es «redondo»:
  // se deshace la escala y se mira si vuelve a ser un múltiplo exacto del paso.
  if (dpr > 0 && dpr !== 1 && dy * dpr >= 45) {
    const real = dy * dpr
    for (const paso of [100, 120]) {
      const n = Math.round(real / paso)
      if (n >= 1 && Math.abs(real - n * paso) < 0.6) return true
    }
  }
  return false
}

/**
 * ¿Este evento de rueda acerca (true) o mueve (false)? Cada gesto mantiene un solo modo: mientras lleguen eventos con menos de
 * 220 ms entre uno y otro (la rueda girando, o el trackpad con su inercia) se queda con lo que decidió el primero. Sin esto,
 * un trackpad de Mac que manda deltas enteros grandes mezclaba zoom y movimiento en el mismo gesto. `prev` es lo anterior que
 * devolvió esta función (null al empezar).
 */
export function ruedaAcerca(
  prev: { t: number; acerca: boolean } | null,
  e: { deltaX: number; deltaY: number; deltaMode: number; timeStamp: number },
  dpr = 1
): { t: number; acerca: boolean } {
  // El primer evento del gesto: de ratón si lo parece (pasos redondos, con o sin escala de pantalla) o si es un golpe suelto
  // ya grande en vertical (los ratones suaves mandan pasos que no son redondos); un trackpad empieza flojito.
  const golpeGrande = e.deltaMode === 0 && e.deltaX === 0 && Math.abs(e.deltaY) >= 30
  const acerca = prev && e.timeStamp - prev.t < 220 ? prev.acerca : esRuedaDeRaton(e, dpr) || golpeGrande
  return { t: e.timeStamp, acerca }
}

/** Cuánto acerca (>1) o aleja (<1) un evento de rueda: un paso de ratón (100) cambia un 14 %, el trackpad con Ctrl es más fino. */
export function factorDeZoom(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  const dy = e.deltaMode === 0 ? e.deltaY : e.deltaY * 40
  return Math.exp(-dy * (e.ctrlKey ? 0.005 : 0.0015))
}
