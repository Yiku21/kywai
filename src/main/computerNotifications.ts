// «ordenador_avisos»: leer, descartar y pulsar los botones de los avisos del sistema (Centro de notificaciones en Mac,
// Centro de actividades en Windows, GNOME en Linux) con el motor agent-desktop (agentDesktop.ts). Idea del vídeo de
// gitrepo.es sobre agent-desktop (1.30.55).
import { callAd, runAdHeaded, type AdEnvelope } from './agentDesktop'
import { errorText } from './computerElements'

export const NOTIFY_TOOL_NAME = 'ordenador_avisos'
export const NOTIFY_ACTIONS = ['list_notifications', 'dismiss_notification', 'notification_action'] as const
export type NotifyAction = (typeof NOTIFY_ACTIONS)[number]
export const isNotifyAction = (a: unknown): a is NotifyAction => typeof a === 'string' && (NOTIFY_ACTIONS as readonly string[]).includes(a)

export const NOTIFY_TOOL = {
  name: NOTIFY_TOOL_NAME,
  description: [
    'Los avisos del sistema del ordenador del usuario (notificaciones de Slack, correo, calendario…): leerlos, descartarlos o pulsar uno de sus botones («Responder», «Abrir», «Marcar como leído»).',
    'Acciones: list_notifications ({app?, text?, limit?}: lista con su número, app, título, texto y botones); dismiss_notification ({index, expected_app o expected_title}); notification_action ({index, action: "nombre del botón", expected_app o expected_title}).',
    'Pasa siempre expected_app y expected_title con lo que viste en la lista (al menos uno): si el aviso de ese número ya no es el mismo, no se toca. Mira la lista justo antes. Para contestar un mensaje, mejor abre su programa.'
  ].join('\n'),
  inputSchema: {
    type: 'object',
    properties: {
      accion: { type: 'string', enum: [...NOTIFY_ACTIONS] },
      args: { type: 'object', additionalProperties: true },
      motivo: { type: 'string', description: 'Para qué, en una frase (lo ve el usuario).' },
      equipo: { type: 'string', description: 'Solo en kywai cloud con varios equipos: en cuál hacerlo, cuando el usuario lo nombra.' }
    },
    required: ['accion', 'motivo'],
    additionalProperties: false
  }
}

const clip = (t: unknown, n: number): string => {
  const s = typeof t === 'string' ? t.replace(/\s+/g, ' ').trim() : ''
  return s.length > n ? `${s.slice(0, n)}…` : s
}

/** Cómo se le cuenta al usuario (permiso y ventanita en vivo). */
export function notifyLabel(accion: string, a: Record<string, unknown>): string {
  const who = clip(a.expected_title, 60) || clip(a.expected_app, 40) || `el aviso ${String(a.index ?? '?')}`
  if (accion === 'dismiss_notification') return `Descartar el aviso «${who}»`
  if (accion === 'notification_action') return `Pulsar «${clip(a.action, 40)}» en el aviso «${who}»`
  return 'Mirar tus avisos'
}

/** La lista de avisos en líneas cortas. */
export function renderNotifications(data: Record<string, unknown>): string {
  const list = Array.isArray(data.notifications) ? (data.notifications as Record<string, unknown>[]) : Array.isArray(data.items) ? (data.items as Record<string, unknown>[]) : null
  if (!list) return JSON.stringify(data).slice(0, 20_000)
  if (!list.length) return 'No hay avisos.'
  return list
    .slice(0, 50)
    .map((n, i) => {
      const actions = Array.isArray(n.actions) ? n.actions.map((x) => (typeof x === 'string' ? x : clip((x as Record<string, unknown>)?.name, 30))).filter(Boolean) : []
      return `${String(n.index ?? i + 1)}. ${clip(n.app ?? n.app_name, 40)} · «${clip(n.title, 100)}»${n.body ? ` · ${clip(n.body, 200)}` : ''}${actions.length ? ` · botones: ${actions.join(', ')}` : ''}`
    })
    .join('\n')
}

/** Los argumentos de línea de órdenes para repetirlo con --headed. */
function cliArgs(accion: NotifyAction, a: Record<string, unknown>): string[] {
  const id = [...(typeof a.expected_app === 'string' ? ['--expected-app', a.expected_app] : []), ...(typeof a.expected_title === 'string' ? ['--expected-title', a.expected_title] : [])]
  if (accion === 'list_notifications')
    return ['list-notifications', ...(typeof a.app === 'string' ? ['--app', a.app] : []), ...(typeof a.text === 'string' ? ['--text', a.text] : []), ...(Number.isInteger(a.limit) ? ['--limit', String(a.limit)] : [])]
  if (accion === 'dismiss_notification') return ['dismiss-notification', String(a.index), ...id]
  return ['notification-action', String(a.index), String(a.action), ...id]
}

/** Hace la acción en ESTE equipo (los permisos de kywai ya se pidieron). */
export async function runNotifications(accion: string, a: Record<string, unknown>): Promise<string> {
  if (!isNotifyAction(accion)) throw new Error(`Acción no válida: ${accion || '(vacía)'}. Usa una de: ${NOTIFY_ACTIONS.join(', ')}`)
  if (accion !== 'list_notifications') {
    if (!Number.isInteger(a.index) || (a.index as number) < 1) throw new Error('Falta «index»: el número del aviso en list_notifications')
    if (typeof a.expected_app !== 'string' && typeof a.expected_title !== 'string') throw new Error('Pasa expected_app o expected_title con lo que viste en list_notifications, para no tocar otro aviso')
    if (accion === 'notification_action' && !clip(a.action, 80)) throw new Error('Falta «action»: el nombre del botón del aviso')
  }
  let env: AdEnvelope = await callAd(accion, a)
  // Donde el sistema no deja abrir el panel de avisos por dentro (Windows con el Centro de actividades cerrado, Linux),
  // se abre como lo haría una persona: un momento en primer plano, y el motor lo vuelve a dejar como estaba.
  if (!env.ok && env.error?.code === 'POLICY_DENIED') env = await runAdHeaded(cliArgs(accion, a))
  if (!env.ok) throw new Error(errorText(env))
  if (accion === 'list_notifications') return renderNotifications(env.data ?? {})
  return accion === 'dismiss_notification' ? 'Aviso descartado.' : `Pulsado «${clip(a.action, 40)}».`
}
