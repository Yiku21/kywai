// Turnos entre trabajos a la vez (mejora 1 del análisis «Kywai y Claude Projects», 25 dic 2026).
// Antes la cola se recorría solo por antigüedad: un encargo de 6 tareas ocupaba todo el tope y uno de una sola tarea
// que llegaba justo después empezaba el último. Ahora cada trabajo activo sin nada corriendo recibe primero un turno.
// Lógica pura, sin estado, para poder portarla tal cual a Rust con sus pruebas (turnos.test.ts).

export interface Fila {
  /** El trabajo (una petición o un hilo). */
  id: string
  /** Sus tareas corriendo ahora mismo. */
  running: number
}

/**
 * Qué trabajos reciben antes su turno garantizado: los que no tienen ninguna tarea corriendo, en el orden en que
 * llegaron (del más antiguo al más nuevo). Si hay más que turnos libres, entran los primeros; en cuanto uno arranca
 * deja de estar a cero y el siguiente turno que se libere va al siguiente de la fila.
 */
export function turnosGarantizados(filas: readonly Fila[]): string[] {
  return filas.filter((f) => f.running === 0).map((f) => f.id)
}

const normPath = (p: string): string => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '').toLowerCase()

/**
 * Aviso de choque (mejora 5): ¿tocan lo mismo dos tareas? Sí si declaran el mismo archivo, o si una declara una carpeta
 * y la otra algo dentro de ella. Una tarea sin archivos declarados no choca con nada (no se sabe qué tocará).
 */
export function chocan(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (!a?.length || !b?.length) return false
  const bs = b.map(normPath).filter(Boolean)
  return a
    .map(normPath)
    .filter(Boolean)
    .some((x) => bs.some((y) => x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)))
}

/** Un archivo concreto: ni una carpeta ni un comodín. */
const ONE_FILE = /(?:^|\/)[^/*?]*\.[^/*?.]+$/

/**
 * Dos tareas de un mismo plan que dicen que van a tocar el MISMO archivo: aunque el plan no las ordenara, no van a la vez.
 * Cada una en su copia, chocarían al juntarlas y una tendría que rehacerse. Si solo coincide una carpeta, siguen a la vez:
 * el trabajo se junta solo casi siempre, y esperar sería más lento.
 */
export function mismoArchivo(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  const files = (list: readonly string[] | undefined): string[] => (list ?? []).filter((f) => !/[\\/]$/.test(f)).map(normPath).filter((f) => ONE_FILE.test(f))
  const bs = new Set(files(b))
  return files(a).some((f) => bs.has(f))
}
