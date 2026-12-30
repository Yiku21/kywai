// Repositorios de GitHub de un proyecto (29 dic 2026, pedido por el equipo): lo que comparten el motor
// (main/reposDeProyecto.ts) y la interfaz (ui/sidebar/ContextoProyecto.tsx).

export interface RepoDeProyecto {
  /** dueño/nombre en GitHub. */
  repo: string
  estado: 'trayendo' | 'listo' | 'error'
  error?: string
  /** Es la carpeta donde trabaja el equipo (el primero). Los demás van en repos/ dentro del proyecto. */
  principal?: boolean
  /** Carpeta de los que no son el principal, dentro de repos/. */
  carpeta?: string
}

/** Un repositorio de tu cuenta, para elegirlo. */
export interface RepoDeCuenta {
  repo: string
  privado: boolean
  descripcion: string
  /** Última subida (ms). */
  subido: number
}

export interface ReposDeCuenta {
  repos: RepoDeCuenta[]
  /** Falta el programa de GitHub o entrar en la cuenta. */
  problema?: 'programa' | 'cuenta'
}

export const MAX_REPOS = 10

/** «dueño/repo» o cualquier dirección de GitHub de ese repositorio → «dueño/repo»; null si no lo es. */
export function repoDeGitHub(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const x = valor.trim().replace(/[?#].*$/, '')
  const camino = x.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '')
  const partes = camino.split('/').filter(Boolean)
  // Una dirección puede apuntar dentro del repositorio («…/tree/main/src»); un nombre suelto, no.
  if (partes.length < 2 || (camino === x && partes.length > 2)) return null
  const [dueno, nombre] = [partes[0], partes[1].replace(/\.git$/i, '')]
  return /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(dueno) && /^[\w.-]{1,100}$/.test(nombre) && !/^\.+$/.test(nombre) ? `${dueno}/${nombre}` : null
}

export const mismoRepo = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
