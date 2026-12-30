// Esto es de kywai pocket, que va aparte y no es de código abierto. Aquí, en la app local, no hace nada.
import { QUIEN_PASA, type QuienPasa } from '@shared/quienPasa'

export const quienPasaNia = (): QuienPasa => QUIEN_PASA
export function arrancaPocket(): void {}
export function paraPocket(): void {}
/** La interfaz dice su zona horaria al abrirse, para el Pocket: aquí se contesta y no se usa. */
export function registerPocket({ handle }: { handle: (name: string, fn: () => unknown) => void; connectors: unknown }): void {
  handle('zonaUsuario', () => undefined)
}
