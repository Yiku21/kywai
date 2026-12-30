import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

// Con zustand 5, un selector que devuelve un array u objeto nuevo en cada llamada deja React en bucle y la ventana se
// cierra («kywai tuvo un problema al dibujar esta ventana»; le pasó a Ajustes → Agentes). Aquí se buscan los casos de una línea.
const ROOT = join(__dirname, '..')
const MALO = /\buse[A-Z]\w*\(\s*\(?\w+\)?\s*=>[^\n]*?(\?\?\s*\[\]|\|\|\s*\[\]|\?\?\s*\{\}|\|\|\s*\{\}|\.filter\(|\.map\(|\.slice\(|Object\.(keys|values|entries)\([^)]*\)\s*\))/

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : []
  })
}

it('ningún selector de la tienda devuelve un array u objeto nuevo en cada pintado', () => {
  const malos: string[] = []
  for (const f of files(ROOT)) {
    readFileSync(f, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const m = MALO.exec(line)
        // «.length)» o «.find(» al final devuelven un número o algo que ya estaba en la tienda: eso sí vale.
        if (m && !/\.length\)\s*$/.test(line.trim().replace(/;$/, '')) && !/\.find\(/.test(line)) malos.push(`${f.slice(ROOT.length + 1)}:${i + 1}`)
      })
  }
  expect(malos).toEqual([])
})
