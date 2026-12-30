import { create } from 'zustand'
import type { ChatReplyRef } from '@shared/types'
import type { ComposerDeliverable } from './composerStore'

// Borradores por chat: lo que escribiste sin enviar se queda en su conversación. Al cambiar de chat no se arrastra al
// nuevo, al volver sigue ahí (también tras cerrar kywai) y la barra lateral marca con un lápiz el chat que lo tiene.

export interface ChatDraft {
  text: string
  files: string[]
  deliverables: ComposerDeliverable[]
  replyTo: ChatReplyRef | null
  /** Cuándo se tocó por última vez (para quedarse con los más recientes si hay demasiados). */
  at: number
}

/** Dónde se guardan en el equipo o el navegador (compartido con el chat de al lado y las ventanas sueltas). */
export const DRAFTS_KEY = 'kywai.borradores'
const MAX_DRAFTS = 200
const MAX_TEXT = 20_000

/** Clave del borrador de un chat; null si aún no hay conversación (no se guarda nada). */
export function draftKey(projectId?: string | null, conversationId?: string | null): string | null {
  return projectId && conversationId ? `${projectId}:${conversationId}` : null
}

export function isEmptyDraft(d: Pick<ChatDraft, 'text' | 'files' | 'deliverables' | 'replyTo'> | undefined | null): boolean {
  return !d || (!d.text.trim() && !d.files.length && !d.deliverables.length && !d.replyTo)
}

function clean(raw: unknown): ChatDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<ChatDraft>
  const d: ChatDraft = {
    text: typeof r.text === 'string' ? r.text.slice(0, MAX_TEXT) : '',
    files: Array.isArray(r.files) ? r.files.filter((f): f is string => typeof f === 'string') : [],
    deliverables: Array.isArray(r.deliverables) ? r.deliverables.filter((x) => !!x && typeof x === 'object' && typeof x.id === 'string') : [],
    replyTo: r.replyTo && typeof r.replyTo === 'object' ? r.replyTo : null,
    at: typeof r.at === 'number' ? r.at : 0
  }
  return isEmptyDraft(d) ? null : d
}

export function readDrafts(storage: Pick<Storage, 'getItem'>): Record<string, ChatDraft> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(DRAFTS_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, ChatDraft> = {}
    for (const [k, v] of Object.entries(parsed)) {
      const d = clean(v)
      if (d) out[k] = d
    }
    return out
  } catch {
    return {}
  }
}

/** Guarda los borradores (sin los vacíos y, si hay demasiados, solo los más recientes). */
export function writeDrafts(storage: Pick<Storage, 'setItem' | 'removeItem'>, drafts: Record<string, ChatDraft>): void {
  const kept = Object.entries(drafts)
    .filter(([, d]) => !isEmptyDraft(d))
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_DRAFTS)
  if (!kept.length) storage.removeItem(DRAFTS_KEY)
  else storage.setItem(DRAFTS_KEY, JSON.stringify(Object.fromEntries(kept)))
}

/** Devuelve el mapa con el borrador de esa clave puesto (o quitado si está vacío). */
export function withDraft(drafts: Record<string, ChatDraft>, key: string, draft: Omit<ChatDraft, 'at'>, at = Date.now()): Record<string, ChatDraft> {
  if (isEmptyDraft(draft)) {
    if (!(key in drafts)) return drafts
    const next = { ...drafts }
    delete next[key]
    return next
  }
  const prev = drafts[key]
  if (
    prev &&
    prev.text === draft.text &&
    prev.files === draft.files &&
    prev.deliverables === draft.deliverables &&
    prev.replyTo === draft.replyTo
  )
    return drafts
  return { ...drafts, [key]: { ...draft, text: draft.text.slice(0, MAX_TEXT), at } }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

interface DraftsState {
  drafts: Record<string, ChatDraft>
}

export const useDrafts = create<DraftsState>(() => ({ drafts: (() => { const st = storage(); return st ? readDrafts(st) : {} })() }))

let saveTimer: ReturnType<typeof setTimeout> | null = null
/** El chat que se escribe en esta ventana: su borrador manda sobre lo que guarde otra ventana. */
let ownKey: string | null = null
export function setOwnDraftKey(key: string | null): void {
  ownKey = key
}

/** Pone (o quita, si está vacío) el borrador de un chat y lo guarda en el equipo poco después. */
export function setDraft(key: string, draft: Omit<ChatDraft, 'at'>): void {
  const cur = useDrafts.getState().drafts
  const next = withDraft(cur, key, draft)
  if (next === cur) return
  useDrafts.setState({ drafts: next })
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(flushDrafts, 300)
}

/** Guarda ya lo pendiente (al cambiar de chat o antes de recargar). */
export function flushDrafts(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  const st = storage()
  if (!st) return
  try {
    writeDrafts(st, useDrafts.getState().drafts)
  } catch {
    // Sin sitio en el almacenamiento: el borrador sigue en memoria mientras la app esté abierta.
  }
}

/** ¿Tiene ese chat algo escrito sin enviar? (la barra lateral pone el lápiz «Borrador»). */
export function useHasDraft(projectId: string, conversationId: string): boolean {
  const key = draftKey(projectId, conversationId)
  return useDrafts((s) => !!key && !isEmptyDraft(s.drafts[key]))
}

if (typeof window !== 'undefined') {
  // Lo que escribes en el chat de al lado o en otra ventana también se marca en esta barra lateral.
  window.addEventListener('storage', (e) => {
    if (e.key !== DRAFTS_KEY) return
    const st = storage()
    if (!st) return
    const stored = readDrafts(st)
    const mine = ownKey ? useDrafts.getState().drafts[ownKey] : undefined
    if (ownKey) delete stored[ownKey]
    useDrafts.setState({ drafts: mine && ownKey ? { ...stored, [ownKey]: mine } : stored })
  })
  window.addEventListener('beforeunload', flushDrafts)
}
