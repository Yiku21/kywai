// «Usar los modelos de este ordenador»: tu espacio de kywai Cloud, abierto en la app de escritorio, usa los modelos
// locales del ordenador donde está instalada la app; los demás agentes siguen en la nube (29 dic 2026).
//
// La página se lo pide a la ventana navegando a una dirección que nunca existe y que la app corta (src-tauri/src/lib.rs,
// HOST_EQUIPO + `/modelos`); el núcleo de ese ordenador lo hace (puenteNucleo.ts → equipoModelos) y la ventana contesta
// llamando a window.__kywaiModelos. Solo en la app que lo sabe hacer (marca window.__KYWAI_MODELOS__).
import { enLaApp, pedirPaseModelos } from './api'
import { pedirOrdenNativa } from './ordenNativa'

const DIR = 'https://kywai-equipo.invalid/modelos'
/** El núcleo tiene hasta 30 s para enlazarse con el espacio. */
const ESPERA_MS = 35_000

/** Cómo están los modelos de este ordenador (src/main/puenteNucleo.ts, EquipoModelos). */
export interface ModelosEquipo {
  on: boolean
  conectado: boolean
  equipo: string
  error?: string
}

type W = { __KYWAI_MODELOS__?: number; __kywaiModelos?: (r: unknown) => void }
const w = (typeof window !== 'undefined' ? window : {}) as W

/** 'si': esta ventana puede prestar los modelos; 'vieja': es la app, pero hay que actualizarla; 'no': navegador o móvil. */
export function puedePrestar(): 'si' | 'vieja' | 'no' {
  if (!enLaApp()) return 'no'
  return w.__KYWAI_MODELOS__ ? 'si' : 'vieja'
}

/** La respuesta de la ventana ({ result } del núcleo), o null si no es buena. */
export function leerRespuesta(r: unknown): ModelosEquipo | null {
  const o = (r as { result?: Partial<ModelosEquipo> } | null)?.result
  if (!o || typeof o.on !== 'boolean') return null
  return { on: o.on, conectado: o.conectado === true, equipo: String(o.equipo ?? ''), ...(o.error ? { error: String(o.error) } : {}) }
}

/** Una petición cada vez: la ventana contesta siempre en el mismo sitio. */
let turno: Promise<unknown> = Promise.resolve()

function pedir(query: string): Promise<ModelosEquipo | null> {
  const una = (): Promise<ModelosEquipo | null> =>
    new Promise((resolve) => {
      const fin = (r: ModelosEquipo | null): void => {
        window.clearTimeout(timer)
        w.__kywaiModelos = undefined
        resolve(r)
      }
      const timer = window.setTimeout(() => fin(null), ESPERA_MS)
      w.__kywaiModelos = (r) => fin(leerRespuesta(r))
      pedirOrdenNativa(DIR + query)
    })
  const p = turno.then(una)
  turno = p
  return p
}

/** Cómo está ahora este ordenador. null si la ventana no contesta. */
export function mirarModelosEquipo(): Promise<ModelosEquipo | null> {
  return pedir('')
}

/** Enciende (enlaza este ordenador con tu espacio si hace falta) o apaga el préstamo de sus modelos. */
export async function ponerModelosEquipo(on: boolean): Promise<ModelosEquipo | null> {
  if (!on) return pedir('?on=0')
  const q = new URLSearchParams({ on: '1', origin: location.origin, pass: await pedirPaseModelos() })
  return pedir(`?${q}`)
}
