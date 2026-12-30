import { create } from 'zustand'
import type { ChatReplyRef } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { draftKey, flushDrafts, setDraft, setOwnDraftKey, useDrafts, type ChatDraft } from './chatDrafts'

/** Borrador del compositor: sobrevive a cambios de pestaña y lo pueden rellenar otras piezas
 *  (ejemplos del estado vacío, arrastrar y soltar). Es el del chat abierto: cada chat guarda el suyo (chatDrafts). */
interface ComposerState {
  text: string
  /** Rutas absolutas pendientes de adjuntar. */
  files: string[]
  /** Archivos del proyecto elegidos con «Adjuntar al mensaje» (clic derecho en Archivos o Resultados). */
  deliverables: ComposerDeliverable[]
  focusNonce: number
  /** Aviso en rojo bajo el cuadro de escribir (también lo usa soltar archivos en el chat). */
  error: string | null
  setError(error: string | null): void
  /** «Responder» pulsado bajo la respuesta de un agente: lo siguiente que envíes va a ese agente sobre esa respuesta. */
  replyTo: ChatReplyRef | null
  setReplyTo(replyTo: ChatReplyRef | null): void
  setText(text: string): void
  addFiles(paths: string[]): void
  removeFile(path: string): void
  /** Lo deja puesto para el siguiente mensaje (sin repetir) y lleva el foco al cuadro de escribir. */
  addDeliverable(d: ComposerDeliverable): void
  removeDeliverable(id: string): void
  clear(): void
  /** Como clear, tras enviar: si iban adjuntos, sube sentNonce (las gotas de los adjuntos «suben» al chat). */
  clearSent(): void
  sentNonce: number
  requestFocus(): void
  /** El mensaje tuyo que se está editando en su sitio (lápiz o clic derecho → Editar), o null. */
  editing: string | null
  setEditing(id: string | null): void
  /** El menú «+» de la caja de escribir (MasMenu.tsx): subir, tus entregas, Drive, Funciones, Conectores… */
  masOpen: boolean
  setMasOpen(open: boolean): void
  /** Un mensaje que otra pieza (una tarjeta interactiva, la portada…) pide enviar como si lo hubieras escrito. `restore`: el borrador que había, para dejarlo otra vez después. */
  pendingSend: { text: string; restore: string } | null
  requestSend(text: string, restore?: string): void
}

export interface ComposerDeliverable {
  /** Entregable del equipo (artifact) o un adjunto tuyo que ya está en el proyecto (attachment). */
  kind: 'artifact' | 'attachment'
  id: string
  name: string
  /** Proyecto del entregable: al cambiar de proyecto deja de valer. */
  projectId: string
}

export const useComposer = create<ComposerState>((set) => ({
  text: '',
  files: [],
  deliverables: [],
  focusNonce: 0,
  error: null,
  setError: (error) => set({ error }),
  replyTo: null,
  setReplyTo: (replyTo) => set((s) => ({ replyTo, focusNonce: replyTo ? s.focusNonce + 1 : s.focusNonce })),
  setText: (text) => set({ text }),
  addFiles: (paths) =>
    set((s) => {
      const next = [...s.files]
      for (const p of paths) if (typeof p === 'string' && p && !next.includes(p)) next.push(p)
      return next.length === s.files.length ? s : { files: next }
    }),
  removeFile: (path) => set((s) => ({ files: s.files.filter((f) => f !== path) })),
  addDeliverable: (d) =>
    set((s) => ({
      deliverables: s.deliverables.some((x) => x.id === d.id) ? s.deliverables : [...s.deliverables.filter((x) => x.projectId === d.projectId), d],
      focusNonce: s.focusNonce + 1
    })),
  removeDeliverable: (id) => set((s) => ({ deliverables: s.deliverables.filter((d) => d.id !== id) })),
  clear: () => set({ text: '', files: [], deliverables: [], replyTo: null }),
  sentNonce: 0,
  clearSent: () =>
    set((s) => ({ text: '', files: [], deliverables: [], replyTo: null, sentNonce: s.files.length + s.deliverables.length ? s.sentNonce + 1 : s.sentNonce })),
  requestFocus: () => set((s) => ({ focusNonce: s.focusNonce + 1 })),
  editing: null,
  setEditing: (editing) => set({ editing }),
  masOpen: false,
  setMasOpen: (masOpen) => set({ masOpen }),
  pendingSend: null,
  requestSend: (text, restore = '') => set({ pendingSend: { text, restore } })
}))

// Lo que escribías sin enviar sobrevive a la recarga automática tras un reinicio de la app (por ejemplo, al actualizarse
// tu espacio de kywai Cloud): se guarda justo antes de recargar y se devuelve al abrir, solo en esta pestaña.
export const UNSENT_KEY = 'kywai.textoSinEnviar'

export function keepUnsent(storage: Pick<Storage, 'setItem' | 'removeItem'>, text: string): void {
  if (text.trim()) storage.setItem(UNSENT_KEY, text.slice(0, 20_000))
  else storage.removeItem(UNSENT_KEY)
}

export function takeUnsent(storage: Pick<Storage, 'getItem' | 'removeItem'>): string {
  const text = storage.getItem(UNSENT_KEY) ?? ''
  storage.removeItem(UNSENT_KEY)
  return text
}

if (typeof window !== 'undefined') {
  try {
    const back = takeUnsent(sessionStorage)
    if (back && !useComposer.getState().text) useComposer.setState({ text: back })
  } catch {
    // Sin almacenamiento de sesión: no hay nada que devolver.
  }
  window.addEventListener('cowork:before-reload', () => {
    flushDrafts()
    try {
      keepUnsent(sessionStorage, useComposer.getState().text)
    } catch {
      // Sin almacenamiento de sesión: se pierde como antes.
    }
  })
}

// Cada chat, su borrador. El cuadro de escribir muestra el del chat abierto: al cambiar de chat se guarda lo escrito en
// el que dejas y se pone el del que abres (vacío si no tenía), así no se arrastra lo escrito a otra conversación.
let draftChat: string | null = null

type DraftFields = Pick<ChatDraft, 'text' | 'files' | 'deliverables' | 'replyTo'>

function fieldsOf(c: ComposerState): DraftFields {
  return { text: c.text, files: c.files, deliverables: c.deliverables, replyTo: c.replyTo }
}

/** El chat abierto pasa a ser `key` (proyecto:conversación, o null mientras no hay conversación). */
export function switchDraftChat(key: string | null): void {
  const prev = draftChat
  if (prev === key) return
  if (prev) setDraft(prev, fieldsOf(useComposer.getState()))
  draftChat = key
  setOwnDraftKey(key)
  flushDrafts()
  if (!key) {
    // Sin chat abierto (se cerró o cambia el proyecto): lo de antes ya quedó guardado en su chat y no se lleva a otro.
    if (prev) useComposer.setState({ text: '', files: [], deliverables: [], replyTo: null, editing: null, error: null })
    return
  }
  const saved = useDrafts.getState().drafts[key]
  if (saved) {
    useComposer.setState({ text: saved.text, files: saved.files, deliverables: saved.deliverables, replyTo: saved.replyTo, editing: null, error: null })
  } else if (prev) {
    useComposer.setState({ text: '', files: [], deliverables: [], replyTo: null, editing: null, error: null })
  } else {
    // Venías de ningún chat (la app aún cargaba): lo que ya estaba escrito se queda y pasa a ser el borrador de este.
    setDraft(key, fieldsOf(useComposer.getState()))
  }
}

/** El chat cuyo borrador se ve ahora en el cuadro de escribir. */
export function currentDraftChat(): string | null {
  return draftChat
}

/**
 * Deja un borrador donde estaba si un envío falla: en el cuadro si sigues en ese chat (y no has escrito otra cosa), o
 * guardado en su chat si ya te fuiste a otro.
 */
export function restoreDraft(key: string | null, saved: DraftFields): void {
  if (key === draftChat) {
    const now = useComposer.getState()
    if (!now.text.trim() && !now.files.length && !now.deliverables.length) useComposer.setState(saved)
    return
  }
  if (key) {
    const there = useDrafts.getState().drafts[key]
    if (!there || !there.text.trim()) setDraft(key, saved)
  }
}

if (typeof window !== 'undefined') {
  const keyOf = (s: ReturnType<typeof useCowork.getState>): string | null =>
    s.mode === 'live' ? draftKey(s.live.project?.id, s.live.conversation?.id) : null
  switchDraftChat(keyOf(useCowork.getState()))
  useCowork.subscribe((s) => {
    const key = keyOf(s)
    if (key !== draftChat) switchDraftChat(key)
  })
  // Lo que escribes se va guardando en el borrador del chat abierto (el lápiz de la barra y tras cerrar kywai).
  useComposer.subscribe((c, p) => {
    if (!draftChat) return
    if (c.text === p.text && c.files === p.files && c.deliverables === p.deliverables && c.replyTo === p.replyTo) return
    setDraft(draftChat, fieldsOf(c))
  })
}
