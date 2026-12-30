/**
 * Vídeo flotante de la música: una ventanita aparte, siempre encima, donde se pone el reproductor oficial de YouTube
 * para ver el vídeo mientras trabajas en otra cosa.
 * - App de escritorio y cliente: window.open con su nombre; el proceso principal la deja sin marco, siempre encima y
 *   en todos los escritorios (ver main/floatingVideo). Se arrastra desde su barra de arriba.
 * - Navegador con «imagen en imagen de documentos» (Chrome, Edge): esa ventana del navegador, siempre encima.
 * - Otros navegadores (Safari, Firefox): una ventana emergente pequeña normal (no siempre encima).
 * La ventana es de la misma página (about:blank), así que el panel de Música sigue mandando el reproductor.
 */
import { FLOATING_BAR, FLOATING_VIDEO_NAME, FLOATING_VIDEO_SIZE, cleanBounds, floatingFeatures, type FloatingBounds } from '@shared/floatingVideo'
import { t } from '@/lib/i18n'

const KEY = 'kywai.video.flotante.v1'

export type FloatingKind = 'app' | 'pip' | 'popup'

export interface FloatingHandlers {
  onToggle: () => void
  onNext: () => void
  /** La ventana se cerró (por su botón, el del sistema o al cerrar kywai): el vídeo vuelve al panel. */
  onClosed: () => void
}

export interface FloatingVideo {
  kind: FloatingKind
  /** Donde va el reproductor. */
  host: HTMLDivElement
  setTitle: (title: string) => void
  setPlaying: (playing: boolean) => void
  close: () => void
}

interface DocumentPip {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>
  window: Window | null
}

/** La app de escritorio o el cliente (donde el proceso principal le da forma a la ventana). */
function inApp(): boolean {
  const w = window as unknown as { cowork?: unknown; coworkClient?: unknown }
  return !!(w.cowork || w.coworkClient)
}

function documentPip(): DocumentPip | null {
  const d = (window as unknown as { documentPictureInPicture?: DocumentPip }).documentPictureInPicture
  return d && typeof d.requestWindow === 'function' ? d : null
}

/** Qué ventana se usaría aquí (para el texto del botón). */
export function floatingKind(): FloatingKind {
  if (inApp()) return 'app'
  return documentPip() ? 'pip' : 'popup'
}

function readBounds(): FloatingBounds | null {
  try {
    return cleanBounds(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return null
  }
}

function saveBounds(w: Window): void {
  const b = cleanBounds({ x: w.screenX, y: w.screenY, width: w.innerWidth, height: w.innerHeight })
  if (!b) return
  try {
    localStorage.setItem(KEY, JSON.stringify(b))
  } catch {
    /* almacenamiento no disponible */
  }
}

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;color:#f2f2f7;font:12px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}
body{display:flex;flex-direction:column}
.bar{height:${FLOATING_BAR}px;flex:none;display:flex;align-items:center;gap:4px;padding:0 4px 0 10px;background:#15151d;-webkit-app-region:drag;user-select:none}
.title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}
button{-webkit-app-region:no-drag;appearance:none;border:0;background:transparent;color:inherit;width:24px;height:22px;border-radius:5px;cursor:pointer;display:grid;place-items:center;padding:0}
button:hover{background:#ffffff1f}
button:focus-visible{outline:2px solid #8b7bff;outline-offset:1px}
button svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.host{flex:1;min-height:0}
`

const ICONS = {
  play: '<path d="M7 4l13 8-13 8z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  next: '<path d="M5 4l10 8-10 8zM19 5v14"/>',
  back: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>'
}

const svg = (paths: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`

/** Abre la ventana flotante (null si el navegador la bloquea). Hay que llamarlo desde un clic. */
export async function openFloatingVideo(handlers: FloatingHandlers): Promise<FloatingVideo | null> {
  const kind = floatingKind()
  const saved = readBounds()
  let win: Window | null = null
  if (kind === 'pip') {
    try {
      win = await documentPip()!.requestWindow({
        width: saved?.width ?? FLOATING_VIDEO_SIZE.width,
        height: (saved?.height ?? FLOATING_VIDEO_SIZE.height) + FLOATING_BAR
      })
    } catch {
      win = null
    }
  }
  if (!win) win = window.open('about:blank', FLOATING_VIDEO_NAME, floatingFeatures(saved))
  if (!win) return null

  const doc = win.document
  doc.title = t('kywai · vídeo')
  const style = doc.createElement('style')
  style.textContent = CSS
  doc.head.append(style)
  doc.body.innerHTML = ''

  const bar = doc.createElement('div')
  bar.className = 'bar'
  const title = doc.createElement('span')
  title.className = 'title'
  const button = (label: string, icon: string, onClick: () => void): HTMLButtonElement => {
    const b = doc.createElement('button')
    b.type = 'button'
    b.title = label
    b.setAttribute('aria-label', label)
    b.innerHTML = svg(icon)
    b.addEventListener('click', onClick)
    return b
  }
  const toggle = button(t('Pausa'), ICONS.pause, () => handlers.onToggle())
  const next = button(t('Siguiente'), ICONS.next, () => handlers.onNext())
  let closing = false
  const close = (): void => {
    if (closing) return
    closing = true
    try {
      saveBounds(win!)
    } catch {
      /* ventana ya cerrada */
    }
    handlers.onClosed()
    try {
      if (!win!.closed) win!.close()
    } catch {
      /* ya cerrada */
    }
  }
  const back = button(t('Volver a kywai'), ICONS.back, close)
  bar.append(title, toggle, next, back)
  const host = doc.createElement('div')
  host.className = 'host'
  doc.body.append(bar, host)

  // Cerrada desde el sistema (o el botón de la imagen en imagen): el vídeo vuelve al panel.
  win.addEventListener('pagehide', close)
  win.addEventListener('beforeunload', close)
  win.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close()
  })
  try {
    win.focus()
  } catch {
    /* sin foco */
  }

  return {
    kind,
    host,
    setTitle: (text) => {
      title.textContent = text
      title.title = text
      doc.title = text ? `${text} · kywai` : t('kywai · vídeo')
    },
    setPlaying: (playing) => {
      const label = playing ? t('Pausa') : t('Reproducir')
      toggle.title = label
      toggle.setAttribute('aria-label', label)
      toggle.innerHTML = svg(playing ? ICONS.pause : ICONS.play)
    },
    close
  }
}
