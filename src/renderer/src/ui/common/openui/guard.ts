// OpenUI (@openuidev/react-lang), en modo desarrollo, monta solo su inspector bajando código de un CDN (jsDelivr) al
// cargarse. kywai no ejecuta código de fuera: esta marca, puesta ANTES de que se evalúe la librería, le dice que el
// inspector ya está montado y no lo baja. En producción ese bloque ni siquiera entra en el paquete.
const AUTO_MOUNT_FLAG = Symbol.for('openui.devtools.autoMount')
;(globalThis as Record<symbol, unknown>)[AUTO_MOUNT_FLAG] = true

export const OPENUI_DEVTOOLS_OFF = AUTO_MOUNT_FLAG
