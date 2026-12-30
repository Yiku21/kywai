import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Todos los .ts/.tsx de la interfaz (sin pruebas). */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

describe('HTML metido a mano en la interfaz', () => {
  // Con contenido que llega de agentes y de la web, cada HTML sin limpiar es un XSS esperando. Las caras van como
  // <img> (CaraSvg) y el Markdown con react-markdown sin HTML crudo: no hace falta dangerouslySetInnerHTML.
  it('no se usa dangerouslySetInnerHTML', () => {
    const root = join(__dirname, '..')
    const found = sources(root).filter((f) => readFileSync(f, 'utf8').includes('dangerously' + 'SetInnerHTML'))
    expect(found.map((f) => relative(root, f))).toEqual([])
  })
})
