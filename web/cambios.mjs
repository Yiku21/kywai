// Los días de «Actualizaciones» que se pueden enseñar. actualizaciones.json se rellena con lo que entra en master, y ahí
// una nota puede llevar horas antes de que salga su versión: hasta que la Release esté publicada (la de descargas.json,
// que «Publicar escritorio» pone al día y vuelve a publicar la web), la nota espera sin salir.
import { readFileSync } from 'node:fs'

const leer = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const numero = v => v.replace(/^v/, '').split('.').reduce((s, x) => s * 10000 + Number(x), 0)

/** Quita las notas de versiones posteriores a `publicada`, y los días que se quedan sin ninguna. Sin versión, se enseñan. */
export function yaPublicados(dias, publicada) {
  const tope = numero(publicada)
  return dias.map(d => ({ ...d, n: d.n.filter(e => !e.v || numero(e.v) <= tope) })).filter(d => d.n.length)
}

export const DIAS = yaPublicados(leer('./actualizaciones.json').dias, leer('./descargas.json').tag_name)
