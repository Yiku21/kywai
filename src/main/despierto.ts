/**
 * El equipo no se suspende mientras los agentes trabajan (idea de Orca y T3 Code). Antes solo pasaba con el acceso desde
 * la web encendido: un encargo largo se quedaba a medias en cuanto el portátil se dormía.
 *
 * Mira cada poco si hay alguien trabajando. Al acabar espera un rato antes de soltarlo, para no andar encendiendo y
 * apagando entre una tarea y la siguiente. No enciende la pantalla ni evita que se duerma al cerrar la tapa.
 */
export interface Bloqueo {
  start(): number
  stop(id: number): void
}

export const MIRAR_CADA_MS = 15_000
/** Sin nadie trabajando durante este tiempo, el equipo vuelve a poder dormirse. */
export const SOLTAR_TRAS_MS = 2 * 60_000

export interface Vigia {
  mirar(now?: number): void
  parar(): void
  readonly despierto: boolean
}

export function vigiaDespierto(o: { trabajando: () => boolean; permitido: () => boolean; bloqueo: Bloqueo }): Vigia {
  let id: number | null = null
  let ultimo = 0
  const soltar = (): void => {
    if (id !== null) o.bloqueo.stop(id)
    id = null
  }
  return {
    mirar(now = Date.now()) {
      if (!o.permitido()) return soltar()
      if (o.trabajando()) {
        ultimo = now
        if (id === null) id = o.bloqueo.start()
      } else if (id !== null && now - ultimo >= SOLTAR_TRAS_MS) soltar()
    },
    parar: soltar,
    get despierto() {
      return id !== null
    }
  }
}

let reloj: ReturnType<typeof setInterval> | null = null

export function startDespierto(o: Parameters<typeof vigiaDespierto>[0]): Vigia {
  if (reloj) clearInterval(reloj)
  const v = vigiaDespierto(o)
  reloj = setInterval(() => v.mirar(), MIRAR_CADA_MS)
  reloj.unref?.()
  return v
}
