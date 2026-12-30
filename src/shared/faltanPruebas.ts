// «Crear pruebas» al terminar (27 dic 2026): si el equipo cambió código en un proyecto que ya tiene pruebas y no tocó
// ninguna, el chat ofrece crearlas. Se decide mirando los archivos cambiados, sin preguntar a ningún modelo.
import { isTestFile } from './pruebasDebiles'

/** Código con lógica que se puede probar (ni estilos, ni páginas, ni datos). */
const CODE = /\.(?:[cm]?[jt]sx?|py|go|rs|rb|php|java|kt|cs|swift|dart|vue|svelte)$/i
/** Lo que se genera, se instala o solo configura no pide pruebas. */
const SKIP = /(?:^|\/)(?:node_modules|dist|build|out|vendor|generated|migrations|__checks__)\/|\.d\.ts$|\.min\.js$|\.config\.[cm]?[jt]s$|(?:^|\/)(?:setup\.py|conftest\.py)$/i

/** Con menos líneas nuevas de código que estas, ofrecer pruebas sería molestar por un retoque. */
export const MIN_NEW_LINES = 20

export interface ChangedFile {
  path: string
  status: 'A' | 'M' | 'D'
  add: number
}

/** Los archivos de código que cambiaron sin que se tocara ninguna prueba, con más líneas nuevas primero ([] = no ofrecer). */
export function codeWithoutTests(files: readonly ChangedFile[]): string[] {
  if (files.some((f) => isTestFile(f.path) && f.status !== 'D')) return []
  const lines = new Map<string, number>()
  for (const f of files) {
    if (f.status === 'D' || !f.add || isTestFile(f.path) || !CODE.test(f.path) || SKIP.test(f.path)) continue
    lines.set(f.path, (lines.get(f.path) ?? 0) + f.add)
  }
  const total = [...lines.values()].reduce((n, x) => n + x, 0)
  return total < MIN_NEW_LINES ? [] : [...lines].sort((a, b) => b[1] - a[1]).map(([path]) => path)
}

/** El usuario ya habló de pruebas en su petición: no hace falta ofrecérselas. */
export const mentionsTests = (text: string): boolean => /\b(?:pruebas?|tests?|testing|testes?)\b|测试/i.test(text)
