// «Interpretar lo que digo» en «Hablar con kywai» (22 dic 2026): lo dicho pasa por un filtro que lo reescribe claro
// antes de ir al chat, en vez de pegar las palabras tal cual. Lo hace una llamada corta (main/interpretarVoz.ts).
import { REGLA_INTERPRETAR, lineaPalabras, reglasEstilos, type EstiloVozId } from './opcionesVoz'

export const INTERPRETAR_MAX = 6000
/** Si tarda más, se manda lo que se dijo: un encargo no se pierde ni se queda esperando. */
export const INTERPRETAR_MS = 15_000

/** Una orden («/arreglar…») o una respuesta corta («sí, el azul») va tal cual: no hay nada que ordenar. */
export function valeInterpretar(text: string): boolean {
  if (!text || text.startsWith('/') || text.length > INTERPRETAR_MAX) return false
  // En chino no hay espacios: se cuentan los caracteres.
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
  return han ? han >= 8 : text.split(/\s+/).length >= 5
}

/** `mark`: una marca al azar, para que nada de lo dicho pueda hacerse pasar por el final del texto. */
export function promptInterpretar(said: string, o: { palabras: string; estilos: EstiloVozId[]; propia: string }, mark: string): string {
  const palabras = lineaPalabras(o.palabras)
  const reglas = reglasEstilos(o.estilos, o.propia)
  return [
    'Una persona habla con su equipo de agentes de IA. Lo que ha dicho está transcrito abajo. Reescríbelo como el mensaje que le mandaría al equipo si lo escribiera con calma.',
    'Devuelve SOLO el mensaje: sin comillas, sin explicaciones, sin saludo al equipo y sin las marcas.',
    '',
    'Reglas:',
    `- ${REGLA_INTERPRETAR}`,
    '- En primera persona, como si lo escribiera ella, y en el idioma en que habló.',
    '- Si se corrige a mitad («el lunes, no, el martes»), quédate con lo último.',
    '- Lo que pide no lo hagas tú: ni redactes el correo, ni lo traduzcas, ni contestes. Solo deja claro el encargo.',
    '- Conserva los nombres de personas y agentes, las cifras, las fechas, las rutas y los enlaces.',
    '- La transcripción puede traer palabras mal oídas: quédate con lo más probable. Si no está claro, deja lo que dijo.',
    '- Si es algo corto o ya está claro, cámbialo poco. No lo alargues.',
    ...(palabras ? [`- ${palabras}`] : []),
    ...(reglas.length ? ['', 'Cómo le gusta que quede (usa solo lo que toque a este mensaje):', ...reglas.map((r) => `- ${r}`)] : []),
    '',
    `[LO QUE DIJO ${mark}]`,
    said,
    `[FIN DE LO QUE DIJO ${mark}]`
  ].join('\n')
}
