/**
 * Suelta un material (o geometría) un poco más tarde. Al cambiar algo que vuelve a crear materiales iguales, el nuevo
 * ya está dibujado y usa el mismo programa de la tarjeta gráfica cuando el viejo se suelta: si se soltaba antes, three
 * borraba el programa y el nuevo lo volvía a compilar (un tirón de la app entera, sobre todo en Windows).
 */
export const DISPOSE_DELAY_MS = 3000

export function disposeSoon(...items: ({ dispose(): void } | null | undefined)[]): void {
  window.setTimeout(() => {
    for (const it of items) it?.dispose()
  }, DISPOSE_DELAY_MS)
}
