// kywai Colab en la web va siempre en oscuro, como Mi kywai (el portal) y kywai.app: una sola identidad visual
// (19 dic 2026). Antes seguía el botón de tema del portal («kywai-tema»); ese botón ya no existe y aquí se borra
// lo que quedara guardado. Se fija la apariencia de la app (lib/theme.ts: 'aicowork.apariencia') antes de pintar nada.
const PORTAL = 'kywai-tema'
const APP = 'aicowork.apariencia'

export type AparienciaPortal = 'oscuro'

/** Siempre oscuro, se haya guardado lo que se haya guardado antes. */
export function aparienciaPortal(_leer?: (k: string) => string | null): AparienciaPortal {
  return 'oscuro'
}

/** Pone la app en oscuro y quita lo de antes (el tema del portal y los temas claros: Perla con Vidrio líquido). */
export function aparienciaDelPortal(almacen: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage): AparienciaPortal {
  try {
    almacen.setItem(APP, 'oscuro')
    almacen.removeItem(PORTAL)
    almacen.removeItem('aicowork.uiStyle')
  } catch {
    /* sin almacenamiento: se queda con lo de fábrica (oscuro) */
  }
  return 'oscuro'
}
