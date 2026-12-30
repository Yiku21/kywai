// «Manos libres» con el modelo con visión del Agente kywai (17 dic 2026: «le pedí que abriera una pestaña nueva y
// se fue a los ajustes, a las extensiones»).
//
// 1) Coordenadas en la escala 0–1000. Los modelos con visión de Qwen (el que sirve el portal) aprenden a señalar en
//    pantalla con coordenadas relativas de 0 a 1000, no en píxeles de la imagen. Se les pedían píxeles de una captura
//    de hasta 1440 de ancho y contestaban en su escala: el clic caía corrido (en la prueba del 16 dic, ~100 px en x),
//    sobre otro botón. Ahora se les pide su escala y kywai la pasa a píxeles de la última captura.
// 2) Tras cada acción, la captura va sola en la respuesta: antes el modelo pedía «ordenador_captura» aparte después de
//    cada clic, y cada vuelta al modelo son segundos.
// 3) Ideas de DeskDive (17 dic 2026, el equipo eligió adaptarlas; «le pedí que me señalara cómo cerrar la página y me señaló
//    otro lado»):
//    - Mirar de cerca: antes de un clic o una señal, kywai recorta la zona de la pantalla alrededor del punto elegido, la
//      amplía y pregunta otra vez al modelo dónde está exactamente lo que busca. Con la pantalla entera reducida, una X
//      de 12 px es casi invisible para el modelo; en el recorte ampliado se ve bien.
//    - Esperar lo justo: tras una acción ya no se espera un tiempo fijo. Se mira la pantalla pronto y, si aún no ha
//      cambiado, se vuelve a mirar un poco después, hasta un tope.
import type { LocalExtraTools } from './agents/localTools'
import { DEXTER_TOOL_NAME, dexterFailOf, type DexterFail } from './dexter'

/** La escala que usa el modelo: de 0 (arriba/izquierda) a 1000 (abajo/derecha). */
export const SCALE = 1000
/**
 * Lo que se espera tras una acción antes de la captura: `min` siempre; si la pantalla aún está igual que antes, se
 * vuelve a mirar cada STEP_MS hasta `max` (abrir un programa tarda más que una tecla).
 */
// 18 dic 2026 («6 a 10 segundos por acción»): con tu espacio de la nube cada captura viaja del PC a la nube, así
// que volver a mirar varias veces una pantalla que no cambia (una tecla sin efecto visible) costaba segundos. Topes más bajos.
export const SETTLE_MS = {
  ordenador_abrir: { min: 400, max: 2000 },
  ordenador_clic: { min: 200, max: 700 },
  ordenador_tecla: { min: 200, max: 700 },
  ordenador_escribir: { min: 120, max: 400 },
  // Dexter ya llegó y pulsó mirando la pantalla: lo mismo que un clic.
  [DEXTER_TOOL_NAME]: { min: 200, max: 700 }
} as const
export const STEP_MS = 250

/** Mirar de cerca: la zona recortada es esta parte de la pantalla (y nunca menos de ZOOM_MIN px de ancho). */
export const ZOOM_PART = 0.3
export const ZOOM_MIN = { width: 360, height: 240 }
/** El recorte se amplía hasta este ancho para el modelo (más ancho no ve mejor y tarda más en leer la imagen). */
export const ZOOM_WIDTH = 768
/** Si el modelo tarda más en mirar de cerca, vale el primer punto. */
export const REFINE_MS = 4000

export interface Box {
  left: number
  top: number
  width: number
  height: number
}
export interface Image {
  data: string
  mimeType: string
}
/** Pregunta al modelo dónde está `target` en la imagen (escala 0–1000 de esa imagen); null si no lo ve. */
export type Refine = (image: Image, target: string) => Promise<{ x: number; y: number } | null>
/** Recorta `box` de un PNG (base64) y lo amplía a `width` de ancho; devuelve el PNG en base64 (null si no puede). */
export type Crop = (png: string, box: Box, width: number) => Promise<string | null>

export interface VisionExtras {
  refine?: Refine
  crop?: Crop
  /** Cuánto tardó cada paso (para medir dónde se va el tiempo; va al registro, nunca al chat). */
  log?: (line: string) => void
  /** Probar Dexter en los clics (dexter.ts): el portal lo tiene. Si falla, el clic va por las coordenadas. */
  dexter?: boolean
}

/** Fallos de Dexter tras los que no se vuelve a probar en esta charla (no se arreglan solos en un rato). */
const DEXTER_OFF: DexterFail[] = ['sistema', 'sin-uv', 'permiso', 'clave']

type ToolDef = LocalExtraTools['defs'][number]
type Result = Awaited<ReturnType<LocalExtraTools['run']>>

/** Ancho y alto de un PNG en base64 (la cabecera IHDR). null si no es un PNG. */
export function pngSize(base64: string): { width: number; height: number } | null {
  const head = Buffer.from(base64.slice(0, 44), 'base64')
  if (head.length < 24 || head.toString('latin1', 1, 4) !== 'PNG') return null
  const width = head.readUInt32BE(16)
  const height = head.readUInt32BE(20)
  return width > 0 && height > 0 ? { width, height } : null
}

/** De la escala 0–1000 a píxeles de una captura de `size` (redondeado y dentro de la imagen). */
export function fromScale(v: unknown, size: number): number | undefined {
  if (typeof v !== 'number' && (typeof v !== 'string' || !v.trim())) return undefined
  const n = Number(v)
  if (!Number.isFinite(n)) return undefined
  const clamped = Math.min(SCALE, Math.max(0, n))
  return Math.min(size - 1, Math.round((clamped / SCALE) * size))
}

/** La zona a mirar de cerca alrededor de (x, y), en píxeles de una captura de w×h (dentro de la imagen). */
export function zoomBox(x: number, y: number, w: number, h: number): Box {
  const width = Math.min(w, Math.max(ZOOM_MIN.width, Math.round(w * ZOOM_PART)))
  const height = Math.min(h, Math.max(ZOOM_MIN.height, Math.round(h * ZOOM_PART)))
  const left = Math.min(w - width, Math.max(0, Math.round(x - width / 2)))
  const top = Math.min(h - height, Math.max(0, Math.round(y - height / 2)))
  return { left, top, width, height }
}

/** De la escala 0–1000 del recorte a píxeles de la captura entera. */
export function fromZoom(p: { x: number; y: number }, box: Box): { x: number; y: number } {
  const c = (v: number): number => Math.min(SCALE, Math.max(0, v)) / SCALE
  return { x: Math.round(box.left + c(p.x) * (box.width - 1)), y: Math.round(box.top + c(p.y) * (box.height - 1)) }
}

/** Lee {"x":…,"y":…} (o «x=…, y=…», o [x, y]) de la respuesta del modelo. null si no hay dos números. */
export function parsePoint(text: string): { x: number; y: number } | null {
  const t = text.replace(/<think>[\s\S]*?<\/think>/g, '')
  const m =
    t.match(/"?x"?\s*[:=]\s*(-?\d+(?:\.\d+)?)[\s\S]{0,40}?"?y"?\s*[:=]\s*(-?\d+(?:\.\d+)?)/i) ??
    t.match(/[[(]\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*[\])]/)
  if (!m) return null
  const x = Number(m[1])
  const y = Number(m[2])
  return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= SCALE && y <= SCALE ? { x, y } : null
}

function timeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms)
    t.unref?.()
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      () => (clearTimeout(t), resolve(null))
    )
  })
}

const COORD_NOTE = 'x, y en escala 0–1000 sobre la última captura (0,0 arriba a la izquierda; 1000,1000 abajo a la derecha), apuntando al centro del elemento.'

/** Las herramientas de «Manos libres» con las coordenadas explicadas en la escala del modelo. */
export function scaledDefs(defs: ToolDef[]): ToolDef[] {
  return defs.map((d) => {
    if (d.name === 'ordenador_captura')
      return {
        ...d,
        description:
          'Captura de la pantalla del usuario. Úsala solo si necesitas ver y aún no tienes una captura reciente: después de cada acción ya te llega la pantalla sola.'
      }
    if (d.name === 'ordenador_clic') {
      const schema = d.inputSchema as { properties?: Record<string, unknown> }
      return {
        ...d,
        description: `Hace clic en la pantalla del usuario. ${COORD_NOTE} «boton»: izquierdo (de serie) o derecho; «doble»: true para doble clic. «objetivo»: lo que pulsas, en inglés, con su texto visible entre comillas, qué es y dónde está (p. ej. the "Send" button at the bottom of the chat). Después te llega la pantalla sola para comprobar.`,
        inputSchema: {
          ...d.inputSchema,
          properties: {
            ...(schema.properties ?? {}),
            objetivo: { type: 'string', description: 'Lo que pulsas, en inglés: texto visible entre comillas, tipo de elemento y dónde está.' }
          }
        }
      }
    }
    if (d.name === 'ordenador_senalar')
      return {
        ...d,
        description: `Dibuja una señal encima de la pantalla del usuario para enseñarle dónde mirar (no hace clic): un círculo, un recuadro, una flecha o un número de paso, con un texto corto. ${COORD_NOTE} «ancho» y «alto» (solo para el recuadro) en la misma escala.`
      }
    if (d.name === 'ordenador_tecla' || d.name === 'ordenador_escribir' || d.name === 'ordenador_abrir')
      return { ...d, description: `${d.description} Después te llega la pantalla sola para comprobar.` }
    return d
  })
}

/**
 * Envuelve las herramientas sencillas para el Agente kywai en «Manos libres»: pasa las coordenadas 0–1000 a píxeles de
 * la última captura (afinando el punto con un vistazo de cerca si hay `refine` y `crop`) y, tras cada acción, devuelve
 * la pantalla nueva en cuanto ha cambiado.
 */
export function withVisionScale(
  base: LocalExtraTools,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  extras: VisionExtras = {}
): LocalExtraTools {
  let last: { width: number; height: number } | null = null
  let lastImage: Image | null = null
  const remember = (r: Result): Result => {
    if (typeof r !== 'string') {
      last = pngSize(r.image.data) ?? last
      lastImage = r.image
    }
    return r
  }
  const shot = async (): Promise<Result> => remember(await base.run('ordenador_captura', {}))
  /** El punto (en píxeles) mirado de cerca: el mismo si no se puede o el modelo no lo ve. */
  const closer = async (x: number, y: number, target: string, click: boolean): Promise<{ x: number; y: number }> => {
    const img = lastImage
    if (!extras.refine || !extras.crop) return { x, y }
    if (!last || !img || img.mimeType !== 'image/png' || !target) {
      if (click) throw new Error('No pulses sin poder comprobar el objetivo.')
      return { x, y }
    }
    const box = zoomBox(x, y, last.width, last.height)
    // Si el recorte es ya casi toda la pantalla, no hay nada que ganar.
    if (box.width >= last.width * 0.9 && box.height >= last.height * 0.9) return { x, y }
    const { refine, crop } = extras
    const p = await timeout(
      (async () => {
        const zoomed = await crop(img.data, box, Math.max(box.width, Math.min(ZOOM_WIDTH, box.width * 3)))
        return zoomed ? refine({ data: zoomed, mimeType: 'image/png' }, target) : null
      })(),
      REFINE_MS
    )
    if (!p && click) throw new Error('No he encontrado el objetivo. No pulses a ciegas.')
    return p ? fromZoom(p, box) : { x, y }
  }
  const log = extras.log ?? (() => {})
  let dexterOn = extras.dexter === true
  /** Clic con Dexter: true si lo hizo; false si hay que hacerlo por las coordenadas. */
  const byDexter = async (args: Record<string, unknown>): Promise<Result | null> => {
    const objetivo = String(args.objetivo ?? '').trim()
    if (!dexterOn) return null
    // No dar dos destinos al mismo clic. Si hay un punto y se puede verificar,
    // la descripción libre jamás sustituye al punto confirmado del recorte.
    if (extras.refine && extras.crop && fromScale(args.x, SCALE) !== undefined && fromScale(args.y, SCALE) !== undefined) return null
    if (!objetivo) {
      log('dexter: el modelo no dijo «objetivo»; clic por coordenadas')
      return null
    }
    const d0 = Date.now()
    try {
      const out = await base.run(DEXTER_TOOL_NAME, { objetivo, boton: args.boton, doble: args.doble, motivo: args.motivo })
      log(`dexter: ${Date.now() - d0} ms`)
      return out
    } catch (e) {
      const kind = dexterFailOf(e)
      // No es de Dexter (la persona dijo otra cosa, pulsó «Parar»…): se para igual que con un clic.
      if (!kind) throw e
      // La persona cogió el ratón: Dexter paró; se para todo, como el vigía.
      if (kind === 'persona') throw new Error('La persona ha cogido el ratón: deja esto y no sigas.')
      // Un tiempo agotado o error tras entregar el movimiento no garantiza que no haya pulsado.
      if (kind === 'fallo') throw e
      if (DEXTER_OFF.includes(kind)) dexterOn = false
      log(`dexter: no (${kind}) en ${Date.now() - d0} ms; clic por coordenadas`)
      return null
    }
  }
  return {
    ...base,
    // La captura que va con el encargo también vale para pasar las coordenadas del primer clic.
    ...(base.initialImage
      ? {
          initialImage: async () => {
            const img = await base.initialImage!()
            if (img) remember({ text: '', image: img })
            return img
          }
        }
      : {}),
    defs: scaledDefs(base.defs),
    run: async (name, args) => {
      const t0 = Date.now()
      let tRefine = 0
      // Con Dexter, el clic no necesita las coordenadas: él busca lo descrito mirando la pantalla mientras mueve el ratón.
      if (name === 'ordenador_clic') {
        const before = lastImage?.data
        const done = await byDexter(args)
        if (done !== null) return settle(DEXTER_TOOL_NAME, done, before, t0, 0, 0)
      }
      const { objetivo: _objetivo, ...rest } = args
      void _objetivo
      args = rest
      if (name === 'ordenador_clic' || name === 'ordenador_senalar') {
        // Sin captura aún, se hace una para saber el tamaño (el modelo no debería hacer clic a ciegas).
        if (!last) await shot()
        const w = last?.width ?? SCALE
        const h = last?.height ?? SCALE
        let x = fromScale(args.x, w)
        let y = fromScale(args.y, h)
        if (
          name === 'ordenador_clic' &&
          (!last || x === undefined || y === undefined || Number(args.x) < 0 || Number(args.y) < 0 || Number(args.x) > SCALE || Number(args.y) > SCALE)
        ) {
          throw new Error('No pulses sin una captura y un punto válido.')
        }
        if (x !== undefined && y !== undefined) {
          const target = String((name === 'ordenador_clic' ? args.motivo : args.texto || args.motivo) ?? '').trim()
          const r0 = Date.now()
          ;({ x, y } = await closer(x, y, target, name === 'ordenador_clic'))
          tRefine = Date.now() - r0
        }
        args = { ...args, x, y }
        if (name === 'ordenador_senalar') {
          if (args.ancho !== undefined) args.ancho = fromScale(args.ancho, w)
          if (args.alto !== undefined) args.alto = fromScale(args.alto, h)
        }
      }
      const before = lastImage?.data
      const a0 = Date.now()
      const out = remember(await base.run(name, args))
      return settle(name, out, before, t0, Date.now() - a0, tRefine)
    }
  }

  /** Tras la acción, la pantalla nueva en cuanto ha cambiado (o la respuesta tal cual si no es una acción con espera). */
  async function settle(name: string, out: Result, before: string | undefined, t0: number, tAction: number, tRefine: number): Promise<Result> {
    const limits = SETTLE_MS[name as keyof typeof SETTLE_MS]
    if (limits === undefined || typeof out !== 'string') {
      log(`${name}: ${Date.now() - t0} ms (acción ${tAction}${tRefine ? `, mirar de cerca ${tRefine}` : ''})`)
      return out
    }
    let shots = 0
    try {
      await wait(limits.min)
      let waited = limits.min
      let after = await shot()
      shots++
      // Aún igual que antes de la acción: se vuelve a mirar un poco después (hasta el tope).
      while (typeof after !== 'string' && before && after.image.data === before && waited < limits.max) {
        await wait(STEP_MS)
        waited += STEP_MS
        after = await shot()
        shots++
      }
      log(`${name}: ${Date.now() - t0} ms (acción ${tAction}${tRefine ? `, mirar de cerca ${tRefine}` : ''}, ${shots} captura${shots === 1 ? '' : 's'})`)
      if (typeof after === 'string') return out
      return { text: `${out.replace(/\s*Haz una captura[^.]*\.?/i, '').trim()} Así ha quedado la pantalla.`, image: after.image }
    } catch {
      return out
    }
  }
}
