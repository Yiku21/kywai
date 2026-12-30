import { useEffect, useMemo, useState } from 'react'
import { api, clientInfo, isClient, isEscritorio, isNubeEnLaApp, isWeb } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'

export type Role = 'server' | 'client' | 'cloud' | 'browser'

export interface Where {
  role: Role
  /** Equipo donde corre el motor (el servidor). */
  host: string
  /** Este equipo, si es distinto (cliente de escritorio). */
  device?: string
}

export const ROLE_TITLE: Record<Role, string> = { server: t('Este equipo es el servidor'), client: t('Cliente de escritorio'), cloud: 'kywai Cloud', browser: t('Navegador') }

/** Qué significa estar ahí: dónde corren los agentes y se guardan los proyectos. */
export function explainWhere(w: Where): string {
  if (w.role === 'client') {
    return t('Este equipo{device} está conectado a {host}: los agentes, los proyectos y los archivos están allí.', { device: w.device ? ` (${w.device})` : '', host: w.host || t('tu servidor') })
  }
  if (w.role === 'cloud') return t('Estás en kywai Cloud: los agentes, los proyectos y los archivos están en el servidor, no en este equipo.')
  if (w.role === 'browser') return t('Estás en el navegador: los agentes, los proyectos y los archivos están en {host}.', { host: w.host || t('el servidor') })
  return t('Aquí corren los agentes y se guardan los proyectos{host}.', { host: w.host ? ` (${w.host})` : '' })
}

/**
 * Dónde estás: la app instalada que hace de servidor, el cliente de escritorio conectado a otro, kywai Cloud o un navegador.
 * La ventana de kywai 2.0 (Tauri) carga la interfaz web, pero no es «Navegador»: o su núcleo corre en este equipo
 * (isEscritorio) o enseña tu espacio de la nube (isNubeEnLaApp).
 * El rol se marca en la raíz (data-role) y se dice en la primera fila del menú ⚙, con su color; ya no hay franja de
 * color en lo alto de la ventana (se veía como una línea morada suelta).
 */
export function useWhere(): Where | null {
  const [found, setWhere] = useState<Where | null>(null)
  // El nombre que le puso el usuario al ordenador manda sobre el de la red (en la nube, un id técnico) y se ve al
  // momento al cambiarlo, igual que en la tarjeta de abajo del menú lateral.
  const custom = useCowork((st) => (st.mode === 'live' ? st.config.serverName : undefined))
  const where = useMemo<Where | null>(() => (found && custom ? { ...found, host: custom } : found), [found, custom])

  useEffect(() => {
    if (!api) return
    let alive = true
    const role: Role = isNubeEnLaApp || location.hostname.endsWith('.nube.kywai.app') ? 'cloud' : !isWeb || isEscritorio ? 'server' : isClient ? 'client' : 'browser'
    void Promise.all([api.getHostInfo().catch(() => null), role === 'client' ? clientInfo() : Promise.resolve(null)]).then(([host, client]) => {
      if (!alive) return
      setWhere({ role, host: host?.name || client?.server || '', ...(client?.device ? { device: client.device } : {}) })
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const el = document.documentElement
    if (where) el.dataset.role = where.role
    return () => {
      delete el.dataset.role
    }
  }, [where])

  return where
}
