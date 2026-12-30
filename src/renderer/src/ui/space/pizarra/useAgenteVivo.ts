// El gancho de «ver trabajar a kywai»: de los objetos que llegan firmados por un agente, esconde los que aún no ha
// «tocado» su cursor, y los va enseñando de uno en uno (con el texto escribiéndose). Lo que ya había al abrir la pizarra,
// y lo que hacen las personas, sale al momento.
import { useEffect, useRef, useState } from 'react'
import type { PizarraItem } from '@shared/pizarraItems'
import { MAX_ESCRIBIR, colorAgente, esDeAgente, esperaPorObjeto, nombreAgente, trozosDeTexto } from './pizarraAgenteVivo'

export interface CursorAgente {
  uid: string
  nombre: string
  color: string
  x: number
  y: number
}

const dormir = (ms: number): Promise<void> => new Promise((ok) => window.setTimeout(ok, ms))
/** Lo que tarda el cursor en llegar a cada objeto (lo mismo que dura su transición en el CSS). */
const VIAJE_MS = 260
const TECLEO_MS = 30
const REPOSO_MS = 2200

export function useAgenteVivo(items: PizarraItem[], listo: boolean): { ocultos: Set<string>; parciales: Record<string, string>; cursor: CursorAgente | null; cursores: CursorAgente[] } {
  const vistos = useRef(new Set<string>())
  const inicial = useRef(false)
  const cola = useRef<PizarraItem[]>([])
  const corriendo = useRef(false)
  const vivo = useRef(true)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const [, setTick] = useState(0)
  const [parciales, setParciales] = useState<Record<string, string>>({})
  const [cursor, setCursor] = useState<CursorAgente | null>(null)
  // Cada agente que trabaja conserva SU cursor (con su color y su nombre) mientras los demás siguen: se ven todos a la vez.
  const [cursores, setCursores] = useState<Record<string, CursorAgente>>({})

  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
    }
  }, [])

  // Los de un agente que todavía no ha tocado su cursor no se ven (se decide al pintar, para que no parpadeen).
  const ocultos = new Set<string>()
  if (inicial.current) for (const i of items) if (esDeAgente(i) && !vistos.current.has(i.id)) ocultos.add(i.id)

  const procesar = async (): Promise<void> => {
    corriendo.current = true
    let lote = 0
    while (cola.current.length && vivo.current) {
      lote = Math.max(lote, cola.current.length)
      const it = cola.current.shift() as PizarraItem
      const actual = itemsRef.current.find((x) => x.id === it.id)
      if (!actual) {
        vistos.current.add(it.id) // lo borraron antes de enseñarlo
        continue
      }
      const c: CursorAgente = { uid: it.creadoPor, nombre: nombreAgente(it.creadoPor), color: colorAgente(it.creadoPor), x: actual.x + 10, y: actual.y - 24 }
      setCursor(c)
      setCursores((m) => ({ ...m, [c.uid]: c }))
      await dormir(VIAJE_MS)
      if (!vivo.current) return
      vistos.current.add(it.id)
      const texto = typeof actual.data.texto === 'string' ? actual.data.texto : ''
      const trozos = trozosDeTexto(texto, lote > MAX_ESCRIBIR)
      if (trozos.length > 1) {
        for (const trozo of trozos.slice(0, -1)) {
          if (!vivo.current) return
          setParciales((p) => ({ ...p, [it.id]: trozo }))
          await dormir(TECLEO_MS)
        }
        setParciales((p) => {
          const { [it.id]: _, ...resto } = p
          return resto
        })
      } else {
        setTick((c) => c + 1)
      }
      await dormir(esperaPorObjeto(lote))
    }
    await dormir(REPOSO_MS)
    if (vivo.current && !cola.current.length) {
      setCursor(null)
      setCursores({})
    }
    corriendo.current = false
    if (vivo.current && cola.current.length) void procesar()
  }

  useEffect(() => {
    if (!listo) return
    if (!inicial.current) {
      // Lo que ya había al abrir (el primer estado completo) no se anima.
      inicial.current = true
      for (const i of items) vistos.current.add(i.id)
      setTick((c) => c + 1)
      return
    }
    let hayNuevos = false
    for (const i of items) {
      if (vistos.current.has(i.id) || cola.current.some((c) => c.id === i.id)) continue
      hayNuevos = true
      if (esDeAgente(i)) cola.current.push(i)
      else vistos.current.add(i.id)
    }
    if (hayNuevos && cola.current.length && !corriendo.current) void procesar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, listo])

  return { ocultos, parciales, cursor, cursores: Object.values(cursores) }
}
