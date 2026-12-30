// El error de lo que esta versión de kywai no puede hacer (webServer.ts lo reconoce para contestar con un aviso claro).

/** El prefijo de esos errores. */
export const NO_DISPONIBLE = 'No disponible en esta versión de kywai'

export function noDisponible(nombre: string): Error {
  return new Error(`${NO_DISPONIBLE}: ${nombre}`)
}

/** ¿Es el error de una función que no está disponible? */
export function esErrorNoDisponible(e: unknown): boolean {
  return e instanceof Error && e.message.startsWith(NO_DISPONIBLE)
}
