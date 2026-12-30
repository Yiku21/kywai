// El núcleo siempre corre sin pantalla propia: la interfaz se usa desde la ventana de Tauri, el navegador o el móvil, por
// el acceso web. Se arranca con KYWAI_HEADLESS=1 o con el argumento --headless.
import { isIPv4 } from 'node:net'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

type Env = Record<string, string | undefined>

/** ¿Arranca sin ventana? */
export function isHeadless(env: Env = process.env, argv: readonly string[] = process.argv): boolean {
  const v = (env.KYWAI_HEADLESS ?? '').trim().toLowerCase()
  return v === '1' || v === 'true' || argv.includes('--headless')
}

/**
 * Dirección extra en la que escucha el acceso web (KYWAI_BIND). Sin ella solo escucha en este equipo y en Tailscale,
 * como siempre. En un contenedor hace falta «0.0.0.0» para que el proxy de fuera llegue; lo que no sea una IPv4 se ignora.
 */
export function bindHost(env: Env = process.env): string | null {
  const v = (env.KYWAI_BIND ?? '').trim()
  return isIPv4(v) ? v : null
}

/**
 * Puerto que pide quien arranca el núcleo (KYWAI_PUERTO): la ventana de Tauri elige uno libre para no chocar con el
 * acceso web de otro kywai abierto en el mismo equipo. Sin él (o si no es un puerto válido), el de los ajustes.
 */
export function puertoPedido(env: Env = process.env): number | null {
  const n = Number((env.KYWAI_PUERTO ?? '').trim())
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : null
}

/** Nombre del archivo (en la carpeta de datos) donde el modo sin pantalla deja el código de acceso del servidor. */
export const ACCESS_FILE = 'acceso-servidor.txt'

/**
 * Guarda el código de acceso en un archivo que solo lee el dueño del proceso: sin ventana no hay otro sitio donde
 * verlo la primera vez. Nunca se escribe en el registro (los registros de un contenedor los lee más gente).
 */
export function writeAccessFile(file: string, token: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, `${token}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, file)
}

/** Lo mínimo de `process` que hace falta para oír la señal de parar. */
interface OyeSenales {
  once(senal: 'SIGTERM' | 'SIGINT', fn: () => void): unknown
}

/**
 * Parar el contenedor (o Ctrl+C) manda SIGTERM. Node se muere en el acto,
 * sin guardar lo que queda en memoria. Con esto el cierre es el de siempre (`before-quit`), una sola vez.
 */
export function cerrarConSenal(salir: () => void, proceso: OyeSenales = process): void {
  let saliendo = false
  const cerrar = (): void => {
    if (saliendo) return
    saliendo = true
    salir()
  }
  proceso.once('SIGTERM', cerrar)
  proceso.once('SIGINT', cerrar)
}
