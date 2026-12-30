// Posiciones de los peluches para que sus ojos sigan al puntero (PlushAvatar.tsx).
//
// Nació el 26 nov 2026 en el PC Windows del dueño (monitor de 240 Hz): el perfil de CPU de la interfaz dio un 89 % del
// tiempo en getBoundingClientRect. Con ~130 peluches y ~11.000 nodos de DOM, cada movimiento del ratón pedía todas las
// posiciones en cada fotograma, y como el resto de la interfaz ensucia el layout a cada fotograma, cada lectura obligaba
// al navegador a recalcular el layout entero: hasta 240 por segundo, y el hilo de la interfaz al 100 % con el PC libre.
//
// Ahora las posiciones se guardan y solo se vuelven a leer cada 100 ms si algo pudo moverlas (scroll, cambio de
// tamaño) o cada 400 ms si no: como mucho unos cuatro recálculos por segundo en vez de uno por fotograma. Los ojos
// tardan un instante en notar que un peluche se ha movido de sitio, y eso no se aprecia.

export interface LookBox {
  el: HTMLElement
  left: number
  top: number
  width: number
  height: number
}

export interface LookBoxCache {
  /** Las posiciones guardadas; si ya son viejas, las lee otra vez (un solo recálculo de layout para todos). */
  get(): LookBox[]
  /** Algo pudo mover los peluches (scroll, tamaño de la ventana): la próxima lectura será más pronto. */
  invalidate(): void
}

export function createLookBoxCache(
  query: () => HTMLElement[],
  now: () => number = () => performance.now(),
  freshMs = 400,
  dirtyMs = 100
): LookBoxCache {
  let boxes: LookBox[] = []
  let at = Number.NEGATIVE_INFINITY
  let dirty = true
  return {
    get() {
      const t = now()
      if (t - at >= (dirty ? dirtyMs : freshMs)) {
        at = t
        dirty = false
        // Todas las lecturas seguidas, sin escribir nada entre medias: un solo layout.
        boxes = []
        for (const el of query()) {
          const r = el.getBoundingClientRect()
          if (r.width) boxes.push({ el, left: r.left, top: r.top, width: r.width, height: r.height })
        }
      }
      return boxes
    },
    invalidate() {
      dirty = true
    }
  }
}
