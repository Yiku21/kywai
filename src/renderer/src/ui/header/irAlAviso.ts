import type { InboxItem } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { useComposer } from '../left/composerStore'
import { openInHistory } from '../sidebar/openHit'
import { setRemolinoVista } from '../space/RemolinoPortada'

/** Lo que hace falta de un aviso para ir a su chat. */
export type DestinoDeAviso = Pick<InboxItem, 'projectId' | 'conversationId' | 'messageId'>

/**
 * Lleva al chat de un aviso de «Te necesita»: abre su conversación (sin ella, el proyecto), baja al mensaje si lo tiene
 * y deja el chat a la vista, estés donde estés (Inicio, Calendario, kywai Colab, el espacio a toda página…). Falla si la
 * conversación ya no existe. `cita` empieza tu respuesta en el cuadro de escribir, sin tocar lo que ya hubiera.
 */
export async function irAlChatDelAviso(a: DestinoDeAviso, cita = ''): Promise<void> {
  if (!a.projectId) return
  await openInHistory({ kind: 'conversation', projectId: a.projectId, conversationId: a.conversationId, messageId: a.messageId })
  const st = useCowork.getState()
  useCowork.setState({ friendsOpen: false, liveOpen: false, pizarrasOpen: false, pizarraActiva: null })
  if (st.spaceExpanded) st.setSpaceExpanded(false)
  if (st.mobileView !== 'chat') st.setMobileView('chat')
  setRemolinoVista('chats')
  if (!cita) return
  const c = useComposer.getState()
  if (!c.text.includes(cita.trim())) c.setText(c.text.trim() ? `${c.text.trimEnd()}\n\n${cita}` : cita)
  c.requestFocus()
}
