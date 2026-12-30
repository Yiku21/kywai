// La cabecera hace de barra de título en la app de escritorio (main/windowFrame.ts): el sistema dibuja los botones de
// ventana arriba a la derecha, pequeños y con el fondo transparente. Aquí solo se les pone el color de los símbolos según
// lo que haya detrás (la cabecera del tema, o la pantalla oscura de Video/Imagen/Música).
// Fuera de la app de escritorio no hay puente `coworkFrame` y no se hace nada.

interface FrameBridge {
  platform: 'win' | 'linux' | 'mac'
  setSymbols?: (symbolColor: string) => void
}

function bridge(): FrameBridge | null {
  const b = (window as unknown as { coworkFrame?: FrameBridge }).coworkFrame
  return b && typeof b.setSymbols === 'function' ? b : null
}

/** «rgb(6, 10, 18)», «rgba(…)» o «#rrggbb» → «#rrggbb» (null si es transparente o no se entiende). */
export function hexOf(css: string): string | null {
  const c = css.trim()
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(c)) return ('#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]).toLowerCase()
  const m = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(c)
  if (!m) return null
  const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])
  if (!(alpha > 0.5)) return null
  const hex = (n: string): string => Math.max(0, Math.min(255, Math.round(parseFloat(n)))).toString(16).padStart(2, '0')
  return '#' + hex(m[1]!) + hex(m[2]!) + hex(m[3]!)
}

export const LIGHT_SYMBOLS = '#eef1f7'
export const DARK_SYMBOLS = '#1b1d22'

/** Símbolos claros sobre fondo oscuro y oscuros sobre fondo claro. */
export function symbolFor(bgHex: string): string {
  const r = parseInt(bgHex.slice(1, 3), 16) / 255
  const g = parseInt(bgHex.slice(3, 5), 16) / 255
  const b = parseInt(bgHex.slice(5, 7), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? DARK_SYMBOLS : LIGHT_SYMBOLS
}

/** Color de fondo de la cabecera; con el cristal del tema Órbita es transparente y vale el de fondo de la aplicación. */
function headerColor(header: HTMLElement): string | null {
  return hexOf(getComputedStyle(header).backgroundColor) ?? hexOf(getComputedStyle(document.documentElement).getPropertyValue('--bg-app'))
}

// Mientras una pantalla siempre oscura cubre la cabecera (Video/Imagen/Música), los símbolos son claros sea cual sea el tema.
let forced: string | null = null
let refresh: (() => void) | null = null

/** Fija el color de los símbolos mientras dure una pantalla que tapa la cabecera. Devuelve cómo soltarlo. */
export function forceFrameSymbols(symbolColor: string): () => void {
  forced = symbolColor
  refresh?.()
  return () => {
    if (forced !== symbolColor) return
    forced = null
    refresh?.()
  }
}

/** Mantiene los símbolos de los botones de ventana legibles mientras cambie el tema. Devuelve cómo dejar de vigilar. */
export function keepFrameSymbols(header: HTMLElement): () => void {
  const b = bridge()
  // En Mac los botones de color no se pintan: no hay nada que ajustar.
  if (!b || b.platform === 'mac') return () => undefined
  let last = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const apply = (): void => {
    const bg = headerColor(header)
    const symbol = forced ?? (bg ? symbolFor(bg) : null)
    if (!symbol || symbol === last) return
    last = symbol
    b.setSymbols?.(symbol)
  }
  const later = (): void => {
    // Los temas se funden con una transición: se mira cuando ya ha terminado.
    clearTimeout(timer)
    timer = setTimeout(apply, 350)
  }
  refresh = apply
  apply()
  const watch = new MutationObserver(later)
  watch.observe(document.documentElement, { attributes: true })
  return () => {
    clearTimeout(timer)
    watch.disconnect()
    if (refresh === apply) refresh = null
  }
}
