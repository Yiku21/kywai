// kywai Colab en la web: el almacén mínimo que el lienzo espera de la app completa (zustand), sin proyectos, chats
// ni agentes del PC. Solo trae lo que Colab lee o escribe: la pizarra abierta y el diálogo de compartir.
import { create } from 'zustand'

interface ColabState {
  /** El lienzo lo mira para no enseñar la barra del asistente de kywai. En la web siempre se enseña (ver asistente.ts). */
  sinAsistente: boolean
  pizarraActiva: string | null
  pizarraCompartirId: string | null
  /** El proyecto de tu espacio de kywai Cloud al que va lo que pides a tus agentes (el más reciente) y si están trabajando. Sin chat: «Compartir en el chat» solo existe en la app. */
  live: { project: { id: string; name: string } | null; conversation: null; activeRunIds: string[] }
  loadProjectState: () => void
  addFiles: () => void
}

export const useCowork = create<ColabState>(() => ({
  sinAsistente: false,
  pizarraActiva: null,
  pizarraCompartirId: null,
  live: { project: null, conversation: null, activeRunIds: [] },
  loadProjectState: () => undefined,
  addFiles: () => undefined
}))

export function useData<T>(sel: (d: Record<string, never>) => T): T {
  return sel({})
}
