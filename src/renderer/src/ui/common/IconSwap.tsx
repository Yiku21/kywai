import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { pulseOk } from '@/lib/detalles'

/**
 * Un icono que cambia por otro (copiar → ✓, sol → luna) sin saltar de golpe: el que se va encoge y se desenfoca y el
 * nuevo llega desde pequeño y borroso (styles/motion.css, .kw-swap). `k` dice cuál es; al cambiar, se cruzan.
 * Con `pulse`, el botón que lo contiene late una vez con el aro verde de «hecho» (lib/detalles.ts, pulseOk).
 */
export function IconSwap({ k, pulse = false, children }: { k: string; pulse?: boolean; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  const shown = useRef<{ k: string; node: ReactNode }>({ k, node: children })
  const [old, setOld] = useState<{ k: string; node: ReactNode } | null>(null)
  const [moved, setMoved] = useState(false)

  useLayoutEffect(() => {
    if (shown.current.k === k) {
      shown.current = { k, node: children }
      return
    }
    setOld(shown.current)
    setMoved(true)
    shown.current = { k, node: children }
    if (pulse) pulseOk(box.current?.closest('button'))
    // Solo cuando cambia cuál es: el contenido nuevo se guarda en cada pintado.
  }, [k])

  useEffect(() => {
    if (!old) return
    const id = window.setTimeout(() => setOld(null), 170)
    return () => window.clearTimeout(id)
  }, [old])

  return (
    <span ref={box} className="kw-swap" data-swap={k}>
      {old && old.k !== k && (
        <span key={`o-${old.k}`} className="kw-swap-out" aria-hidden="true">
          {old.node}
        </span>
      )}
      <span key={`i-${k}`} className={moved ? 'kw-swap-in' : undefined}>
        {children}
      </span>
    </span>
  )
}
