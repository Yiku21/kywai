// Acceso web (Tailscale): encenderlo y apagarlo, la clave de los móviles, el registro de accesos y abrir al iniciar
// sesión, sacado de index.ts tal cual (1.31.0).
import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { hostname } from 'node:os'
import type { WebAccessInfo, WebHttpsInfo } from '@shared/types'
import { plataforma } from './plataforma'
import { powerSaveBlocker } from './sistema'
import { getConfig } from './config'
import { startWebServer, stopWebServer, webAccessInfo } from './webServer'
import { DeviceRegistry } from './devices'
import { AccessLog } from './serverFiles'
import { ensureWebCert } from './selfCert'
import { mobileSigningKey } from './mobileAuth'
import { httpsInfo } from './tailscale'
import { allAgents } from './orchestrator'
import * as store from './projects'
import { abreAlIniciar } from './inicioSesion'

// ---------- Acceso web (Tailscale) ----------

let awakeId: number | null = null

/**
 * Clave de los móviles emparejados, en la carpeta de datos de la app (no cambia aunque cambie el espacio de trabajo).
 * Antes iba junto al certificado: si existe ahí, se copia, para que ningún móvil se desempareje.
 */
function mobileKeyFile(certDir: string): string {
  const file = join(plataforma().rutaDe('userData'), 'mobile-key')
  const legacy = join(certDir, 'mobile-key')
  if (!existsSync(file) && existsSync(legacy)) {
    try {
      copyFileSync(legacy, file)
    } catch (e) {
      console.error('[cowork] móvil: no se pudo copiar la clave', e)
      return legacy
    }
  }
  return file
}

let accessLogFile: AccessLog | null = null
/** Registro de lo que hacen los clientes con los archivos de este equipo. */
export function accessLog(): AccessLog {
  return (accessLogFile ??= new AccessLog(join(plataforma().rutaDe('userData'), 'access-log.jsonl')))
}

/** Carpetas de los proyectos: la interna de cada uno y la carpeta de trabajo que le diste. */
export function projectFolders(): string[] {
  return store.listProjects().flatMap((p) => [p.dir, p.workDir].filter((d): d is string => !!d))
}

let deviceRegistry: DeviceRegistry | null = null
/** Registro de móviles y clientes emparejados (en la carpeta de datos de la app, como la clave de los tokens). */
export function devices(): DeviceRegistry {
  return (deviceRegistry ??= new DeviceRegistry(join(plataforma().rutaDe('userData'), 'devices.json')))
}

/** Arranca o para el servidor web según la configuración; mientras está activo el equipo no suspende la app. */
export async function applyWebAccess(): Promise<WebAccessInfo> {
  const w = getConfig().webAccess
  if (w.enabled) {
    // Versión HTTPS propia (puerto siguiente): certificado para esas IPs y los nombres de este equipo.
    const name = hostname().replace(/.local$/i, '').toLowerCase()
    const names = ['localhost', name, name && `${name}.local`].filter(Boolean)
    const certDir = join(getConfig().workspaceRoot, 'web-cert')
    await startWebServer(w.port, w.token, (ips) => ensureWebCert(certDir, [...ips, ...names]), allAgents, mobileSigningKey(mobileKeyFile(certDir)), devices())
    if (awakeId === null) awakeId = powerSaveBlocker.start('prevent-app-suspension')
  } else {
    await stopWebServer()
    if (awakeId !== null) powerSaveBlocker.stop(awakeId)
    awakeId = null
  }
  return currentWebAccess()
}

export async function currentWebAccess(https?: WebHttpsInfo): Promise<WebAccessInfo> {
  const w = getConfig().webAccess
  return {
    ...webAccessInfo(w.enabled, w.port, w.token),
    restrictClients: w.restrictClients === true,
    openAtLogin: abreAlIniciar(),
    https: w.enabled ? (https ?? (await httpsInfo(w.port))) : undefined
  }
}
