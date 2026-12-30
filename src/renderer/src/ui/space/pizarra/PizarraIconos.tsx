// Los iconos de la biblioteca de formas de kywai Colab (como «General icons» de Miro): todos los de lucide, con buscador.
// El paquete entero de iconos pesa, así que se carga aparte la primera vez que hace falta.
import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'

type Mapa = Record<string, LucideIcon>
let mapa: Mapa | null = null
let cargando: Promise<Mapa> | null = null

export function cargarIconos(): Promise<Mapa> {
  if (mapa) return Promise.resolve(mapa)
  cargando ??= import('./pizarraIconosMapa').then((m) => (mapa = m.ICONOS))
  return cargando
}

/** El mapa de iconos cuando ya está cargado (y lo carga si no). */
export function useIconos(): Mapa | null {
  const [m, setM] = useState<Mapa | null>(mapa)
  useEffect(() => {
    if (m) return
    let vivo = true
    void cargarIconos().then((x) => vivo && setM(x))
    return () => {
      vivo = false
    }
  }, [m])
  return m
}

/** Un icono por su nombre (el de lucide, p. ej. «Brain»). Mientras carga, un hueco del mismo tamaño. */
export function IconoLucide({ nombre, size }: { nombre: string; size?: number }) {
  const m = useIconos()
  const Icono = m?.[nombre]
  if (!Icono) return <svg width={size} height={size} aria-hidden="true" />
  return size ? <Icono size={size} aria-hidden="true" /> : <Icono width="100%" height="100%" strokeWidth={1.6} aria-hidden="true" />
}

/** Pasa «ArrowBigRight» a «arrow big right» para buscar con palabras. */
export const palabrasIcono = (n: string): string => n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
