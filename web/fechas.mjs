// Fecha propia de cada página para el lastmod del mapa del sitio (auditoría SEO de heycatch, a_cadence, 1 dic 2026).
// Antes todas las páginas llevaban la fecha del último cambio de CUALQUIER archivo de web/: un solo arreglo (o cada
// versión nueva) re-fechaba las 104 páginas a la vez y la auditoría lo leía como «104 publicaciones en una semana».
// Ahora cada página guarda la huella de su contenido (solo <main>, sin menú ni pie) y la fecha en que esa huella cambió;
// una página que no ha cambiado conserva su fecha. El manifiesto es web/fechas-paginas.json: lo actualiza solo el flujo
// «Publicar web» (build.mjs --fechas) y lo sube a master; sin manifiesto o con una página cambiada y sin actualizar,
// build.mjs vuelve a la fecha de git de siempre, así que nunca se inventa una fecha.
import { createHash } from 'node:crypto'

/** Huella del contenido de una página: solo <main> (el menú y el pie cambian en todas a la vez) y sin los ?v=… de caché. */
export function huellaPagina(html) {
  const principal = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html
  return createHash('sha1').update(principal.replace(/\?v=[0-9a-f]+/g, '')).digest('hex').slice(0, 10)
}

/**
 * paginas: [[clave, html]]; previo: {clave: {h, f}}; hoy: 'AAAA-MM-DD'; actualizar: true en el flujo de publicación.
 * Devuelve { fechas: {clave: fecha|undefined}, manifiesto } (solo se renueva una fecha si actualizar es true).
 */
export function fechasDePaginas(paginas, previo, hoy, actualizar) {
  const fechas = {}, manifiesto = {}
  for (const [clave, html] of paginas) {
    const h = huellaPagina(html), antes = previo[clave]
    if (antes && antes.h === h) { fechas[clave] = antes.f; manifiesto[clave] = antes }
    else if (actualizar) { fechas[clave] = hoy; manifiesto[clave] = { h, f: hoy } }
    else if (antes) manifiesto[clave] = antes
  }
  return { fechas, manifiesto }
}
