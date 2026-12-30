import { create } from 'zustand'
import { useCowork } from '@/store/cowork'
import { api } from './api'
import { playAlert } from './audio'

/**
 * El número de «Soporte» (solo administradores de kywai Cloud): tickets sin abrir y personas que han contestado por el
 * chat. Se mira solo mientras kywai esté conectado, y enseguida al cerrar la ventana de Soporte. Quien no es
 * administrador (o está fuera de kywai Cloud) no ve la pestaña ni vuelve a preguntar.
 */
export const SUPPORT_LOOK_EVERY = 20_000
export const SUPPORT_LOOK_HIDDEN_EVERY = 60_000

interface SupportAlertState {
  /** Es administrador: sale la pestaña «Soporte». */
  admin: boolean
  /** Lo que espera al equipo. */
  count: number
  /** Sube cuando llega algo nuevo: el número late. */
  bump: number
}

export const useSupportAlert = create<SupportAlertState>(() => ({ admin: false, count: 0, bump: 0 }))

let started = false

export function startSupportAlert(): () => void {
  if (started || !api?.supportState) return () => {}
  started = true
  let alive = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let first = true
  let busy = false

  const look = async () => {
    if (!alive || busy || useCowork.getState().mode !== 'live') return
    busy = true
    try {
      const st = await api!.supportState()
      if (!alive) return
      const before = useSupportAlert.getState()
      const arrived = !first && st.admin && st.pendientes > before.count
      first = false
      useSupportAlert.setState({ admin: st.admin, count: st.admin ? st.pendientes : 0, bump: arrived ? before.bump + 1 : before.bump })
      if (arrived && !document.hidden) playAlert('friendMessage')
    } catch {
      /* Sin conexión con Mi cuenta: se deja como estaba y se reintenta. */
    } finally {
      busy = false
    }
  }
  const loop = async () => {
    clearTimeout(timer)
    await look()
    if (alive) timer = setTimeout(() => void loop(), document.hidden ? SUPPORT_LOOK_HIDDEN_EVERY : SUPPORT_LOOK_EVERY)
  }
  void loop()
  const stopStore = useCowork.subscribe((st, prev) => {
    if ((st.supportOpen !== prev.supportOpen && !st.supportOpen) || (st.mode === 'live' && prev.mode !== 'live')) void loop()
  })
  const onVisible = () => !document.hidden && void loop()
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    alive = false
    started = false
    clearTimeout(timer)
    stopStore()
    document.removeEventListener('visibilitychange', onVisible)
  }
}
