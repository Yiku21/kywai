// La tarjeta de llamada va fija encima de la cabecera, y en la app de escritorio la cabecera es zona de arrastre de la
// ventana: sin -webkit-app-region: no-drag en la tarjeta, el sistema se queda los clics y el botón rojo de colgar no
// responde (1 dic 2026). Esta guarda falla si alguien lo quita.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('tarjeta de llamada', () => {
  const css = readFileSync(join(__dirname, 'CallBar.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  it('no es zona de arrastre de la ventana', () => {
    const bar = /(^|\n)\.bar\s*\{([^}]*)\}/.exec(css)
    expect(bar?.[2]).toMatch(/-webkit-app-region:\s*no-drag/)
    expect(css).toMatch(/\.bar \*\s*\{[^}]*-webkit-app-region:\s*no-drag/)
  })
})
