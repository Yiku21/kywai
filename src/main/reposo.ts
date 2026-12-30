/**
 * Este equipo en reposo (28 dic 2026: «si uso kywai Cloud no debería usar recursos de mi PC ni programas de mi PC»).
 *
 * Con «Usar kywai Cloud en esta app» la ventana enseña tu espacio, pero el núcleo de este equipo sigue encendido: hace
 * falta para volver a «Este equipo», para «Manos libres» y para actualizar la app. En reposo no empieza nada por su
 * cuenta: ni abre programas, ni los instala, ni coge rutinas o tarjetas. Lo que toque al arrancar espera aquí a que
 * vuelvas. index.ts dice cuándo hay reposo; en la nube y sin ese modo, nunca.
 */
let quieto: () => boolean = () => false
let pendientes: (() => void)[] = []
let alDormir: (() => void) | null = null
let desde: number | null = null
let dormido = false
let reloj: NodeJS.Timeout | null = null

export const MIRAR_REPOSO_MS = 5_000
/** Lo que se espera antes de apagar lo que estaba encendido (ir y volver de la nube no lo apaga). */
export const DORMIR_MS = 60_000

export function enReposo(): boolean {
  return quieto()
}

/** Hace algo ya o, en reposo, cuando este equipo se vuelva a usar. */
export function cuandoDespierte(fn: () => void): void {
  if (quieto()) pendientes.push(fn)
  else fn()
}

/** ¿Ha cambiado? También se llama al abrirse una ventana de este equipo, para no esperar a la siguiente vuelta. */
export function mirarReposo(now = Date.now()): void {
  if (quieto()) {
    desde ??= now
    if (!dormido && now - desde >= DORMIR_MS) {
      dormido = true
      alDormir?.()
    }
    return
  }
  desde = null
  dormido = false
  const cola = pendientes
  pendientes = []
  for (const fn of cola) {
    try {
      fn()
    } catch (e) {
      console.error('[reposo] al volver a este equipo', e)
    }
  }
}

export function startReposo(d: { quieto: () => boolean; alDormir: () => void }): void {
  stopReposo()
  quieto = d.quieto
  alDormir = d.alDormir
  reloj = setInterval(() => mirarReposo(), MIRAR_REPOSO_MS)
  reloj.unref?.()
}

export function stopReposo(): void {
  if (reloj) clearInterval(reloj)
  reloj = null
  quieto = () => false
  alDormir = null
  pendientes = []
  desde = null
  dormido = false
}
