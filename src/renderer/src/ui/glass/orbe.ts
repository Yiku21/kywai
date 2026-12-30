// El orbe de «Hablar con kywai», dibujado por kywai con WebGL a pelo (sin bibliotecas): una bola de vidrio con los tres
// colores del logo moviéndose dentro. Cada estado tiene su ritmo y sus colores; el volumen de la voz la agita y la aclara.
export type EstadoOrbe = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error'

interface Ritmo {
  /** Velocidad a la que se mueven los colores. */
  velocidad: number
  /** Cuánto se retuercen. */
  remolino: number
  /** Luz general. */
  luz: number
  /** Cuánto rojo se mezcla (solo cuando algo falla). */
  aviso: number
}

export const RITMOS: Record<EstadoOrbe, Ritmo> = {
  idle: { velocidad: 0.12, remolino: 0.5, luz: 0.7, aviso: 0 },
  listening: { velocidad: 0.3, remolino: 0.8, luz: 1, aviso: 0 },
  thinking: { velocidad: 0.85, remolino: 1.5, luz: 0.95, aviso: 0 },
  speaking: { velocidad: 0.5, remolino: 1.1, luz: 1.12, aviso: 0 },
  error: { velocidad: 0.1, remolino: 0.4, luz: 0.85, aviso: 0.8 },
}

/** Acerca `actual` a `meta` igual de suave vaya la pantalla a 30, 60 o 120 fotogramas por segundo. */
export function acercar(actual: number, meta: number, segundos: number, prisa = 5): number {
  return actual + (meta - actual) * (1 - Math.exp(-prisa * Math.max(0, segundos)))
}

/** El volumen que llega del micrófono o de la voz, siempre entre 0 y 1. */
export function volumen(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0
}

const VERTICE = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'

const FRAGMENTO = `precision mediump float;
uniform vec2 lado;
uniform float fase, remolino, luz, aviso, voz;

// Una mancha redonda y difusa de color.
float mancha(vec2 q, vec2 centro, float radio) {
  vec2 d = q - centro;
  return exp(-dot(d, d) / (radio * radio));
}

void main() {
  vec2 q = (gl_FragCoord.xy * 2.0 - lado) / min(lado.x, lado.y);
  float r = length(q);
  float borde = 1.0 - smoothstep(1.0 - 3.0 / min(lado.x, lado.y), 1.0, r);
  if (borde <= 0.0) { gl_FragColor = vec4(0.0); return; }

  // La superficie de la bola: mira hacia fuera en el borde y hacia ti en el centro.
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));

  // El vidrio dobla lo de dentro (más cerca del borde) y tres ondas lentas lo retuercen.
  vec2 d = q * (0.62 + 0.38 * n.z);
  float giro = remolino * (1.0 + voz);
  d += 0.16 * giro * vec2(sin(d.y * 3.1 + fase), cos(d.x * 2.7 - fase * 0.8));
  d += 0.08 * giro * vec2(cos(d.y * 5.3 - fase * 1.3), sin(d.x * 4.9 + fase * 1.1));

  float ancho = 0.56 + 0.16 * voz;
  float azul = mancha(d, 0.5 * vec2(cos(fase * 0.7), sin(fase * 0.7)), ancho);
  float verde = mancha(d, 0.5 * vec2(cos(fase * 0.6 + 2.1), sin(fase * 0.8 + 2.1)), ancho);
  float naranja = mancha(d, 0.52 * vec2(cos(fase * 0.8 + 4.2), sin(fase * 0.65 + 4.2)), ancho * 0.9);

  vec3 c = vec3(0.04, 0.10, 0.23);
  c = mix(c, vec3(0.13, 0.49, 1.0), azul);
  c = mix(c, vec3(0.03, 0.73, 0.49), verde * 0.9);
  c = mix(c, vec3(1.0, 0.49, 0.07), naranja * 0.9);
  c = mix(c, vec3(0.85, 0.16, 0.14), aviso);
  c *= luz * (0.72 + 0.4 * n.z + 0.25 * voz);

  // Brillos del vidrio: el canto claro, una ventana arriba a la izquierda y su eco abajo a la derecha.
  float canto = pow(1.0 - n.z, 3.0);
  c += canto * vec3(0.45, 0.58, 0.75) * 0.7;
  c += pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.62, 0.64)))), 38.0) * 0.75;
  c += pow(max(0.0, dot(n, normalize(vec3(0.55, -0.6, 0.58)))), 14.0) * 0.12;

  gl_FragColor = vec4(min(c, 1.0) * borde, borde);
}`

export interface Orbe {
  estado(e: EstadoOrbe): void
  parar(): void
}

/** Pone el orbe en marcha en ese canvas. Devuelve null si el equipo no puede dibujarlo (la llamada sigue igual sin él). */
export function encenderOrbe(cv: HTMLCanvasElement, inicial: EstadoOrbe, nivel: () => number, quieto = false): Orbe | null {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const pieza = (tipo: number, codigo: string): WebGLShader | null => {
    const sh = gl.createShader(tipo)
    if (!sh) return null
    gl.shaderSource(sh, codigo)
    gl.compileShader(sh)
    return sh
  }
  const v = pieza(gl.VERTEX_SHADER, VERTICE)
  const f = pieza(gl.FRAGMENT_SHADER, FRAGMENTO)
  const prog = gl.createProgram()
  if (!v || !f || !prog) return null
  gl.attachShader(prog, v)
  gl.attachShader(prog, f)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  // Un solo triángulo que cubre todo el canvas.
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, n)
  const sitio = { lado: u('lado'), fase: u('fase'), remolino: u('remolino'), luz: u('luz'), aviso: u('aviso'), voz: u('voz') }

  let estado = inicial
  const ahora = { ...RITMOS[inicial] }
  let fase = 1.3
  let voz = 0
  let antes = 0
  let raf = 0

  const pintar = (): void => {
    const px = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(2, Math.round(cv.clientWidth * px))
    const h = Math.max(2, Math.round(cv.clientHeight * px))
    if (cv.width !== w || cv.height !== h) {
      cv.width = w
      cv.height = h
    }
    gl.viewport(0, 0, w, h)
    gl.uniform2f(sitio.lado, w, h)
    gl.uniform1f(sitio.fase, fase)
    gl.uniform1f(sitio.remolino, ahora.remolino)
    gl.uniform1f(sitio.luz, ahora.luz)
    gl.uniform1f(sitio.aviso, ahora.aviso)
    gl.uniform1f(sitio.voz, voz)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const paso = (t: number): void => {
    raf = requestAnimationFrame(paso)
    const dt = Math.min(0.1, (t - (antes || t)) / 1000)
    antes = t
    const meta = RITMOS[estado]
    for (const k of ['velocidad', 'remolino', 'luz', 'aviso'] as const) ahora[k] = acercar(ahora[k], meta[k], dt)
    // La voz sube deprisa y baja despacio, para que no parpadee entre palabras.
    const n = volumen(nivel())
    voz = acercar(voz, n, dt, n > voz ? 18 : 6)
    fase += dt * ahora.velocidad * 2 * (1 + voz)
    pintar()
  }
  if (quieto) pintar()
  else raf = requestAnimationFrame(paso)

  return {
    estado(e) {
      estado = e
      if (!quieto) return
      Object.assign(ahora, RITMOS[e])
      pintar()
    },
    parar() {
      cancelAnimationFrame(raf)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(v)
      gl.deleteShader(f)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
