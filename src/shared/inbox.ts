// Lo común de los avisos de la bandeja para el motor y la interfaz: cuáles esperan algo de ti y cómo se leen en el
// idioma de cada app.
import type { InboxItem, InboxKind } from './types'

/**
 * La X de un aviso (POST /inbox/{id}/hide en la API móvil, actInbox(id, 'hide') en las apps): lo descarta para siempre
 * sin tocar la tarea. No es un botón del aviso: vale para todos.
 */
export const INBOX_HIDE = 'hide'

/** Los avisos que no esperan nada de ti: van a Resultados (como «nuevo») y no cuentan en «Te necesita». */
export const INBOX_INFO_KINDS: readonly InboxKind[] = ['done']

/** ¿Este aviso espera algo de ti (sale en «Te necesita»)? */
export function needsYou(item: { kind: InboxKind }): boolean {
  return !INBOX_INFO_KINDS.includes(item.kind)
}

/** Recuperar del historial una tarea en pausa archivada (actInbox(id, 'restore'); vale también por la API móvil). */
export const INBOX_RESTORE = 'restore'

/**
 * Lo que sale en «Te necesita». El número de la campanita, el de la barra de estado, la píldora de arriba y la lista
 * salen todos de aquí: así no pueden decir cosas distintas.
 */
export function avisosPendientes(items: readonly InboxItem[]): InboxItem[] {
  return items.filter((i) => needsYou(i) && !i.resolvedAt && !i.dismissedAt)
}

/** Lo que solo informa caduca a las 48 h; una tarea en pausa se archiva a los 7 días. */
export const AVISO_INFORMATIVO_MS = 48 * 3_600_000
export const AVISO_EN_PAUSA_MS = 7 * 24 * 3_600_000
/** Avisos que solo cuentan algo (una grabación lista, un recordatorio, un mensaje, un cambio en una web): nadie espera tu respuesta. */
const INFORMATIVOS: readonly InboxKind[] = ['message', 'reminder', 'watch']
/** Cómo quedó una tarea que ya no está trabajando: de estos, solo vale el último de cada tarea. */
const FINALES_DE_TAREA: readonly InboxKind[] = ['failed', 'blocked', 'verify-failed', 'conflict']

/** ¿Es una petición en pausa (también la que paró su tope de gasto)? */
export function enPausa(i: Pick<InboxItem, 'kind' | 'key'>): boolean {
  return i.kind === 'paused' || (i.kind === 'budget' && !!i.key?.startsWith('paused:'))
}

/** Desde cuándo cuenta un aviso: cuando salió o, si lo recuperaste del historial, desde entonces. */
export const avisoDesde = (i: Pick<InboxItem, 'createdAt' | 'restoredAt'>): number => Math.max(i.createdAt, i.restoredAt ?? 0)

/** ¿Lleva ya demasiado tiempo? Lo que espera una decisión (un plan, un permiso, una pregunta) no caduca. */
export function avisoCaducado(i: InboxItem, now: number): boolean {
  if (enPausa(i)) return now - avisoDesde(i) >= AVISO_EN_PAUSA_MS
  return INFORMATIVOS.includes(i.kind) && now - avisoDesde(i) >= AVISO_INFORMATIVO_MS
}

/**
 * De dónde viene un aviso: dos con un origen común son el mismo y solo queda el más reciente. Puede tener varios (una
 * pausa: su conversación y su texto). Los permisos, las claves y «te necesito un momento» no tienen: cada uno tiene a
 * un agente parado esperando esa respuesta, y juntarlos lo dejaría colgado.
 */
export function origenesDeAviso(i: InboxItem): string[] {
  const p = i.projectId ?? ''
  if (enPausa(i))
    return [`titulo:${p}:${i.texts?.es?.title ?? i.title}`, ...(i.runId ? [`peticion:${i.runId}`] : []), ...(i.conversationId ? [`conversacion:${p}:${i.conversationId}`] : [])]
  if (i.taskId && FINALES_DE_TAREA.includes(i.kind) && !i.key?.startsWith('te-necesito:')) return [`tarea:${i.taskId}`]
  return []
}

/** «Lo contesto en el chat»: además de cerrar el aviso, el botón te lleva a la conversación de la pregunta. */
export function contestaEnElChat(item: Pick<InboxItem, 'kind' | 'projectId' | 'runId'>, actionId: string): boolean {
  // Con petición: la pregunta de una rutina («Que siga observando») también se cierra con «dismiss», pero no lleva a ningún chat.
  return item.kind === 'question' && actionId === 'dismiss' && !!item.projectId && !!item.runId
}

/**
 * Con qué empieza tu respuesta en el cuadro de escribir: la pregunta citada, si la hizo un agente mientras trabajaba y
 * por eso no está escrita en el chat. Si está en el chat (una tarjeta), nada: se contesta allí.
 */
export function citaDePregunta(item: Pick<InboxItem, 'messageId' | 'detail'>): string {
  const q = item.messageId ? '' : (item.detail?.trim() ?? '')
  return q ? `${q.split('\n').map((l) => `> ${l}`).join('\n')}\n\n` : ''
}

/** La sección donde se ve lo que cuenta un aviso informativo: al abrirla, el aviso ya está visto. */
export function seccionDeAviso(i: Pick<InboxItem, 'key'>): 'grabaciones' | 'afondo' | 'calendario' | 'codigo' | undefined {
  const k = i.key ?? ''
  if (k.startsWith('grabacion:')) return 'grabaciones'
  if (k.startsWith('afondo:')) return 'afondo'
  if (k.startsWith('recordatorio-')) return 'calendario'
  if (k.startsWith('piloto-pr:')) return 'codigo'
  return undefined
}

/** El aviso en el idioma de quien lo lee (si el motor lo dejó escrito en ese idioma; si no, como venga). */
export function localizeInbox(item: InboxItem, lang: string): InboxItem {
  const tx = item.texts?.[lang]
  if (!tx) return item
  return {
    ...item,
    title: tx.title || item.title,
    ...(tx.detail != null ? { detail: tx.detail } : {}),
    actions: item.actions.map((a) => {
      const label = tx.actions?.[a.id]
      const placeholder = tx.placeholders?.[a.id]
      if (!label && !placeholder) return a
      return { ...a, ...(label ? { label } : {}), ...(placeholder && a.reply ? { reply: { ...a.reply, placeholder } } : {}) }
    })
  }
}
