// Contestar permisos desde Slack y Telegram (idea de los buzones enlazados de OpenWorker, 7 dic 2026).
//
// Cuando un agente de una petición que llegó por Slack o Telegram pide permiso («Preguntarme antes»), el aviso de
// «Te necesita» también sale allí, con un número. Se contesta con «sí 3», «no 3» o «siempre 3» (si solo hay uno
// esperando, vale sin el número). Contestar allí o en kywai cierra el otro, como con cualquier aviso.
import type { InboxItem } from '@shared/types'
import { tr } from '@shared/i18n'

/** Avisos esperando a la vez como mucho (los más antiguos se olvidan). */
const KEEP = 50

export type ChatPermissionAnswer = 'perm-once' | 'perm-deny' | 'perm-always'

/** «sí 3», «no», «siempre 2», «permitir», «denegar»… null si no es una respuesta a un permiso. */
export function parsePermissionReply(text: string): { action: ChatPermissionAnswer; n?: number } | null {
  const m = /^\s*\/?(s[ií]|si|sim|oui|ok|vale|permitir|allow|yes|no|n[aã]o|non|denegar|deny|siempre|sempre|toujours|always)\s*#?(\d{1,4})?\s*[.!]?\s*$/i.exec(text ?? '')
  if (!m) return null
  const w = m[1].toLowerCase()
  const action: ChatPermissionAnswer = /^(no|n[aã]o|non|denegar|deny)$/.test(w) ? 'perm-deny' : /^(siempre|sempre|toujours|always)$/.test(w) ? 'perm-always' : 'perm-once'
  return { action, ...(m[2] ? { n: Number(m[2]) } : {}) }
}

/** El aviso, en texto para un chat. */
export function permissionPromptText(item: InboxItem, n: number): string {
  const always = item.actions.some((a) => a.id === 'perm-always' || a.id === 'perm-session')
  const detail = (item.detail ?? '').trim()
  return [
    `🔐 ${item.title}`,
    ...(detail ? [detail.length > 800 ? `${detail.slice(0, 799)}…` : detail] : []),
    '',
    always
      ? tr('Responde «sí {n}», «no {n}» o «siempre {n}».', { n })
      : tr('Responde «sí {n}» o «no {n}».', { n })
  ].join('\n')
}

/**
 * Lo que espera respuesta en un chat: cada aviso de permiso nuevo de sus peticiones recibe un número y se manda una vez.
 * `send` lo manda al chat; `answer` pulsa el botón del aviso (actInbox).
 */
export class PermissionRelay<Where> {
  private seq = 0
  private open = new Map<number, { inboxId: string; where: Where }>()
  private announced = new Set<string>()

  constructor(
    private send: (where: Where, text: string) => void | Promise<void>,
    private answer: (inboxId: string, actionId: string) => Promise<string | undefined>
  ) {}

  /** La lista de avisos abiertos cambió: anuncia los permisos nuevos de las peticiones que sabe dónde contestar. */
  onInbox(items: InboxItem[], whereOf: (runId: string) => Where | undefined): void {
    const openIds = new Set(items.map((i) => i.id))
    for (const [n, o] of this.open) if (!openIds.has(o.inboxId)) this.open.delete(n)
    for (const it of items) {
      if (it.kind !== 'permission' || it.resolvedAt || !it.runId || this.announced.has(it.id)) continue
      const where = whereOf(it.runId)
      if (where === undefined) continue
      this.announced.add(it.id)
      const n = ++this.seq
      this.open.set(n, { inboxId: it.id, where })
      while (this.open.size > KEEP) this.open.delete(this.open.keys().next().value as number)
      void this.send(where, permissionPromptText(it, n))
    }
    if (this.announced.size > KEEP * 4) this.announced = new Set([...this.announced].slice(-KEEP * 2))
  }

  /** ¿Hay alguno esperando en ese sitio? */
  waiting(match: (where: Where) => boolean): number {
    let n = 0
    for (const o of this.open.values()) if (match(o.where)) n++
    return n
  }

  /**
   * Un mensaje del chat: si es la respuesta a un permiso, la aplica y devuelve el texto para contestar; si no, null
   * (y el mensaje sigue su camino normal). `match` dice si un aviso es de ese mismo sitio (canal, hilo o chat).
   */
  async tryAnswer(text: string, match: (where: Where) => boolean): Promise<string | null> {
    const r = parsePermissionReply(text)
    if (!r) return null
    const here = [...this.open.entries()].filter(([, o]) => match(o.where))
    if (!here.length) return null
    const pick = r.n !== undefined ? here.find(([n]) => n === r.n) : here.length === 1 ? here[0] : undefined
    if (!pick) return r.n !== undefined ? tr('No hay ningún permiso esperando con el número {n}.', { n: r.n }) : tr('Hay varios permisos esperando: añade su número («sí 3»).')
    const [n, o] = pick
    const ids = r.action === 'perm-always' ? ['perm-always', 'perm-session'] : [r.action]
    let last: unknown
    for (const id of ids) {
      try {
        const msg = await this.answer(o.inboxId, id)
        this.open.delete(n)
        return msg || tr('Hecho.')
      } catch (e) {
        last = e
      }
    }
    // Un límite fijo no tiene «siempre»: sigue esperando un «sí» o un «no».
    if (r.action === 'perm-always') return tr('Esto solo se puede permitir una vez: responde «sí {n}» o «no {n}».', { n })
    this.open.delete(n)
    return (last as Error)?.message || tr('Ese aviso ya no espera respuesta.')
  }
}
