import { useEffect, useState } from 'react'

/**
 * ¿Hay una ventana encima del espacio 3D? (Ajustes, Añadir agente, cualquier diálogo con aria-modal.) Desde la 1.30.26
 * también un menú o desplegable abierto (Popover, menús de clic derecho, la lista de @ y / del chat): llevan
 * desenfoque y, con el 3D cambiando 30 veces por segundo, la tarjeta gráfica tenía que volver a desenfocarlos en cada
 * fotograma (24 nov: «los menús van lentos»).
 * Mientras la hay, el 3D se queda quieto en su último fotograma: lo de detrás está tapado o desenfocado y, si el lienzo
 * se sigue dibujando, el desenfoque de la ventana (backdrop-filter) se recalcula en cada fotograma. En el Mac eso daba
 * destellos al desplazar una lista (salía un fotograma del 3D sin desenfocar, «por delante») y microcortes.
 */
export const COVER_SELECTOR = '[aria-modal="true"], [data-popover], [role="menu"], [role="listbox"]'

export function sceneCovered(doc: Pick<Document, 'querySelector'> = document): boolean {
  return !!doc.querySelector(COVER_SELECTOR)
}

export function useSceneCovered(): boolean {
  const [covered, setCovered] = useState(() => sceneCovered())
  useEffect(() => {
    let raf = 0
    // Como mucho una comprobación por refresco, aunque el chat cambie mucho a la vez.
    const check = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        setCovered(sceneCovered())
      })
    }
    const mo = new MutationObserver(check)
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] })
    check()
    return () => {
      mo.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])
  return covered
}
