// Tu espacio dentro de la app 2.0: seguir a la vista la descarga e instalación de la app de este equipo.
//
// «Actualizar ahora» solo se lo pedía a la ventana (appVentana.ts) y no enseñaba nada: con la descarga parada, el botón
// se quedaba en gris para siempre (26 dic 2026). Aquí se pregunta cómo va y se deja en el estado (`equipoInstalando`),
// que leen el diálogo de Actualizaciones y el aviso de la esquina. Sigue aunque se cierre el diálogo.
import type { ClientUpdateState, DescargaKywai2 } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { deviceUpdater } from './api'

export interface EquipoInstalando {
  descarga: DescargaKywai2
  /** descarga: la app dice que falló · parada: hace rato que no avanza ni dice nada (apps que no se dan cuenta solas). */
  fallo: 'descarga' | 'parada' | null
  /** Lleva un rato sin moverse: seguramente ya bajó y está guardando la versión de ahora. */
  quieta?: boolean
  /** Cuándo cambió algo por última vez. */
  cambio: number
}

const PREGUNTAR_MS = 2000
const QUIETA_MS = 10_000
/**
 * Las apps anteriores a la 2.463.2 no dicen que ya bajó y están guardando la versión de ahora (casi 2 min en el equipo de
 * El equipo): cerrar kywai entonces lo echa todo a perder, así que se espera de sobra antes de aconsejarlo.
 */
export const PARADA_MS = 8 * 60_000
/**
 * Las apps hasta la 2.496.0 copian entera la versión de ahora antes de instalar: de 2 a 5 min en el equipo del equipo. Pasado
 * esto, volver a pulsar repite la misma copia: la salida es el instalador de kywai.app.
 */
export const INSTALANDO_PARADA_MS = 10 * 60_000

export function empezando(version: string, ahora: number): EquipoInstalando {
  return { descarga: { version, state: 'available', received: 0 }, fallo: null, cambio: ahora }
}

/** Lo que se enseña después de una respuesta de la ventana (null: no contestó). */
export function siguienteInstalacion(antes: EquipoInstalando, r: ClientUpdateState | null, ahora: number): EquipoInstalando {
  let d = antes.descarga
  if (r?.state === 'available') {
    const version = r.latest ?? d.version
    if (r.message) return { descarga: { ...d, version, state: 'error', error: r.message }, fallo: 'descarga', cambio: ahora }
    const received = r.received ?? 0
    // Con todo bajado solo queda instalar: la app guarda antes una copia de la versión de ahora.
    if (r.phase === 'downloaded' || (r.phase === 'downloading' && !!r.total && received >= r.total)) d = { version, state: 'installing', received, total: r.total }
    else if (r.phase === 'downloading') d = { version, state: 'downloading', received, total: r.total, progress: r.progress }
    else d = { version, state: 'available', received: 0 }
  }
  const a = antes.descarga
  if (d.state !== a.state || d.received !== a.received || d.version !== a.version) return { descarga: d, fallo: null, cambio: ahora }
  const sinMoverse = ahora - antes.cambio
  if (d.state === 'installing') return sinMoverse >= INSTALANDO_PARADA_MS ? { ...antes, fallo: 'parada' } : antes
  return { ...antes, quieta: sinMoverse >= QUIETA_MS, fallo: sinMoverse >= PARADA_MS ? 'parada' : antes.fallo }
}

let reloj: number | undefined

export function dejarDeMirarInstalacion(): void {
  window.clearTimeout(reloj)
  reloj = undefined
}

/** Pide a la ventana que descargue e instale la app de este equipo y sigue cómo va. */
export async function instalarEnEsteEquipo(version: string): Promise<void> {
  const app = deviceUpdater()
  if (!app) return
  const ahora = useCowork.getState().equipoInstalando
  if (ahora && !ahora.fallo) return // ya está en marcha
  dejarDeMirarInstalacion()
  useCowork.setState({ equipoInstalando: empezando(version, Date.now()) })
  try {
    await app.installUpdate()
  } catch (e) {
    useCowork.setState({ equipoInstalando: null })
    throw e
  }
  const mirar = async (): Promise<void> => {
    const r = await app.checkUpdate().catch(() => null)
    const antes = useCowork.getState().equipoInstalando
    if (!antes || reloj === undefined) return
    const despues = siguienteInstalacion(antes, r, Date.now())
    useCowork.setState({ equipoInstalando: despues })
    // Parada se sigue mirando, por si vuelve a avanzar.
    if (despues.fallo === 'descarga') dejarDeMirarInstalacion()
    else reloj = window.setTimeout(() => void mirar(), PREGUNTAR_MS)
  }
  reloj = window.setTimeout(() => void mirar(), PREGUNTAR_MS)
}
