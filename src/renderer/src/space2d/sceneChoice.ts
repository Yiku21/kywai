// Qué escena enseña el espacio 2D. «Flujo», «Mesa de ideas», «Aldea», «Tren nocturno» y «Cristal» (fondo de cristal líquido animado, para la interfaz de Vidrio líquido sin el 3D) ponen a cada agente en su puesto,
// con las líneas por las que viajan los sobres y las entregas (flow.ts), cada una con su decorado (SceneDecor.tsx);
// «Tema» dibuja el tema puesto como un escenario, con la cotorra en su percha. Se elige con el
// botón de la cabecera del espacio en 2D y se recuerda en cada dispositivo.
import { create } from 'zustand'

export type Scene2D = 'flujo' | 'mesa' | 'aldea' | 'tren' | 'tema' | 'cristal'

export const SCENES_2D: readonly Scene2D[] = ['flujo', 'mesa', 'aldea', 'tren', 'tema', 'cristal']

const KEY = 'aicowork.espacio2d.escena'

export function parseScene2D(v: string | null | undefined): Scene2D {
  return (SCENES_2D as readonly string[]).includes(v ?? '') ? (v as Scene2D) : 'flujo'
}

function read(): Scene2D {
  try {
    return parseScene2D(localStorage.getItem(KEY))
  } catch {
    return 'flujo'
  }
}

export const useScene2D = create<{ scene: Scene2D; setScene(s: Scene2D): void }>((set) => ({
  scene: read(),
  setScene(scene) {
    try {
      localStorage.setItem(KEY, scene)
    } catch {
      /* dura hasta cerrar */
    }
    set({ scene })
  }
}))
