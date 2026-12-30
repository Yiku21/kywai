// El fondo de cristal del espacio 2D (escena «Cristal»): ondas de seda que se cruzan despacio detrás de los paneles de
// cristal, como el fondo del PSP. Es la alternativa al 3D para quien quiere la interfaz de cristal sin el espacio 3D.
// Se dibuja con un canvas 2D normal (sin WebGL, ligero); el usuario elige la velocidad y el color en Ajustes → Apariencia
// (lib/glassWaves.ts). Con «Reducir efectos ambientales» o «reducir movimiento» queda un fotograma fijo.
import { useEffect, useRef } from 'react'
import { glassWaves, onWavesChange, useGlassWaves, wavePalette } from '@/lib/glassWaves'
import { esOscuro, subscribeTheme } from '@/lib/theme'
import { prefersReducedMotion } from './webgl'
import s from './GlassBackdrop.module.css'

/** Las hebras de la cinta de seda. */
const STRANDS = 30
const STEPS = 64
/** Resolución de la cinta: a tamaño completo evita bordes dentados. */
const SCALE = 1

/**
 * Dibuja un fotograma en el instante `t` (segundos de animación). Pura: no toca nada fuera del canvas.
 * Como la maqueta AF que eligió el equipo (7 dic 2026): un fondo liso y tranquilo para toda la ventana y una sola cinta de seda,
 * suave y sin filos blancos, arriba (detrás del saludo), que se desvanece hacia la izquierda y hacia abajo.
 */
export function drawWaves(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, color: string, oscuro = true, fondo = true, cinta = true): void {
  const pal = wavePalette(color, oscuro)
  ctx.globalCompositeOperation = 'source-over'
  if (fondo) {
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, pal.top)
    bg.addColorStop(1, pal.bot)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
  } else ctx.clearRect(0, 0, W, H)
  // Sin cinta (Chats y el resto): solo el fondo liso, para que la seda no cruce la barra lateral ni las pestañas.
  if (!cinta) return
  // La cinta: muchas hebras finas y luminosas que siguen la misma curva y se retuercen (estrecha en los extremos,
  // ancha en medio), así parece seda y no una mancha. En oscuro suman luz; en claro se pintan encima, más suaves.
  const cy = H * 0.07
  const amp = Math.min(H * 0.04, 28)
  const alpha = pal.oscuro ? 0.12 : 0.16
  ctx.globalCompositeOperation = pal.oscuro && fondo ? 'lighter' : 'source-over'
  ctx.shadowBlur = amp * 0.5
  for (let i = 0; i < STRANDS; i++) {
    const k = i / (STRANDS - 1)
    // De un tono (azul claro) al otro (petróleo) de una orilla a la otra de la cinta.
    const c = [0, 1, 2].map((j) => Math.round(pal.alt[j] + (pal.wave[j] - pal.alt[j]) * k))
    const ph = t * 0.2
    ctx.beginPath()
    for (let s = 0; s <= STEPS; s++) {
      const u = s / STEPS
      const ancho = amp * (0.15 + 1.1 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2) * Math.cos(u * 5 + ph)
      const y = cy + Math.sin(u * 6.2 + 0.2 + ph) * amp * 1.3 - u * amp * 1.4 + (k - 0.5) * ancho
      if (s) ctx.lineTo(u * W, y)
      else ctx.moveTo(0, y)
    }
    const g = ctx.createLinearGradient(0, 0, W, 0)
    g.addColorStop(0, `rgb(${c[0]} ${c[1]} ${c[2]} / 0)`)
    g.addColorStop(0.2, `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha * 0.6})`)
    g.addColorStop(0.6, `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha})`)
    g.addColorStop(0.85, `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha * 0.7})`)
    g.addColorStop(1, `rgb(${c[0]} ${c[1]} ${c[2]} / 0)`)
    ctx.strokeStyle = g
    ctx.lineWidth = 1.3
    ctx.shadowColor = `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha})`
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.shadowBlur = 0
}

export default function GlassBackdrop({ paused, still, cinta = true }: { paused?: boolean; still?: boolean; cinta?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // «still»: «Reducir efectos ambientales» o «reducir movimiento»: un solo fotograma, sin animar.
  // Con la velocidad a 0 (la de fábrica) las ondas no se mueven: un solo fotograma.
  const quietas = useGlassWaves().speed === 0
  const frozen = !!paused || !!still || quietas || prefersReducedMotion()
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    // Mientras las ondas están a la vista, el chat y los paneles de dentro se vuelven cristal claro (theme-liquido.css: data-waves).
    document.documentElement.dataset.waves = 'on'
    let t = 3 // empieza con las ondas ya cruzadas
    let last = 0
    let raf = 0
    const size = (): void => {
      cv.width = Math.max(2, Math.round(cv.clientWidth * SCALE))
      cv.height = Math.max(2, Math.round(cv.clientHeight * SCALE))
    }
    const paint = (): void => drawWaves(ctx, cv.width, cv.height, t, glassWaves().color, esOscuro(), true, cinta)
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick)
      if (now - last < 33) return // unos 30 fotogramas por segundo bastan
      const dt = Math.min(0.1, (now - (last || now)) / 1000)
      last = now
      t += dt * glassWaves().speed
      paint()
    }
    size()
    paint()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { size(); paint() })
    ro?.observe(cv)
    // Un cambio de color o de velocidad se ve al instante, también con las ondas quietas.
    const off = onWavesChange(paint)
    // Al pasar de claro a oscuro (o al revés) el fondo cambia al momento.
    const offTema = subscribeTheme(paint)
    if (!frozen) raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      off()
      offTema()
      delete document.documentElement.dataset.waves
    }
  }, [frozen, cinta])
  return <canvas ref={ref} className={s.canvas} aria-hidden="true" />
}

