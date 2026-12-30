import { protectedDataPaths } from './frontera'

// «Aislar los comandos de los agentes» (Ajustes → Agentes; idea de la caja de arena de OpenWorker, 7 dic 2026).
//
// En vez de una caja propia, kywai enciende la que ya trae cada programa, que es la que mejor conoce sus herramientas:
//  - Claude Code: su caja de arena («sandbox» en los ajustes que kywai le pasa con --settings). Los comandos solo
//    escriben en la carpeta del proyecto y en su carpeta temporal, no leen las llaves (~/.ssh, ~/.aws, ~/.gnupg…) y
//    salen a internet por su proxy. Funciona en macOS (Seatbelt) y Linux/WSL2 (bubblewrap); en Windows Claude Code
//    no la tiene y trabaja como siempre.
//  - Codex: con «Acceso completo», en vez de «danger-full-access» trabaja en «workspace-write» con internet: puede
//    instalar y descargar, pero solo escribe en la carpeta del proyecto.
// Los demás agentes (Gemini, Hermes, modelos locales) trabajan como siempre: su caja necesita Docker o no existe.
// Apagado de fábrica desde el 24 dic 2026 (el equipo): con la caja, los agentes no podían instalar un programa ni conectar una
// cuenta (AWS) aunque su encargo dijera «acceso completo». Quien la quiera la enciende en Ajustes.
// La carpeta de datos de kywai (las claves) queda fuera con la caja o sin ella: ver frontera.ts.
let on = false

const USER_KEYS = ['~/.ssh', '~/.aws', '~/.gnupg', '~/.config/gh', '~/.netrc', '~/.npmrc', '~/.pypirc', '~/.docker/config.json', '~/.kube']

/** La app lo pone al arrancar y cada vez que cambia en Ajustes. */
export function setIsolateCommands(value: boolean): void {
  on = value
}

export function isolateCommands(): boolean {
  // kywai Cloud: el espacio del usuario ya es un contenedor aislado y los agentes tienen todos los permisos dentro
  // (14 dic 2026). Además, la caja de arena de Codex/Claude (bwrap) no puede arrancar dentro del contenedor.
  return on && process.env.KYWAI_CLOUD !== '1'
}

/** Lo que se añade a los ajustes de Claude Code para encender su caja de arena. */
export function claudeSandboxSettings(dataPaths: string[] = protectedDataPaths()): Record<string, unknown> {
  return {
    sandbox: {
      enabled: true,
      // Las llaves del usuario y las de kywai (su carpeta de datos: frontera.ts).
      filesystem: { denyRead: [...USER_KEYS, ...dataPaths] }
    }
  }
}
