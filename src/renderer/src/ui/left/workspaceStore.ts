// Lo que el panel «Espacio de trabajo» recuerda en este equipo: si está abierto, qué pestaña y qué hilo enseña dentro.
import { create } from 'zustand'

const OPEN_KEY = 'kywai.espacioTrabajo.abierto'
const VIEW_KEY = 'kywai.espacioTrabajo.vista'

/** Pestaña del panel: los hilos de este chat (vistas 1 y 2 del 26 dic 2026) o el resto del espacio de trabajo. */
export type WorkspaceView = 'hilos' | 'trabajo'

function readView(): WorkspaceView {
  try {
    return localStorage.getItem(VIEW_KEY) === 'trabajo' ? 'trabajo' : 'hilos'
  } catch {
    return 'hilos'
  }
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * Abierto de fábrica; si la persona lo cierra, se queda cerrado. Lo leen el chat y la pestaña del borde derecho.
 * `hilo`: el hilo abierto dentro del panel (vista 2), mientras el chat principal sigue a la izquierda.
 */
export const useWorkspace = create<{
  open: boolean
  setOpen: (open: boolean) => void
  view: WorkspaceView
  setView: (view: WorkspaceView) => void
  hilo: string | null
  /** Abre ese hilo en el panel (y el panel, si estaba cerrado). Con null vuelve a la lista. */
  showHilo: (id: string | null) => void
}>((set, get) => ({
  open: readOpen(),
  setOpen: (open) => {
    set({ open })
    try {
      localStorage.setItem(OPEN_KEY, open ? '1' : '0')
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  },
  view: readView(),
  setView: (view) => {
    set({ view })
    try {
      localStorage.setItem(VIEW_KEY, view)
    } catch {
      /* sin almacenamiento */
    }
  },
  hilo: null,
  showHilo: (id) => {
    set({ hilo: id })
    if (id) {
      get().setView('hilos')
      if (!get().open) get().setOpen(true)
    }
  }
}))
