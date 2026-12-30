// Tu espacio de kywai Cloud abierto dentro de la app de escritorio 2.0 (Tauri): la app de este equipo se actualiza
// junto con el espacio, con un solo botón (17 dic 2026: «no quiero que se actualice aparte»).
//
// La página habla con la ventana navegando a una dirección que nunca existe y que la app corta
// (src-tauri/src/lib.rs, actualizar::HOST_APP): `/estado` pide cómo va la app (contesta llamando a
// window.__kywaiEstadoApp) y `/todo` la descarga, la instala en silencio y reabre kywai en tu espacio.
// Solo en la app que lo sabe hacer (marca window.__KYWAI_APP_ACTUALIZA__); en las anteriores sigue como antes.
import type { ClientUpdateState } from '@shared/types'
import { pedirOrdenNativa } from './ordenNativa'

const HOST = 'https://actualizar-app.invalid'
/** Una app que no contesta en este tiempo no lo sabe hacer: se toma como «no se pudo mirar». */
const ESPERA_MS = 17_000 // La consulta nativa espera hasta 14 s.

/** Lo que contesta la ventana (src-tauri/src/actualizar.rs, respuesta_pagina). */
export interface EstadoVentana {
  actual?: string
  configurado?: boolean
  errorConsulta?: boolean
  descarga?: { version?: string; estado?: string; recibido?: number; total?: number | null; error?: string | null } | null
}

type W = { __KYWAI_EN_APP__?: boolean; __KYWAI_APP_ACTUALIZA__?: boolean; __kywaiEstadoApp?: (e: EstadoVentana) => void }
const w = (typeof window !== 'undefined' ? window : {}) as W

/** true si esta página es tu espacio dentro de una app 2.0 que se actualiza junto con él. */
export function ventanaActualiza(): boolean {
  return w.__KYWAI_EN_APP__ === true && w.__KYWAI_APP_ACTUALIZA__ === true
}

/**
 * La app 2.0 numera sus versiones 2.N.M y el espacio 1.N.M (es el mismo código: kywai-2.yml cambia solo el primer
 * número). Para compararlas, la de la app se pasa a 1.N.M.
 */
export function comoVersionDelEspacio(v: string | null | undefined): string {
  return (v ?? '').trim().replace(/^v/i, '').replace(/^2\./, '1.')
}

/** Lo que dice la ventana, como lo entiende el resto de la interfaz (el mismo formato que el cliente de escritorio). */
export function estadoDesdeVentana(e: EstadoVentana): ClientUpdateState {
  const current = comoVersionDelEspacio(e.actual)
  if (e.errorConsulta) return { state: 'error', current }
  if (!e.configurado) return { state: 'unsupported', current }
  const d = e.descarga
  if (!d?.estado || !d.version) return { state: 'current', current }
  const latest = comoVersionDelEspacio(d.version)
  if (d.estado === 'descargando') {
    const progress = d.total ? Math.min(100, Math.round(((d.recibido ?? 0) / d.total) * 100)) : undefined
    return { state: 'available', current, latest, phase: 'downloading', progress, received: d.recibido ?? 0, ...(d.total ? { total: d.total } : {}) }
  }
  if (d.estado === 'lista' || d.estado === 'instalando') return { state: 'available', current, latest, phase: 'downloaded', progress: 100 }
  // Falló después de reintentar: se vuelve a intentar al pulsar.
  if (d.estado === 'error') return { state: 'available', current, latest, message: d.error || 'error' }
  return { state: 'available', current, latest }
}

function ir(ruta: string): void {
  pedirOrdenNativa(HOST + ruta)
}

/** Quien espera la respuesta de la ventana (si se pregunta dos veces seguidas, la misma respuesta vale para los dos). */
const esperando = new Set<(r: ClientUpdateState | null) => void>()

/** Pregunta a la ventana cómo va la app de este equipo. null si no contesta. */
export function mirarApp(): Promise<ClientUpdateState | null> {
  return new Promise((resolve) => {
    const fin = (r: ClientUpdateState | null): void => {
      if (!esperando.delete(fin)) return
      window.clearTimeout(timer)
      resolve(r)
    }
    const timer = window.setTimeout(() => fin(null), ESPERA_MS)
    esperando.add(fin)
    w.__kywaiEstadoApp = (e) => {
      const r = estadoDesdeVentana(e)
      for (const f of [...esperando]) f(r)
    }
    if (esperando.size === 1) ir('/estado')
  })
}

/** Descarga la versión nueva de la app, la instala y kywai se reabre sola en tu espacio. */
export async function actualizarApp(): Promise<string | void> {
  ir('/todo')
}
