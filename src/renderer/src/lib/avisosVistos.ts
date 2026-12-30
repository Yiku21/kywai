import { useEffect } from 'react'
import type { InboxItem } from '@shared/types'
import { avisosPendientes, seccionDeAviso } from '@shared/inbox'
import { useCowork } from '@/store/cowork'
import { api } from './api'

/** Los avisos que ya se están viendo con esta sección abierta («Grabación lista» en Grabaciones…). */
export function avisosDeSeccion(inbox: readonly InboxItem[], seccion: string | undefined): InboxItem[] {
  return seccion ? avisosPendientes(inbox).filter((i) => seccionDeAviso(i) === seccion) : []
}

/**
 * Abrir una sección da por vistos sus avisos informativos en todas las apps. También los que llegan con ella abierta,
 * pero solo si la ventana está a la vista: con kywai detrás de otra cosa, el aviso espera a que vuelvas.
 */
export function useAvisosVistos(seccion: string | undefined): void {
  const inbox = useCowork((st) => st.inbox)
  const live = useCowork((st) => st.mode === 'live')
  useEffect(() => {
    const vistos = avisosDeSeccion(inbox, seccion)
    if (!live || !vistos.length) return
    const marcar = (): void => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', marcar)
      for (const { id } of vistos)
        api?.actInbox(id, 'dismiss').then(
          () => useCowork.setState((st) => ({ inbox: st.inbox.filter((i) => i.id !== id) })),
          () => undefined
        )
    }
    document.addEventListener('visibilitychange', marcar)
    marcar()
    return () => document.removeEventListener('visibilitychange', marcar)
  }, [inbox, seccion, live])
}
