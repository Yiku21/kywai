// Ver trabajar a los agentes: la lógica pura y el gancho (con relojes falsos): lo del agente sale de uno en uno, con su
// cursor, y lo de siempre y lo de las personas sale al momento.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PizarraItem } from '@shared/pizarraItems'
import { COLORES_AGENTE, colorAgente, conTextoParcial, esDeAgente, esperaPorObjeto, nombreAgente, trozosDeTexto } from './pizarraAgenteVivo'
import { useAgenteVivo } from './useAgenteVivo'

const obj = (id: string, creadoPor: string, texto = ''): PizarraItem => ({
  id, kind: 'stickyNote', x: 100, y: 50, w: 200, h: 100, rotation: 0, z: 1, locked: false, data: texto ? { texto } : {}, creadoPor, creado: 0, actualizado: 0
})

describe('pizarraAgenteVivo: lo puro', () => {
  it('cada agente tiene SU color (siempre el mismo, nunca morado) para reconocerlo de un vistazo', () => {
    expect(colorAgente('u1~hermes')).toBe(colorAgente('u2~hermes'))
    expect(COLORES_AGENTE).not.toContain('#7c3aed')
    const colores = new Set(['hermes', 'claude', 'codex', 'gemini', 'kywai', 'opencode'].map((a) => colorAgente('u~' + a)))
    expect(colores.size).toBeGreaterThan(2)
    for (const c of colores) expect(COLORES_AGENTE).toContain(c)
  })

  it('lo firmado «usuario~agente» es de un agente, y su nombre sale tras la ~', () => {
    expect(esDeAgente(obj('a', 'u1~hermes'))).toBe(true)
    expect(esDeAgente(obj('b', 'u1'))).toBe(false)
    expect(nombreAgente('u1~hermes')).toBe('Hermes')
    expect(nombreAgente('u1')).toBe('kywai')
  })

  it('con muchos objetos va deprisa y con pocos con calma', () => {
    expect(esperaPorObjeto(1)).toBe(700)
    expect(esperaPorObjeto(60)).toBe(140)
    expect(esperaPorObjeto(0)).toBe(700)
  })

  it('el texto se escribe a trozos y el último es el entero; vacío o lote grande, de una vez', () => {
    const t = trozosDeTexto('Hola, esto es una nota', false)
    expect(t[t.length - 1]).toBe('Hola, esto es una nota')
    expect(t.length).toBeGreaterThan(5)
    expect(t.every((x, i) => i === 0 || x.length > t[i - 1].length)).toBe(true)
    expect(trozosDeTexto('', false)).toEqual([''])
    expect(trozosDeTexto('Hola', true)).toEqual(['Hola'])
    expect(trozosDeTexto('x'.repeat(500), false).length).toBeLessThanOrEqual(41)
  })

  it('el texto a medias solo cambia el objeto que se está escribiendo', () => {
    const a = obj('a', 'u~h', 'Hola mundo')
    expect(conTextoParcial(a, { a: 'Ho' }).data.texto).toBe('Ho')
    expect(conTextoParcial(a, { otro: 'x' })).toBe(a)
  })
})

let root: Root
let host: HTMLDivElement
let ultimo: ReturnType<typeof useAgenteVivo>
function Prueba({ items, listo }: { items: PizarraItem[]; listo: boolean }) {
  ultimo = useAgenteVivo(items, listo)
  return null
}
beforeEach(() => {
  vi.useFakeTimers()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})
const pintar = (items: PizarraItem[], listo = true): void => act(() => root.render(<Prueba items={items} listo={listo} />))

describe('useAgenteVivo', () => {
  it('lo que ya había al abrir y lo de las personas sale al momento', () => {
    const antes = [obj('a', 'u~hermes', 'viejo')]
    pintar(antes, false)
    pintar(antes)
    pintar([...antes, obj('p', 'u2', 'de una persona')])
    expect(ultimo.ocultos.size).toBe(0)
    expect(ultimo.cursor).toBeNull()
  })

  it('lo que crea un agente después se esconde, el cursor va a él, lo escribe y luego se va', async () => {
    const antes = [obj('a', 'u1', 'mío')]
    pintar(antes)
    pintar(antes)
    const nuevo = obj('n', 'u1~hermes', 'Hola, soy una nota')
    pintar([...antes, nuevo])
    expect(ultimo.ocultos.has('n')).toBe(true) // aún no ha llegado el cursor
    expect(ultimo.cursor).toMatchObject({ nombre: 'Hermes', x: 110, y: 26 })
    expect(ultimo.cursores).toHaveLength(1)
    expect(ultimo.cursores[0].color).toBe(colorAgente('u1~hermes'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(270)
    })
    expect(ultimo.ocultos.has('n')).toBe(false) // el cursor llegó: sale, escribiéndose
    expect(Object.keys(ultimo.parciales)).toEqual(['n'])
    expect(ultimo.parciales.n.length).toBeLessThan('Hola, soy una nota'.length)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(ultimo.parciales).toEqual({}) // ya entero
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(ultimo.cursor).toBeNull() // el agente termina y su cursor se va
    expect(ultimo.cursores).toEqual([])
  })

  it('un lote de agente sale de uno en uno, en el orden en que llegó', async () => {
    pintar([])
    pintar([])
    const lote = [obj('1', 'u~h'), obj('2', 'u~h'), obj('3', 'u~h')]
    pintar(lote)
    expect([...ultimo.ocultos].sort()).toEqual(['1', '2', '3'])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(270)
    })
    expect([...ultimo.ocultos].sort()).toEqual(['2', '3'])
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(ultimo.ocultos.size).toBe(0)
  })
})
