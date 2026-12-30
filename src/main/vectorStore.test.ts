// @vitest-environment node
import { appendFileSync, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { SEMANTIC_DIMS, toBase64 } from '@shared/semantic'
import { VectorStore } from './vectorStore'

const vec = (n: number): Int8Array => new Int8Array(SEMANTIC_DIMS).map((_, i) => ((n * 31 + i * 7) % 255) - 127)
const hash = (n: number): string => `h${n}`.padEnd(20, '_')
const some = (from: number, to: number): [string, Int8Array][] => Array.from({ length: to - from }, (_, i) => [hash(from + i), vec(from + i)])

let dir = ''
let file = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vec-'))
  file = join(dir, 'indice', 'v.bin')
})

describe('almacén de vectores', () => {
  it('lo guardado se recupera igual, también lo añadido después', async () => {
    const a = await VectorStore.open(file, 100)
    expect(a.size).toBe(0)
    a.add(some(0, 3))
    a.add(some(3, 5))
    const b = await VectorStore.open(file, 100)
    expect(b.size).toBe(5)
    for (let i = 0; i < 5; i++) expect(b.get(hash(i))).toEqual(vec(i))
    expect(b.has(hash(9))).toBe(false)
    expect(statSync(file).size).toBe(8 + 5 * (20 + SEMANTIC_DIMS))
  })

  it('una escritura cortada solo pierde lo que quedó a medias, y lo siguiente se lee bien', async () => {
    ;(await VectorStore.open(file, 100)).add(some(0, 2))
    appendFileSync(file, 'a medias')
    const b = await VectorStore.open(file, 100)
    expect(b.size).toBe(2)
    b.add(some(2, 3))
    const c = await VectorStore.open(file, 100)
    expect(c.size).toBe(3)
    expect(c.get(hash(2))).toEqual(vec(2))
  })

  it('demasiado grande: se queda con lo último, también en el disco', async () => {
    ;(await VectorStore.open(file, 100)).add(some(0, 12))
    const b = await VectorStore.open(file, 10)
    expect(b.size).toBe(8)
    expect(b.has(hash(3))).toBe(false)
    expect(b.get(hash(11))).toEqual(vec(11))
    expect((await VectorStore.open(file, 10)).size).toBe(8)
  })

  it('pasa el índice de antes (.jsonl) al formato nuevo y borra el viejo', async () => {
    const old = join(dir, 'viejo.jsonl')
    writeFileSync(old, some(0, 3).map(([h, v]) => JSON.stringify({ h, v: toBase64(v) })).join('\n') + '\n{"h":"cort')
    const a = await VectorStore.open(file, 100, old)
    expect(a.size).toBe(3)
    expect(existsSync(old)).toBe(false)
    a.add(some(3, 4))
    const b = await VectorStore.open(file, 100, old)
    expect(b.size).toBe(4)
    expect(b.get(hash(1))).toEqual(vec(1))
  })

  it('un archivo que no es un almacén empieza de cero', async () => {
    writeFileSync(join(dir, 'x.bin'), 'otra cosa que no es un índice')
    const a = await VectorStore.open(join(dir, 'x.bin'), 100)
    expect(a.size).toBe(0)
    a.add(some(0, 1))
    expect(readFileSync(join(dir, 'x.bin')).length).toBe(8 + 20 + SEMANTIC_DIMS)
  })
})
