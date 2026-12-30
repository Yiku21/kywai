// El fondo de kywai Colab en la web: las curvas de nivel en cobre de kywai.app y de Mi kywai,
// pero QUIETAS (18 dic 2026: le gusta el fondo de curvas de nivel quieto; nada se mueve ni sigue al ratón). Se pinta
// una vez y otra al cambiar el tamaño de la ventana o la apariencia. Es decoración: si falla, la página funciona igual.

/** Ruido de valores con semilla fija (el mismo dibujo en cada visita). */
function crearRuido(semilla = 7): (x: number, y: number) => number {
  const perm = new Uint8Array(512)
  const e = new Uint8Array(256)
  let sem = semilla
  for (let i = 0; i < 256; i++) e[i] = i
  for (let n = 255; n > 0; n--) {
    sem = (sem * 48271) % 2147483647
    const k = sem % (n + 1)
    const x = e[n]
    e[n] = e[k]
    e[k] = x
  }
  for (let i = 0; i < 512; i++) perm[i] = e[i & 255]
  const h = (x: number, y: number) => perm[(perm[x & 255] + y) & 255] / 255
  const ruido = (x: number, y: number) => {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const a = x - i
    const b = y - j
    const u = a * a * (3 - 2 * a)
    const v = b * b * (3 - 2 * b)
    const p = h(i, j)
    const q = h(i + 1, j)
    const r = h(i, j + 1)
    const s = h(i + 1, j + 1)
    const m = p + (q - p) * u
    return m + (r + (s - r) * u - m) * v
  }
  return (x, y) => {
    let t = 0
    let a = 0.5
    let f = 1
    for (let o = 0; o < 3; o++) {
      t += a * ruido(x * f, y * f)
      a *= 0.5
      f *= 2.03
    }
    return t / 0.875
  }
}

type Punto = [number, number]

/** Los segmentos de las curvas de nivel (marching squares) de una rejilla de valores. Devuelve [x1, y1, x2, y2] por segmento. */
export function segmentosDeNivel(vals: Float32Array, cols: number, rows: number, paso: number, nivel: number): number[] {
  const out: number[] = []
  const at = (r: number, c: number) => vals[r * (cols + 1) + c]
  const seg = (u: Punto, w: Punto) => out.push(u[0], u[1], w[0], w[1])
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const A = at(r, c)
      const B = at(r, c + 1)
      const D = at(r + 1, c)
      const E = at(r + 1, c + 1)
      const caso = (A > nivel ? 8 : 0) | (B > nivel ? 4 : 0) | (E > nivel ? 2 : 0) | (D > nivel ? 1 : 0)
      if (caso === 0 || caso === 15) continue
      const x0 = c * paso
      const y0 = r * paso
      const T: Punto = [x0 + (paso * (nivel - A)) / (B - A), y0]
      const R: Punto = [x0 + paso, y0 + (paso * (nivel - B)) / (E - B)]
      const Bo: Punto = [x0 + (paso * (nivel - D)) / (E - D), y0 + paso]
      const L: Punto = [x0, y0 + (paso * (nivel - A)) / (D - A)]
      switch (caso) {
        case 1: case 14: seg(L, Bo); break
        case 2: case 13: seg(Bo, R); break
        case 3: case 12: seg(L, R); break
        case 4: case 11: seg(T, R); break
        case 6: case 9: seg(T, Bo); break
        case 7: case 8: seg(L, T); break
        case 5: seg(L, T); seg(Bo, R); break
        case 10: seg(T, R); seg(L, Bo); break
      }
    }
  }
  return out
}

const PASO = 18
const NIVELES = 9

/** Pinta las curvas en el lienzo y las repinta al cambiar el tamaño o la apariencia. Devuelve cómo quitarlo. */
export function pintarCurvas(cv: HTMLCanvasElement): () => void {
  const g = cv.getContext('2d')
  if (!g) return () => undefined
  const fbm = crearRuido()
  const root = document.documentElement
  let marco = 0
  const pinta = () => {
    marco = 0
    const W = cv.clientWidth || window.innerWidth
    const H = cv.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.width = Math.round(W * dpr)
    cv.height = Math.round(H * dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    const oscuro = root.dataset.apariencia !== 'claro'
    const cols = Math.ceil(W / PASO) + 1
    const rows = Math.ceil(H / PASO) + 1
    const vals = new Float32Array((cols + 1) * (rows + 1))
    const escala = Math.max(H, 600)
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) vals[r * (cols + 1) + c] = fbm((1.6 * c * PASO) / escala, (1.6 * r * PASO) / escala)
    g.lineWidth = 1
    for (let lv = 0; lv < NIVELES; lv++) {
      const s = segmentosDeNivel(vals, cols, rows, PASO, 0.16 + lv * 0.085)
      g.beginPath()
      for (let i = 0; i < s.length; i += 4) {
        g.moveTo(s[i], s[i + 1])
        g.lineTo(s[i + 2], s[i + 3])
      }
      // Cobre de kywai.app (#e39a62); en claro, un cobre más hondo y más tenue para que no ensucie.
      g.strokeStyle = oscuro ? `rgba(227,154,98,${0.05 + lv * 0.014})` : `rgba(164,86,31,${0.04 + lv * 0.01})`
      g.stroke()
    }
  }
  const pedir = () => {
    if (!marco) marco = requestAnimationFrame(pinta)
  }
  pinta()
  window.addEventListener('resize', pedir)
  const vigia = new MutationObserver(pedir)
  vigia.observe(root, { attributes: true, attributeFilter: ['data-apariencia'] })
  return () => {
    window.removeEventListener('resize', pedir)
    vigia.disconnect()
    if (marco) cancelAnimationFrame(marco)
  }
}
