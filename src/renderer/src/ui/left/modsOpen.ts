// Pedir que la pestaña «Mods» enseñe un panel concreto (lo usa «/extension» al instalar el mod que hizo un agente).
// Aparte de ModsView para que el almacén no dependa de React.

/** Aviso para que la barra de pestañas y la vista de mods vuelvan a leer los mods (al instalar, quitar o encender uno). */
export const MODS_CHANGED = 'kywai:mods-changed'

let wanted: { mod: string; panel?: string } | null = null

/** Relee los mods y, cuando estén, enseña ese panel. */
export function requestModPanel(mod: string, panel?: string): void {
  wanted = { mod, ...(panel ? { panel } : {}) }
  window.dispatchEvent(new Event(MODS_CHANGED))
}

/** El panel pedido, una sola vez. */
export function takeModPanelRequest(): { mod: string; panel?: string } | null {
  const w = wanted
  wanted = null
  return w
}

/** Mira el pedido sin consumirlo. */
export function peekModPanelRequest(): { mod: string; panel?: string } | null {
  return wanted
}
