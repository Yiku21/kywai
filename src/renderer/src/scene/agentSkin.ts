// El aspecto de los agentes: «Peluche» (el de fábrica) u «Objetos», por dispositivo y sin depender del tema.
// Desde la 1.26.4 (24 nov 2026: «que sea el nuevo estilo de kywai, todo usará esos agentes, quita los otros») el
// aspecto es «Peluche»; el 13 dic 2026 eligió añadir «Objetos» (open-bot-avatar, lib/objetos.ts), a elegir en Ajustes →
// General. Lo que se guardó antes (formas, clásico, píxel, refugio, personajes) se lee como peluche. Por agente se
// elige su acabado (galaxia, neón…, en su ficha), que va encima.
// Los dos se dibujan con lib/PlushAvatar.tsx en el chat, las fichas y el 2D, y como cartel en el 3D (scene/plushCard.ts
// y scene/objetoCard.ts).
import { create } from 'zustand'

export type AgentSkin = 'peluche' | 'objetos'

export const SKINS: AgentSkin[] = ['peluche', 'objetos']

const KEY = 'aicowork.agentes.skin'

const DEFAULT_SKIN: AgentSkin = 'peluche'

export function parseSkin(v: string | null): AgentSkin {
  return v && (SKINS as string[]).includes(v) ? (v as AgentSkin) : DEFAULT_SKIN
}

function readSkin(): AgentSkin {
  try {
    return parseSkin(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_SKIN
  }
}

export const useAgentSkin = create<{ skin: AgentSkin; setSkin(s: AgentSkin): void }>((set) => ({
  skin: readSkin(),
  setSkin(skin) {
    try {
      localStorage.setItem(KEY, skin)
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
    set({ skin })
  }
}))
