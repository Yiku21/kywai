/**
 * Las tarjetas que kywai pocket enseña en su pantalla (26 dic 2026): con el cable puesto y en reposo rotan («modo
 * marco»), y por voz se pide una suelta. Las dibuja kywai (main/pocketTarjetas.ts); la placa solo enseña la imagen.
 */
export const TARJETAS = ['agentes', 'cuota', 'agenda', 'foto', 'musica'] as const
export type TarjetaId = (typeof TARJETAS)[number]

export interface PocketMarco {
  /** Apagado de fábrica: lo enciende la persona en Ajustes o hablando con Nia. */
  encendido: boolean
  /** Las que entran en la rotación. Siempre en el orden de TARJETAS, que es el de prioridad. */
  tarjetas: TarjetaId[]
}

export const MARCO_DE_FABRICA: PocketMarco = { encendido: false, tarjetas: [...TARJETAS] }

export function limpiaMarco(v: unknown): PocketMarco {
  const o = (v ?? {}) as Partial<Record<keyof PocketMarco, unknown>>
  const lista = Array.isArray(o.tarjetas) ? o.tarjetas : MARCO_DE_FABRICA.tarjetas
  return { encendido: o.encendido === true, tarjetas: TARJETAS.filter((t) => lista.includes(t)) }
}

/** Lo que está sonando en la app de kywai (la radio o una canción), para la tarjeta «Ahora suena». */
export interface PocketSuena {
  titulo: string
  artista: string
  /** Dirección de la carátula. El servidor solo la pide a los sitios de música de kywai. */
  portada?: string
}
