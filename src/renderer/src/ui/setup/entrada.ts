// Pantalla «Inicia sesión» de la primera vez en la app de escritorio (19 dic 2026): como ChatGPT o Claude, al abrir
// kywai recién instalado se pide la cuenta de kywai Cloud (correo, Google o Microsoft) y, abajo, en gris, la opción de
// alojarlo en tu propio ordenador. Aquí solo la decisión de si se enseña; la pantalla está en EntradaPantalla.tsx.

/** Lo que eligió la persona en esta app: su espacio en la nube o este ordenador. Se guarda una vez y no se vuelve a preguntar. */
export type EleccionEntrada = 'nube' | 'este-equipo'

export const ENTRADA_KEY = 'kywai.entrada'

export function leerEleccion(store: Pick<Storage, 'getItem'> | null): EleccionEntrada | null {
  try {
    const v = store?.getItem(ENTRADA_KEY)
    return v === 'nube' || v === 'este-equipo' ? v : null
  } catch {
    return null
  }
}

export function guardarEleccion(store: Pick<Storage, 'setItem'> | null, v: EleccionEntrada): void {
  try {
    store?.setItem(ENTRADA_KEY, v)
  } catch {
    /* sin almacenamiento: se volverá a preguntar, nada más */
  }
}

/**
 * ¿Es una instalación recién hecha? Solo entonces sale la pantalla: quien ya usaba kywai en este ordenador (y se
 * actualiza) no la ve. Recién instalada hay como mucho «Mi primer proyecto», sin mensajes ni tareas.
 */
export function esInstalacionNueva(proyectos: { messages: number; tasks: number }[]): boolean {
  return proyectos.length <= 1 && proyectos.every((p) => p.messages === 0 && p.tasks === 0)
}

/** Las tres pistas que la pantalla pasa a Mi cuenta para saltarse un paso. */
export type PistaEntrada = { con: 'google' } | { con: 'azure' } | { correo: string }

export function correoValido(v: string): boolean {
  return v.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/.test(v.trim())
}
