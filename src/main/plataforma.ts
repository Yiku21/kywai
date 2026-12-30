// Una sola puerta sobre lo que el sistema provee (carpetas, versión, idioma, salir/reiniciar), hecha con sistema.ts.
// Las pruebas cambian la implementación con setPlataforma().
import { app } from './sistema'

/** Carpetas que pide al sistema (todas cubiertas por app.getPath). */
export type RutaNombre =
  | 'userData'
  | 'appData'
  | 'home'
  | 'temp'
  | 'downloads'
  | 'documents'
  | 'logs'
  | 'exe'

/** Lo que el núcleo necesita del sistema anfitrión. */
export interface Plataforma {
  /** Ruta absoluta de una carpeta del sistema. */
  rutaDe(nombre: RutaNombre): string
  /** Carpeta raíz de la aplicación (donde vive el código). */
  rutaApp(): string
  /** Número de versión de la app. */
  version(): string
  /** Idioma regional del sistema (p. ej. «es-ES»). */
  idioma(): string
  /** Sobrescribe una carpeta del sistema (dataDir.ts y las pruebas de pantalla). */
  setRuta(nombre: RutaNombre, ruta: string): void
  /** Salir. Sin código: cierre normal (before-quit); con código: salida inmediata. */
  salir(codigo?: number): void
  /** Reiniciar la app. */
  reiniciar(): void
}

/** La de siempre: delega todo en `app` (sistema.ts). */
export function plataformaSistema(): Plataforma {
  return {
    rutaDe: (nombre) => app.getPath(nombre),
    rutaApp: () => app.getAppPath(),
    version: () => app.getVersion(),
    setRuta: (nombre, ruta) => app.setPath(nombre, ruta),
    idioma: () => app.getLocale(),
    salir: (codigo) => {
      if (codigo === undefined) app.quit()
      else app.exit(codigo)
    },
    reiniciar: () => app.relaunch()
  }
}

let actual: Plataforma = plataformaSistema()

/** La plataforma activa. En pruebas se cambia con setPlataforma(). */
export function plataforma(): Plataforma {
  return actual
}

/** Cambia la plataforma activa (solo para pruebas). */
export function setPlataforma(p: Plataforma): void {
  actual = p
}
