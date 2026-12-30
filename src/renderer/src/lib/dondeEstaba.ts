// Actualizar kywai 2.0 cierra la app y la vuelve a abrir. Para que no parezca otra (24 dic 2026), la ventana se
// lleva dónde estabas: la carga dibuja el contorno de esa vista y no siempre el de Inicio, y al volver se abre en ella.
//
// Justo antes de instalar, la ventana (src-tauri/src/ventana.rs) llama a `window.__kywaiVentana()` y guarda el texto; a la
// kywai nueva se lo da en `window.__KYWAI_VENTANA__`. El dibujo lo pone src-tauri/cargando/dibujo.js. Solo van medidas:
//   vista|pestaña|panel|ancho,alto|x,y,ancho,alto,radio;…     (alto 0: una línea)
import { remolinoVistaActual, setRemolinoVista, type RemolinoVista } from '@/ui/space/RemolinoPortada'
import { boundChat } from '@/lib/chatPane'
import { useCowork, type LeftTab } from '@/store/cowork'

type ConVentana = Window & { __kywaiVentana?: () => string; __KYWAI_VENTANA__?: string }

/** Ya se volvió una vez: al recargar la página después no se repite (dibujo.js mira lo mismo). */
const YA = 'kywai.volvio'
const VISTAS: readonly RemolinoVista[] = ['inicio', 'chats', 'calendario', 'afondo', 'grabaciones', 'codigo', 'colab', 'equipo']
const PESTANAS: readonly LeftTab[] = ['chat', 'files', 'tasks', 'board', 'results', 'memory', 'routines', 'secrets', 'mods']
/** Con más, el dibujo es ruido y no se reconoce la ventana. */
const MAX_FORMAS = 70

interface Caja {
  x: number
  y: number
  x2: number
  y2: number
}
interface Forma {
  x: number
  y: number
  w: number
  h: number
  r: number
}

const seVe = (color: string): boolean => color !== 'transparent' && !/^rgba\(.*, 0(\.0\d*)?\)$/.test(color)

/** El contorno de lo que se ve dentro de `raiz`, sin las ventanas ni los avisos de encima (al volver ya no están). */
export function formasDe(raiz: Element, ancho: number, alto: number): Forma[] {
  const formas: Forma[] = []
  const vistas = new Set<string>()
  const poner = (c: Caja, r: number): void => {
    const f = { x: Math.round(c.x), y: Math.round(c.y), w: Math.round(c.x2 - c.x), h: Math.round(c.y2 - c.y), r: Math.round(r) }
    // Cajas una dentro de otra con casi el mismo borde: una sola.
    const clave = [f.x, f.y, f.w, f.h].map((n) => Math.round(n / 6)).join()
    if (vistas.has(clave)) return
    vistas.add(clave)
    formas.push(f)
  }
  const mirar = (el: Element, corte: Caja): void => {
    if (el.matches('[role=dialog], [role=alertdialog], [role=status], [aria-modal=true], [inert], svg')) return
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || Number(cs.opacity) < 0.05) return
    const b = el.getBoundingClientRect()
    const c = { x: Math.max(b.left, corte.x), y: Math.max(b.top, corte.y), x2: Math.min(b.right, corte.x2), y2: Math.min(b.bottom, corte.y2) }
    const w = c.x2 - c.x
    const h = c.y2 - c.y
    const dentro = w > 0 && h > 0
    if (dentro && cs.visibility !== 'hidden') {
      const lado = (l: 'Top' | 'Right' | 'Bottom' | 'Left'): boolean => parseFloat(cs[`border${l}Width`]) > 0 && cs[`border${l}Style`] !== 'none' && seVe(cs[`border${l}Color`])
      const lados = [lado('Top'), lado('Right'), lado('Bottom'), lado('Left')]
      const entera = w > ancho * 0.97 && h > alto * 0.9
      const caja = lados.every(Boolean) || seVe(cs.backgroundColor) || cs.backgroundImage !== 'none' || /^(IMG|VIDEO|TEXTAREA|INPUT)$/.test(el.tagName)
      if (caja && !entera && w >= 28 && h >= 18) poner(c, Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2))
      else if (w >= 60 && h >= 18) {
        if (lados[2]) poner({ ...c, y: c.y2 }, 0)
        if (lados[0]) poner({ ...c, y2: c.y }, 0)
      }
      // Un renglón de texto es una línea a media altura.
      for (const n of el.childNodes) {
        if (n.nodeType !== Node.TEXT_NODE || (n.textContent ?? '').trim().length < 3) continue
        const rango = document.createRange()
        rango.selectNodeContents(n)
        for (const t of Array.from(rango.getClientRects()).slice(0, 4)) {
          const y = t.top + t.height / 2
          const x2 = Math.min(t.right, c.x2)
          if (y > c.y && y < c.y2 && x2 - t.left >= 40) poner({ x: Math.max(t.left, c.x), y, x2, y2: y }, 0)
        }
      }
    }
    const corta = cs.overflowX !== 'visible' || cs.overflowY !== 'visible'
    if (corta && !dentro) return
    for (const hijo of el.children) mirar(hijo, corta ? c : corte)
  }
  mirar(raiz, { x: 0, y: 0, x2: ancho, y2: alto })
  // Si no caben todas, las grandes: son las que dan la silueta. Luego, de arriba abajo, que es como se dibuja.
  return formas
    .sort((a, b) => b.w * Math.max(b.h, 4) - a.w * Math.max(a.h, 4))
    .slice(0, MAX_FORMAS)
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

function ventanaAhora(): string {
  const st = useCowork.getState()
  const panel = st.friendsOpen ? 'amigos' : st.liveOpen ? 'envivo' : st.pizarrasOpen ? 'pizarras' : ''
  const raiz = document.getElementById('root')
  const formas = raiz ? formasDe(raiz, innerWidth, innerHeight) : []
  return [remolinoVistaActual(), st.leftTab, panel, `${innerWidth},${innerHeight}`, formas.map((f) => [f.x, f.y, f.w, f.h, f.r].join()).join(';')].join('|')
}

/**
 * Al arrancar, antes de pintar: en Inicio (el equipo, dic 2026), salvo que kywai venga de actualizarse o la página se haya
 * recargado con la app abierta (el servidor se reinició, por ejemplo): donde estabas.
 */
export function abrirDondeEstaba(): void {
  // Un hilo en el panel o un chat aparte solo enseñan su chat: no tienen vistas ni tocan las de la ventana principal.
  if (boundChat) return
  const w = window as ConVentana
  w.__kywaiVentana = ventanaAhora
  let dicho = w.__KYWAI_VENTANA__
  try {
    if (sessionStorage.getItem(YA)) dicho = undefined
    else if (dicho) sessionStorage.setItem(YA, '1')
  } catch {
    dicho = undefined
  }
  const [vista, pestana, panel] = (dicho ?? '').split('|')
  setRemolinoVista(VISTAS.find((v) => v === vista) ?? remolinoVistaActual())
  const leftTab = PESTANAS.find((p) => p === pestana)
  if (leftTab) useCowork.setState({ leftTab })
  if (panel === 'amigos') useCowork.setState({ friendsOpen: true })
  else if (panel === 'envivo') useCowork.setState({ liveOpen: true })
  else if (panel === 'pizarras') useCowork.setState({ pizarrasOpen: true })
}
