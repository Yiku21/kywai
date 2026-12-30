import type { ReactElement, ReactPortal } from 'react'
import { createPortal } from 'react-dom'

/**
 * Pinta una ventana (fondo oscuro + tarjeta) directamente en <body>.
 * Si se pintara dentro de otra ventana (por ejemplo, la copia de seguridad dentro de Ajustes), el desenfoque o el
 * «vidrio» de la de fuera la encierra en su caja: se corta por arriba y por abajo y no se puede bajar hasta sus botones.
 * En <body> ocupa siempre la ventana entera y se adapta a su tamaño.
 */
export function toBody(el: ReactElement): ReactPortal | ReactElement {
  if (typeof document === 'undefined') return el
  return createPortal(el, document.body)
}
