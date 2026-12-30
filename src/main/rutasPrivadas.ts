// Lo que kywai nunca enseña de este equipo, aunque quien lo pida sea un cliente tuyo: su carpeta de datos (llaves,
// claves de los agentes, secretos, sesiones, copias de seguridad…), la configuración con el código de acceso y lo que
// deja a medias una mudanza. Vale para el explorador de archivos (/api/fs), los adjuntos y los archivos de un proyecto.
//
// Es la carpeta de datos ENTERA y no una lista de archivos: así un archivo nuevo con claves queda protegido sin acordarse
// de apuntarlo. La excepción es «workspace», que en la app instalada vive dentro y es donde están tus proyectos.
import { lstatSync, realpathSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { CONFIG_PRIVADA } from './agents/frontera'
import { isInside, withinAny } from './serverFiles'

/** La carpeta de datos, por su ruta y por la real (puede llegarse a ella por un enlace). */
let datos: string[] = []
/** Dentro de la carpeta de datos, lo que sí es tuyo: las carpetas de proyectos. */
let proyectos: string[] = []
/** Lo privado que está fuera de la carpeta de datos o dentro de la de proyectos. */
let sueltas: string[] = []

/**
 * La ruta real de `abs`, siguiendo los enlaces. Si aún no existe (un archivo que se va a crear), la de la carpeta más
 * cercana que sí existe, con el resto detrás. null si pasa por un enlace que no lleva a ningún sitio.
 */
export function rutaReal(abs: string): string | null {
  const resto: string[] = []
  let p = abs
  for (;;) {
    try {
      // `native`: en Windows también deshace los nombres cortos (ARCHIV~1), que serían otra forma de nombrar lo mismo.
      return join(realpathSync.native(p), ...resto)
    } catch {
      try {
        if (lstatSync(p).isSymbolicLink()) return null
      } catch {
        // no existe: se mira la carpeta de encima
      }
      const arriba = dirname(p)
      if (arriba === p) return abs
      resto.unshift(basename(p))
      p = arriba
    }
  }
}

const conReal = (rutas: string[]): string[] => [...new Set(rutas.flatMap((r) => [r, rutaReal(r) ?? r]))]

/** La app lo pone al arrancar. `workspaces`: la carpeta de config.json y la de los proyectos (suelen ser la misma). */
export function setRutasPrivadas(input: { data: string; workspaces: string[]; otras?: string[] } | null): void {
  datos = input ? conReal([input.data]) : []
  const ws = input ? conReal(input.workspaces) : []
  // Solo cuenta como excepción la que está dentro: si alguien puso la de proyectos por encima, los datos siguen cerrados.
  proyectos = ws.filter((w) => datos.some((d) => isInside(w, d) && !isInside(d, w)))
  sueltas = input ? [...ws.flatMap((w) => CONFIG_PRIVADA.map((n) => join(w, n))), ...conReal(input.otras ?? [])] : []
}

/** ¿Es privada, mirando solo la ruta escrita? Para recorrer carpetas de las que ya se sabe la ruta real. */
export function esPrivadaEscrita(abs: string): boolean {
  if (!datos.length) return false
  if (withinAny(abs, sueltas)) return true
  // Windows: «config.json::$DATA» es el mismo archivo con otro nombre.
  if (process.platform === 'win32' && abs.indexOf(':', 2) !== -1) return true
  // La propia carpeta de datos no: por ella se llega a la de proyectos y solo enseña nombres.
  return datos.some((d) => isInside(abs, d) && !isInside(d, abs)) && !withinAny(abs, proyectos)
}

/** ¿Es privada, por su ruta escrita o por adónde lleva de verdad? Un enlace roto también cuenta como privado. */
export function esPrivada(abs: string): boolean {
  if (!datos.length) return false
  if (esPrivadaEscrita(abs)) return true
  const real = rutaReal(abs)
  return real === null || esPrivadaEscrita(real)
}

/** ¿Hay algo privado dentro? Mandar esa carpeta a la papelera se lo llevaría. */
export function contienePrivadas(abs: string): boolean {
  const real = rutaReal(abs) ?? abs
  return [...datos, ...sueltas].some((p) => isInside(p, abs) || isInside(p, real))
}

/** Al recorrer `raiz` (sin seguir enlaces), si lo que hay en `abs` es privado aunque se llegara a `raiz` por un enlace. */
export function privadaAlRecorrer(raiz: string): (abs: string) => boolean {
  const real = rutaReal(raiz) ?? raiz
  return (abs) => esPrivadaEscrita(abs) || esPrivadaEscrita(join(real, relative(raiz, abs)))
}
