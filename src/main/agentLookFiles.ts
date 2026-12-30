// Dónde están las imágenes y el modelo de «Crea tu agente» (agentLook.ts) y cuáles se pueden servir.
import { plataforma } from './plataforma'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { isLookFile, LOOK_PREVIOUS_DIR } from '@shared/agentLook'
import { getConfig } from './config'

/** Carpeta de las imágenes de «Crea tu agente» de un agente. */
export function lookDir(agentId: string): string {
  return join(plataforma().rutaDe('userData'), 'aspecto-agentes', agentId.replace(/[^a-zA-Z0-9_-]/g, '_'))
}

/** Ruta en disco de «/<agente>/<archivo>» (o «/<agente>/anteriores/<versión>/<archivo>», un diseño anterior), o null
 * si no es válida o no existe. */
export function lookFilePath(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean).map((x) => decodeURIComponent(x))
  const [agentId] = parts
  const old = parts.length === 4 && parts[1] === LOOK_PREVIOUS_DIR && /^\d{1,16}$/.test(parts[2])
  if (!agentId || (parts.length !== 2 && !old)) return null
  const name = parts[parts.length - 1]
  if (!isLookFile(name) || !getConfig().agents.some((a) => a.id === agentId)) return null
  const abs = old ? join(`${lookDir(agentId)}.${LOOK_PREVIOUS_DIR}`, parts[2], name) : join(lookDir(agentId), name)
  return existsSync(abs) ? abs : null
}
