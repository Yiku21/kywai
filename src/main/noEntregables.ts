// Qué carpetas de un proyecto nunca son entregables. Sin disco ni red: recibe rutas y decide.
//
// Un `git checkout`, `merge` o `pull` en un clon reescribe cientos de archivos y, si se contaran como «nuevos»,
// llenarían Resultados, Entregables y la vista previa de avances con archivos que ninguna tarea pidió.

/** En la raíz de cualquier carpeta de trabajo: lo que genera el mapa del código (graphify), nunca un entregable. */
const RAIZ_GENERADA = new Set(['graphify-out'])

/** Solo en la carpeta interna de un proyecto de kywai: los clones y worktrees que usan los agentes. */
const RAIZ_DE_REPOS = new Set(['repos'])

/** ¿Es una carpeta de la raíz que no se recorre? (`enCarpetaDelProyecto`: la que tiene project.json.) */
export function esRaizNoEntregable(nombre: string, enCarpetaDelProyecto: boolean): boolean {
  return RAIZ_GENERADA.has(nombre) || (enCarpetaDelProyecto && RAIZ_DE_REPOS.has(nombre))
}

/** ¿Está esta ruta (relativa a la carpeta interna del proyecto) dentro de una carpeta que no es de entregables? */
export function esRutaNoEntregable(relPath: string, enCarpetaDelProyecto: boolean): boolean {
  const primero = relPath.split('/')[0]
  return relPath.includes('/') && esRaizNoEntregable(primero, enCarpetaDelProyecto)
}

/**
 * ¿Está el archivo dentro de un repositorio git anidado (un clon o worktree por debajo de la raíz)? La raíz no cuenta:
 * un proyecto que trabaja en su propio repo no deja de tener entregables. `tieneGit` dice si una carpeta (ruta
 * relativa a la raíz) tiene `.git`: en un worktree es un archivo, no una carpeta.
 */
export function dentroDeRepoAnidado(relPath: string, tieneGit: (dirRel: string) => boolean): boolean {
  const partes = relPath.split('/')
  for (let i = 1; i < partes.length; i++) if (tieneGit(partes.slice(0, i).join('/'))) return true
  return false
}
