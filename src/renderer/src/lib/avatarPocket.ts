/**
 * El avatar de kywai pocket, copiado para la app y la web (19 dic 2026: «Solo va a ser un avatar, el del estilo
 * Pocket. Copia el avatar del estilo Pocket y ponlo en todos»). Es una traducción a TypeScript, línea a línea, de
 * dispositivos/kywai-pocket/kywai-pocket/avatar.h (más `anima` y `forma` de estilos.h y `muelle` de cara.h): misma
 * figura, mismos colores por estado y emoción, mismos ojos, misma boca y mismos movimientos. Si cambias uno, cambia el otro.
 *
 * Pinta en un búfer RGBA propio de 368×448 (la pantalla del pocket), con fondo transparente, sin WebGL.
 */

export const W = 368
export const H = 448

export enum Estado { REPOSO, ESCUCHA, PIENSA, HABLA, PROBLEMA }
export enum Emocion { NADA, FELIZ, MAREO, ENFADO }
export enum Tono { NEUTRO, ALEGRE, CURIOSO, DUDA }

type Pal = readonly (readonly number[])[]
const CALMA: Pal = [[110, 170, 255], [70, 110, 230], [20, 28, 80]]
const ATENTO: Pal = [[90, 232, 255], [40, 160, 220], [12, 40, 90]]
const PIENSA_: Pal = [[190, 120, 255], [100, 90, 255], [28, 20, 80]]
const CALIDO: Pal = [[255, 190, 110], [240, 120, 140], [70, 30, 110]]
const MAL: Pal = [[255, 110, 90], [190, 40, 60], [50, 10, 30]]
const ALEGRE_: Pal = [[255, 225, 90], [255, 140, 60], [255, 80, 140]]
const CURIOSO_: Pal = [[120, 255, 190], [40, 200, 200], [20, 60, 120]]
const DUDA_: Pal = [[180, 170, 255], [110, 100, 210], [34, 28, 80]]
const MAREO_: Pal = [[150, 255, 120], [200, 90, 255], [40, 20, 90]]
const ENFADO_: Pal = [[255, 100, 60], [210, 30, 30], [70, 8, 8]]

function paleta(estado: Estado, emo: Emocion, tono: Tono): Pal {
  if (emo === Emocion.FELIZ) return ALEGRE_
  if (emo === Emocion.MAREO) return MAREO_
  if (emo === Emocion.ENFADO) return ENFADO_
  if (estado === Estado.PROBLEMA) return MAL
  if (estado === Estado.PIENSA) return PIENSA_
  if (estado === Estado.ESCUCHA) return ATENTO
  if (tono === Tono.ALEGRE) return ALEGRE_
  if (tono === Tono.CURIOSO) return CURIOSO_
  if (tono === Tono.DUDA) return DUDA_
  return estado === Estado.HABLA ? CALIDO : CALMA
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const mn = Math.min
const mx = Math.max
const rnd = (a: number, b?: number): number => (b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a)))

/** Muelle en pasos cortos (como en la placa): estable aunque un fotograma tarde. */
function muelle(m: M, objetivo: number, dt: number, k = 120, d = 16): void {
  while (dt > 0) {
    const h = dt < 0.004 ? dt : 0.004
    m.v += (k * (objetivo - m.x) - d * m.v) * h
    m.x += m.v * h
    dt -= h
  }
  if (!Number.isFinite(m.x) || !Number.isFinite(m.v)) {
    m.x = objetivo
    m.v = 0
  }
}
interface M { x: number; v: number }
const m = (x = 0): M => ({ x, v: 0 })

const sat = clamp01
function smin(a: number, b: number, k: number): number {
  const h = sat(0.5 + (0.5 * (b - a)) / k)
  return b + (a - b) * h - k * h * (1 - h)
}
function dCaja(px: number, py: number, bx: number, by: number, r: number): number {
  const qx = Math.abs(px) - bx + r
  const qy = Math.abs(py) - by + r
  const ax = qx > 0 ? qx : 0
  const ay = qy > 0 ? qy : 0
  const dentro = qx > qy ? qx : qy
  return (dentro < 0 ? dentro : 0) + Math.sqrt(ax * ax + ay * ay) - r
}
function dSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay
  const l = vx * vx + vy * vy
  const h = l > 0 ? clamp01((wx * vx + wy * vy) / l) : 0
  return Math.hypot(wx - vx * h, wy - vy * h)
}

const CAB_AN = 84, CAB_AL = 96, CAB_RA = 78
const CUE_AN = 158, CUE_AL = 150, CUE_RA = 132

interface Figura {
  S: number; ox: number; oy: number
  hcx: number; hcy: number; hc: number; hs: number
  hsx: number; hsy: number
  bcx: number; bcy: number
  bola: number; bx: number; by: number; br: number
  nx0: number; ny0: number; nx1: number; ny1: number
  pinchos: number; t: number
}

function dFigura(f: Figura, x: number, y: number): number {
  const gx = f.ox + (x - f.ox) / f.S, gy = f.oy + (y - f.oy) / f.S
  const dx = gx - f.hcx, dy = gy - f.hcy
  const u = (dx * f.hc + dy * f.hs) / f.hsx, v = (-dx * f.hs + dy * f.hc) / f.hsy
  let dh = dCaja(u, v, CAB_AN, CAB_AL, CAB_RA) * (f.hsx < f.hsy ? f.hsx : f.hsy)
  if (f.pinchos > 0.01 && v < CAB_AL * 0.55) {
    const a = Math.atan2(v, u)
    const s = Math.sin(a * 11 + f.t * 2.6)
    const alto = f.pinchos * 14 * sat((CAB_AL * 0.55 - v) / 40)
    dh -= alto * (s > 0 ? s * s : 0)
  }
  const db = dCaja(gx - f.bcx, gy - f.bcy, CUE_AN, CUE_AL, CUE_RA)
  const dn = dSeg(gx, gy, f.nx0, f.ny0, f.nx1, f.ny1) - 38
  let d = smin(smin(dh, dn, 16), db, 22)
  if (f.bola > 0.001) {
    const dbo = Math.hypot(gx - f.bx, gy - f.by) - f.br
    d = d + (dbo - d) * f.bola
  }
  return d * f.S
}

/** El búfer: color ya multiplicado por su opacidad (0..255) y opacidad (0..1). */
class Lienzo {
  r = new Float32Array(W * H)
  g = new Float32Array(W * H)
  b = new Float32Array(W * H)
  a = new Float32Array(W * H)
  limpia(): void {
    this.r.fill(0); this.g.fill(0); this.b.fill(0); this.a.fill(0)
  }
  pon(i: number, cr: number, cg: number, cb: number): void {
    this.r[i] = cr; this.g[i] = cg; this.b[i] = cb; this.a[i] = 1
  }
  mezcla(i: number, cr: number, cg: number, cb: number, k: number): void {
    const q = 1 - k
    this.r[i] = this.r[i] * q + cr * k
    this.g[i] = this.g[i] * q + cg * k
    this.b[i] = this.b[i] * q + cb * k
    this.a[i] = this.a[i] * q + k
  }
  /** Copia a una ImageData (filas desde `y0`), deshaciendo la multiplicación por la opacidad. */
  vuelca(img: ImageData, y0: number): void {
    const d = img.data
    const filas = mn(img.height, H - y0), ancho = mn(img.width, W)
    for (let y = 0; y < filas; y++)
      for (let x = 0; x < ancho; x++) {
        const i = (y + y0) * W + x, o = (y * img.width + x) * 4, a = this.a[i]
        if (a < 0.002) { d[o + 3] = 0; continue }
        d[o] = this.r[i] / a; d[o + 1] = this.g[i] / a; d[o + 2] = this.b[i] / a; d[o + 3] = a * 255
      }
  }
}

// Los colores: degradado de 64 tonos de arriba abajo, desplazado por dos ondas para que parezca que fluye.
const lutR = new Float32Array(64), lutG = new Float32Array(64), lutB = new Float32Array(64)
const ondaX = new Int16Array(W), ondaY = new Int16Array(H)
function colores(c: number[], t: number, vel: number, top: number, alto: number): void {
  for (let i = 0; i < 64; i++) {
    const p = i / 63
    let k: number, a: number, b: number
    if (p < 0.5) { a = 0; b = 3; k = p * 2 } else { a = 3; b = 6; k = (p - 0.5) * 2 }
    k = k * k * (3 - 2 * k)
    const luz = 1.08 - 0.28 * p
    lutR[i] = mn(255, (c[a] + (c[b] - c[a]) * k) * luz)
    lutG[i] = mn(255, (c[a + 1] + (c[b + 1] - c[a + 1]) * k) * luz)
    lutB[i] = mn(255, (c[a + 2] + (c[b + 2] - c[a + 2]) * k) * luz)
  }
  const inv = 1 / alto
  for (let x = 0; x < W; x++) ondaX[x] = Math.round(63 * (0.09 * Math.sin(x * 0.021 + t * vel) + 0.04 * Math.sin(x * 0.047 - t * vel * 1.7)))
  for (let y = 0; y < H; y++) ondaY[y] = Math.round(63 * ((y - top) * inv + 0.05 * Math.sin(y * 0.018 - t * vel * 0.8)))
}
const indice = (x: number, y: number): number => {
  const i = ondaY[y] + ondaX[x]
  return i < 0 ? 0 : i > 63 ? 63 : i
}

const T = 8, GW = Math.floor(W / T) + 1, GH = Math.floor(H / T) + 1
const rejilla = new Float32Array(GW * GH)
function rellena(L: Lienzo, f: Figura, ax: number, ay: number, bx: number, by: number): void {
  const HALO = 10, FILO = 6, MARGEN = 3
  const gx0 = Math.floor(ax / T), gx1 = mn(GW - 1, Math.floor(bx / T) + 1), gy0 = Math.floor(ay / T), gy1 = mn(GH - 1, Math.floor(by / T) + 1)
  for (let j = gy0; j <= gy1; j++) for (let i = gx0; i <= gx1; i++) rejilla[j * GW + i] = dFigura(f, i * T, j * T)
  for (let j = gy0; j < gy1; j++) {
    const ty = j * T, ey = mn(H - 1, ty + T - 1)
    for (let i = gx0; i < gx1; i++) {
      const tx = i * T, ex = mn(W - 1, tx + T - 1)
      const d00 = rejilla[j * GW + i], d10 = rejilla[j * GW + i + 1], d01 = rejilla[(j + 1) * GW + i], d11 = rejilla[(j + 1) * GW + i + 1]
      const lo = mn(d00, d10, d01, d11), hi = mx(d00, d10, d01, d11)
      if (lo > HALO + MARGEN) continue
      if (hi < -(FILO + MARGEN)) {
        for (let y = ty; y <= ey; y++)
          for (let x = tx; x <= ex; x++) {
            const ix = indice(x, y)
            L.pon(y * W + x, lutR[ix], lutG[ix], lutB[ix])
          }
        continue
      }
      for (let y = ty; y <= ey; y++) {
        const fy = (y + 0.5 - ty) / T
        const dl = d00 + (d01 - d00) * fy, dr = d10 + (d11 - d10) * fy
        const paso = (dr - dl) / T
        let d = dl + paso * 0.5
        for (let x = tx; x <= ex; x++, d += paso) {
          if (d > HALO) continue
          const ix = indice(x, y), p = y * W + x
          if (d > 0) {
            const k = 1 - d / HALO
            L.mezcla(p, lutR[ix], lutG[ix], lutB[ix], 0.28 * k * k)
            continue
          }
          if (d < -FILO) { L.pon(p, lutR[ix], lutG[ix], lutB[ix]); continue }
          const k = 1 + d / FILO
          const s = 1 + 0.38 * k * k, luz = 30 * k * k
          const cr = mn(255, lutR[ix] * s + luz), cg = mn(255, lutG[ix] * s + luz), cb = mn(255, lutB[ix] * s + luz)
          const a = clamp01(0.5 - d)
          if (a >= 0.996) L.pon(p, cr, cg, cb)
          else L.mezcla(p, cr, cg, cb, a)
        }
      }
    }
  }
}

type Col = [number, number, number]
/** Una forma por distancias con borde suave y resplandor (`forma` de estilos.h). */
function forma(L: Lienzo, x0: number, y0: number, x1: number, y1: number, c: Col, f: (x: number, y: number) => number, halo: number, haloA: number, hc: Col): void {
  const ax = mx(0, Math.floor(x0 - halo - 2)), ay = mx(0, Math.floor(y0 - halo - 2))
  const bx = mn(W - 1, Math.ceil(x1 + halo + 2)), by = mn(H - 1, Math.ceil(y1 + halo + 2))
  const M_ = 2 * 5.66 + 1
  for (let ty = ay; ty <= by; ty += T) {
    const ey = mn(by, ty + T - 1)
    for (let tx = ax; tx <= bx; tx += T) {
      const ex = mn(bx, tx + T - 1)
      const dc = f((tx + ex + 1) * 0.5, (ty + ey + 1) * 0.5)
      if (dc > halo + M_) continue
      if (dc < -M_) {
        for (let y = ty; y <= ey; y++) for (let x = tx; x <= ex; x++) L.pon(y * W + x, c[0], c[1], c[2])
        continue
      }
      for (let y = ty; y <= ey; y++)
        for (let x = tx; x <= ex; x++) {
          const d = f(x + 0.5, y + 0.5)
          if (d > halo + 0.5) continue
          const p = y * W + x
          const a = clamp01(0.5 - d)
          if (halo > 0 && d > 0 && d < halo) {
            const k = 1 - d / halo
            L.mezcla(p, hc[0], hc[1], hc[2], haloA * k * k)
          }
          if (a >= 0.996) L.pon(p, c[0], c[1], c[2])
          else if (a > 0.004) L.mezcla(p, c[0], c[1], c[2], a)
        }
    }
  }
}

/** Lo que le dice la app en cada momento. */
export interface Entrada {
  estado: Estado
  /** Micrófono 0..1 al escuchar. Al hablar, amplitud del altavoz en unidades de 4000 PCM. */
  voz: number
  emocion?: Emocion
  tono?: Tono
}

/** Un avatar: guarda sus muelles y pinta un fotograma con `pinta`. */
export class AvatarPocket {
  private L = new Lienzo()
  // anima() de estilos.h
  private nivel = 0
  private onda = new Float32Array(5)
  private blink = m()
  private gx = m()
  private gy = m()
  private parpadeoEn = 1.5
  private miradaEn = 1
  private miraX = 0
  private miraY = 0
  private ladoPiensa = false
  // avatar::Estado
  private listo = false
  private col: M[] = Array.from({ length: 9 }, () => m())
  private giroOido = m()
  private tilt = m(); private hx = m(); private hy = m(); private sx = m(1); private sy = m(1); private bola = m()
  private pinchos = m(); private feliz = m(); private enfado = m(); private pena = m(); private ojo = m(1); private asiente = m()
  private cuerpo = m(); private vel = m(0.8); private boca = 0; private sonrisa = m()
  private antes = Estado.REPOSO
  private desde = 0
  private proxAsiente = 0
  private proxAlegre = 3
  private alegreHasta = 0
  private nivelAntes = 0
  private acentoEn = 0
  private lado = 1

  /** Pinta el fotograma del segundo `t` (avanzando `dt`) y lo deja en `img` a partir de la fila `y0`. */
  pinta(img: ImageData, e: Entrada, t: number, dt: number, y0 = 0): void {
    dt = mn(dt, 0.1)
    const L = this.L
    L.limpia()
    const estado = e.estado
    const emo = e.emocion ?? Emocion.NADA
    const tono = e.tono ?? Tono.NEUTRO

    // anima(): voz suavizada, parpadeo y mirada.
    if (estado !== this.antes) {
      this.nivel = 0
      this.onda.fill(0)
      if (estado === Estado.ESCUCHA) {
        this.miraX = this.miraY = 0
        this.miradaEn = t + 0.7
      }
    }
    this.nivel += (clamp01(e.voz) - this.nivel) * (1 - Math.exp(-dt * (e.voz > this.nivel ? 22 : 10)))
    let bb = 0
    if (t > this.parpadeoEn && estado !== Estado.PIENSA && emo !== Emocion.ENFADO) {
      bb = 1
      if (t > this.parpadeoEn + 0.13) this.parpadeoEn = t + 2.2 + rnd(3000) / 1000
    }
    if (bb > this.blink.x) muelle(this.blink, bb, dt, 1100, 48)
    else muelle(this.blink, bb, dt, 420, 38)
    if (t > this.miradaEn) {
      if (estado === Estado.PIENSA) {
        this.ladoPiensa = !this.ladoPiensa
        this.miraX = this.ladoPiensa ? 0.8 : -0.8; this.miraY = -0.7; this.miradaEn = t + 0.6 + rnd(700) / 1000
      } else if (estado === Estado.HABLA || estado === Estado.ESCUCHA) {
        this.miraX = rnd(-3, 4) / 10; this.miraY = rnd(-2, 3) / 10; this.miradaEn = t + 0.5 + rnd(600) / 1000
      } else if (this.miraX !== 0 && rnd(100) < 35) {
        this.miraX = 0; this.miraY = 0; this.miradaEn = t + 0.7 + rnd(1500) / 1000
      } else {
        this.miraX = rnd(-10, 11) / 10; this.miraY = rnd(-6, 7) / 10; this.miradaEn = t + 0.6 + rnd(2200) / 1000
      }
    }
    muelle(this.gx, this.miraX, dt, 700, 45)
    muelle(this.gy, this.miraY, dt, 700, 45)
    const g = { blink: clamp01(this.blink.x), gx: this.gx.x, gy: this.gy.x, nivel: this.nivel }

    // avatar::pinta()
    const pal = paleta(estado, emo, tono)
    if (!this.listo) {
      this.listo = true
      for (let i = 0; i < 9; i++) this.col[i].x = pal[Math.floor(i / 3)][i % 3]
      this.desde = t
    }
    for (let i = 0; i < 9; i++) muelle(this.col[i], pal[Math.floor(i / 3)][i % 3], dt, 14, 7)
    if (estado !== this.antes) {
      if (estado !== Estado.ESCUCHA) { this.sy.v += 1.6; this.sx.v -= 1.1 }
      this.antes = estado
      this.desde = t
    }
    const en = t - this.desde
    const voz = clamp01(g.nivel)

    let tilt = 0.035 * Math.sin(t * 0.7), hx = g.gx * 9, hy = 3 * Math.sin(t * 1.6), sx = 1, sy = 1 + 0.012 * Math.sin(t * 1.6)
    let bola = 0, pinchos = 0, feliz = 0, enfado = 0, pena = 0, ojo = 1, vel = 0.8
    switch (estado) {
      case Estado.ESCUCHA: {
        const u = clamp01(en / 0.64), saludo = 16 * u * u * (1 - u) * (1 - u), aire = Math.sin(t * 1.6)
        tilt = 0.19 + 0.058 * saludo + 0.016 * aire
        feliz = 0.39 + 0.09 * voz; ojo = 1.06 + 0.16 * saludo; vel = 1.2
        hx += 9; hy = 2 * aire - 4 - 7 * saludo
        sx = 1.045 + 0.04 * saludo; sy = sx + 0.008 * aire
        if (t > this.proxAsiente && voz > 0.1) { this.asiente.v += 70; this.proxAsiente = t + 1.6 + rnd(140) / 100 }
        break
      }
      case Estado.PIENSA:
        bola = en > 0.6 ? 1 : 0; vel = 3.2; ojo = 0.8; tilt = 0
        break
      case Estado.HABLA: {
        feliz = tono === Tono.ALEGRE ? 0.8 : 0.45; vel = 1.6
        pena = tono === Tono.DUDA ? 0.6 : 0
        const ritmo = 0.35 + voz
        hy = -voz * 8 - 3.5 * ritmo * Math.abs(Math.sin(t * 7.8))
        hx += 6 * Math.sin(t * 2.9) + 4 * this.lado
        sy = 1 + voz * 0.05; sx = 1 - voz * 0.03
        tilt = 0.06 * this.lado + 0.035 * Math.sin(t * 4.1)
        if (voz > 0.45 && this.nivelAntes <= 0.45 && t - this.acentoEn > 0.35) { this.asiente.v += 90; this.lado = -this.lado; this.acentoEn = t }
        break
      }
      case Estado.PROBLEMA:
        pena = 1; tilt = -0.08; hy = 6; vel = 0.5; ojo = 0.9
        break
      default:
        feliz = 0.34 + 0.035 * Math.sin(t * 1.6)
    }
    // Animada («está muy seria»): en reposo y escuchando, de vez en cuando se pone contenta y da un saltito.
    if (estado === Estado.REPOSO || estado === Estado.ESCUCHA) {
      if (t > this.proxAlegre) { this.alegreHasta = t + 1.4; this.proxAlegre = t + 6 + rnd(500) / 100 }
      if (t < this.alegreHasta) {
        const u = clamp01((this.alegreHasta - t) / 1.4), sonrisa = 16 * u * u * (1 - u) * (1 - u)
        feliz += (0.9 - feliz) * sonrisa
        hy -= 7 * sonrisa
        tilt += (estado === Estado.ESCUCHA ? 0.025 : 0.075 * this.lado) * sonrisa
      }
    }
    if (emo === Emocion.FELIZ) { feliz = 1; hy -= 6 * Math.abs(Math.sin(t * 7)); vel = 2 }
    else if (emo === Emocion.MAREO) { tilt = 0.16 * Math.sin(t * 4.2); hx += 10 * Math.sin(t * 3.1); vel = 3 }
    else if (emo === Emocion.ENFADO) { enfado = 1; pinchos = 1; vel = 2.4; tilt = 0.03 * Math.sin(t * 23) }
    this.nivelAntes = voz

    muelle(this.giroOido, estado === Estado.ESCUCHA ? 1 : 0, dt, 170, 23)
    muelle(this.tilt, tilt, dt, 90, 12)
    muelle(this.hx, hx, dt, 120, 14)
    muelle(this.hy, hy, dt, 220, 16)
    muelle(this.sx, sx, dt, 260, 12)
    muelle(this.sy, sy, dt, 260, 12)
    muelle(this.bola, bola, dt, 70, 13)
    muelle(this.pinchos, pinchos, dt, 120, 12)
    muelle(this.feliz, feliz, dt, 140, 16)
    muelle(this.enfado, enfado, dt, 140, 16)
    muelle(this.pena, pena, dt, 140, 16)
    muelle(this.ojo, ojo, dt, 200, 16)
    muelle(this.asiente, 0, dt, 180, 11)
    muelle(this.cuerpo, this.hy.x * 0.6, dt, 60, 10)
    muelle(this.vel, vel, dt, 20, 9)
    // Igual que en estilos.h. La boca sigue directamente el altavoz, sin el filtro de la cabeza.
    if (estado === Estado.HABLA) {
      const amplitud = mx(0, e.voz - 0.018)
      const meta = clamp01(1.05 * Math.sqrt(amplitud / (1 + amplitud)))
      this.boca += (meta - this.boca) * (1 - Math.exp(-dt * (meta > this.boca ? 64 : 30)))
      if (meta === 0 && this.boca < 0.025) this.boca = 0
    } else this.boca = 0
    const base = estado === Estado.REPOSO ? 0.67 : estado === Estado.ESCUCHA ? 0.8 : estado === Estado.HABLA ? 0.46 : 0.32
    const seria = mx(clamp01(this.pena.x), clamp01(this.enfado.x))
    const curva = base + (1 - base) * clamp01((this.feliz.x - 0.38) * 1.8)
    muelle(this.sonrisa, curva * (1 - seria) - seria, dt, 180, 21)

    const S = 1
    const cx = W * 0.5
    const asiente = this.asiente.x * 0.09
    const f: Figura = {
      S, ox: cx, oy: H * 0.55, t,
      hcx: cx + this.hx.x, hcy: 196 + this.hy.x + asiente,
      hc: Math.cos(this.tilt.x), hs: Math.sin(this.tilt.x),
      hsx: mx(0.8, mn(1.25, this.sx.x)), hsy: mx(0.8, mn(1.25, this.sy.x)),
      bcx: cx + this.hx.x * 0.35, bcy: 300 + CUE_AL + this.cuerpo.x * 0.5,
      bola: 0, bx: cx, by: 236 + 6 * Math.sin(t * 2.4), br: 92 + 4 * Math.sin(t * 3.3),
      nx0: 0, ny0: 0, nx1: 0, ny1: 0,
      pinchos: clamp01(this.pinchos.x)
    }
    const b = clamp01(this.bola.x)
    f.bola = b
    const nv = CAB_AL * 0.45 * f.hsy
    f.nx0 = f.hcx - nv * f.hs; f.ny0 = f.hcy + nv * f.hc
    f.nx1 = f.bcx; f.ny1 = f.bcy - CUE_AL + 30

    const top = f.oy + (mn(f.hcy - CAB_AL * f.hsy, f.by - f.br) - 18 - f.oy) * S
    const ax = mx(0, Math.floor(cx - (CUE_AN + 30) * S)), bx = mn(W - 1, Math.floor(cx + (CUE_AN + 30) * S))
    const ay = mx(0, Math.floor(top)), by = H - 1
    const col = this.col.map((c) => c.x)
    colores(col, t, this.vel.x, top + 6, (H - top) * 0.95)
    rellena(L, f, ax, ay, bx, by)

    // Un contorno por ojo, del óvalo al arco de la sonrisa.
    const giro = clamp01(this.giroOido.x) * (1 - b)
    const fe = clamp01(this.feliz.x), en_ = clamp01(this.enfado.x), pe = clamp01(this.pena.x)
    const uArco = clamp01((fe - 0.43) / 0.43) * (1 - mx(en_, pe))
    const arco = uArco * uArco * (3 - 2 * uArco)
    const ojoR = 13 * (1 - 0.25 * b)
    const parpado = mx(0.06, 1 - g.blink * 0.94 * (1 - arco))
    const ojoA = (21 * (1 - 0.3 * b) * this.ojo.x * (1 - arco) + 3.8 * arco) * parpado
    const sep = 33 * (1 - 0.2 * b) * (1 - 0.115 * giro), ojoY = -4 - 10 * b + asiente * 0.2
    const mx_ = g.gx * 11 + 24 * giro, my_ = g.gy * 8 - (estado === Estado.PIENSA ? 6 : 0)
    const blanco: Col = [250, 252, 255]
    const brillo: Col = [mn(255, col[0] * 0.5 + 140), mn(255, col[1] * 0.5 + 140), mn(255, col[2] * 0.5 + 140)]
    const ecx = f.hcx + (f.bx - f.hcx) * b, ecy = f.hcy + (f.by - 10 - f.hcy) * b
    const ec = f.hc + (1 - f.hc) * b, es = f.hs * (1 - b)
    for (let lado = -1; lado <= 1; lado += 2) {
      const lu = lado * sep + mx_, lv = ojoY + my_
      const ocx = f.ox + (ecx + lu * ec - lv * es - f.ox) * S, ocy = f.oy + (ecy + lu * es + lv * ec - f.oy) * S
      const rx = ojoR * S * (1 - (lado > 0 ? 0.23 : 0.04) * giro), ry = ojoA * S
      const tramo = rx * 0.72 * arco, punta = rx - tramo, curva = 8 * S * arco * parpado
      const caja = mx(rx, ry) + 14
      forma(L, ocx - caja, ocy - caja, ocx + caja, ocy + caja, blanco, (x, y) => {
        const dx = x - ocx, dy = y - ocy
        const u = dx * ec + dy * es, v = -dx * es + dy * ec
        const a = mx(0, Math.abs(u) - tramo) / punta, q = u / (0.72 * rx)
        const z = (v - curva * (mn(q * q, 1) - 0.62)) / ry
        let d = (Math.sqrt(a * a + z * z) - 1) * mn(punta, ry)
        if (en_ > 0.02) d = mx(d, -ry * (1 - 0.75 * en_) - lado * u * 0.55 * en_ - v)
        if (pe > 0.02) d = mx(d, -ry * (1 - 0.55 * pe) + lado * u * 0.5 * pe - v)
        return d
      }, 10 * S * (1 - 0.8 * fe), 0.4, brillo)
    }

    // La onda viaja hacia la cara. En silencio solo varía el brillo.
    if (estado === Estado.ESCUCHA) {
      const peso = [0.24, 0.62, 1, 0.68, 0.28]
      let entrada = Math.sqrt(clamp01((voz - 0.012) * 2.2))
      const paso = 1 - Math.exp(-dt * 24)
      for (let j = 0; j < 5; ++j) {
        this.onda[j] += (entrada - this.onda[j]) * paso
        entrada = this.onda[j]
        const luz = 0.5 + 0.5 * Math.cos(5 * en - j * 0.92)
        const k = (1 - b) * (0.42 + 0.58 * clamp01((en - 0.024 * j) * 6))
        const r = 3.3 * k, alto = peso[j] * (5 + 26 * entrada) * k
        if (r < 0.5) continue
        const brilloOnda = 0.51 + 0.34 * luz + 0.15 * entrada
        const color: Col = [(72 + 96 * entrada) * brilloOnda, 246 * brilloOnda, 255 * brilloOnda]
        const cy = f.hcy - 80 * f.hs, cx = f.hcx - 152 + 11 * j
        forma(L, cx - r, cy - alto - r, cx + r, cy + alto + r, color, (x, y) => {
          const dx = x - cx, dy = mx(0, Math.abs(y - cy) - alto)
          return Math.sqrt(dx * dx + dy * dy) - r
        }, 3 * k, 0.28, color)
      }
    }

    // La boca y los mofletes (igual que avatar.h): sonrisa corta, de trazo grueso y poca curva, que sonríe con los ojos
    // y con mofletes rosados, copiada de caras amistosas de referencia (emoji 🙂, mascotas «kawaii», robots de compañía).
    const salidaBoca = estado === Estado.HABLA ? clamp01((en + dt) * 15) : 0
    const escalaBoca = S * mx(1 - b * b * b, salidaBoca)
    if (escalaBoca > 0.08) {
      const ab = this.boca, so = mx(-1, mn(1, this.sonrisa.x))
      const h = clamp01(so), tr = mx(0, -so), mm = clamp01(ab * 3)
      const bu = mx_ * 0.8 + 4 * giro, bv = 44 + 14 * b * salidaBoca + my_ * 0.6 + asiente * 0.25
      const bcx = f.ox + (f.hcx + bu * f.hc - bv * f.hs - f.ox) * S, bcy = f.oy + (f.hcy + bu * f.hs + bv * f.hc - f.oy) * S
      const w = (9 + 6 * h) * escalaBoca, c = (-10 * h + 4 * tr) * escalaBoca / mx(1, w * w), gr = (5 + 1.4 * h) * escalaBoca * 0.5
      const rxo = (11.5 - 3 * ab) * escalaBoca, ryo = (2.5 + 14 * ab) * escalaBoca
      const caja = mx(w, rxo) + ryo + gr + 12
      if (w > 1)
        forma(L, bcx - caja, bcy - caja, bcx + caja, bcy + caja, blanco, (x, y) => {
          const dx = x - bcx, dy = y - bcy
          const u = dx * f.hc + dy * f.hs, v = -dx * f.hs + dy * f.hc
          const vs = v + c * w * w * 0.5, uu = u < -w ? -w : u > w ? w : u
          const ey = (vs - c * uu * uu) / Math.sqrt(1 + 4 * c * c * uu * uu), ex = u - uu
          const dt_ = Math.sqrt(ex * ex + ey * ey) - gr
          if (mm < 0.01) return dt_
          const dov = (Math.sqrt((u / rxo) * (u / rxo) + (v / ryo) * (v / ryo)) - 1) * mn(rxo, ryo)
          return dt_ + (dov - dt_) * mm
        }, 6 * S, 0.4, brillo)
      if (h > 0.05 && b < 0.5)
        for (let lado = -1; lado <= 1; lado += 2) {
          const lu = lado * (sep + 12) + 18 * giro, lv = ojoY + 25
          const mcx = f.ox + (f.hcx + lu * f.hc - lv * f.hs - f.ox) * S, mcy = f.oy + (f.hcy + lu * f.hs + lv * f.hc - f.oy) * S
          const rx = 13 * S, ry = 7 * S
          const x0 = mx(0, Math.floor(mcx - rx * 1.4)), x1 = mn(W - 1, Math.floor(mcx + rx * 1.4))
          const y0_ = mx(0, Math.floor(mcy - ry * 1.4)), y1 = mn(H - 1, Math.floor(mcy + ry * 1.4))
          for (let y = y0_; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
              const u = (x - mcx) / rx, v = (y - mcy) / ry, e = Math.sqrt(u * u + v * v)
              const a = 0.42 * h * fe * clamp01((1.3 - e) / 0.7)
              if (a > 0.01) L.mezcla(y * W + x, 255, 130, 165, a)
            }
        }
    }
    L.vuelca(img, y0)
  }
}
