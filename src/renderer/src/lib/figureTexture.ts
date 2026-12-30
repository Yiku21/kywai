// Acabados del cuerpo de los agentes (gominola, holográfico, galaxia, neón, purpurina…), para que no sean
// solo un color liso (23 nov 2026). Dos intentos anteriores no gustaron: dibujos planos («son solo líneas») y
// materiales realistas en gris (piedra, corcho, cuero: «están feas»). Este va en la línea de los personajes de «Crea tu
// agente»: cosas de gominola y caramelo, con brillo, color y profundidad. Cada acabado mezcla el color del agente con
// tonos vecinos (girando el tono), lo aclara u oscurece por zonas (más luz en el centro, borde más intenso) y, en
// algunos, mete cosas dentro (lunares suaves, burbujas, purpurina, estrellas, virutas).
//
// Es un filtro SVG que se pone al pelo del peluche (no a los ojos), en la ficha y el chat (PlushAvatar) y en el cartel del
// 3D (scene/plushCard.ts). Las medidas van en unidades de una caja de 300 de ancho: valen para cualquier tamaño.
import type { FigureTexture } from '@shared/agentFigure'

/** Cuerpo claro u oscuro: en uno muy claro, «más claro» no se ve y se cambia por «más intenso». */
export type TextureInk = 'claro' | 'oscuro'

const r = (v: number) => +v.toFixed(3)

/** Arma un filtro paso a paso. `k`: píxeles por unidad del motor; `o`: dónde está el 0; `g`: cuánto se agranda el grano. */
class F {
  parts: string[] = []
  layers: string[] = []
  /** Capas que salen fuera de la silueta (el resplandor del neón). */
  outside: string[] = []
  base = 'SourceGraphic'
  private n = 0
  constructor(
    readonly k: number,
    readonly o: number,
    readonly g: number,
    readonly ink: TextureInk,
    /** Sin movimiento (el sistema pide reducir el movimiento). */
    readonly still = false
  ) {}
  /** Una animación SMIL que se repite siempre; nada si va quieto. */
  anim(attr: string, values: (number | string)[], dur: number, begin = 0) {
    if (this.still) return ''
    return `<animate attributeName="${attr}" values="${values.join(';')}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`
  }
  id(p: string) {
    return `${p}${this.n++}`
  }
  u(v: number) {
    return r(v * this.k)
  }
  /** Medida de un grano (crece en las fichas pequeñas). */
  gu(v: number) {
    return r(v * this.k * this.g)
  }
  add(...s: string[]) {
    this.parts.push(...s)
  }
  // —— colores ——
  /** El color del agente con el tono girado, más o menos saturado. */
  hue(deg: number, sat = 1, input = 'SourceGraphic', sway?: { to: number; dur: number }) {
    const a = this.id('t')
    const move = sway ? this.anim('values', sway.to - deg === 360 ? [deg, sway.to] : [deg, sway.to, deg], sway.dur) : ''
    this.add(`<feColorMatrix in="${input}" type="hueRotate" values="${deg}" result="${a}">${move}</feColorMatrix>`)
    if (sat === 1) return a
    const b = this.id('s')
    this.add(`<feColorMatrix in="${a}" type="saturate" values="${sat}" result="${b}"/>`)
    return b
  }
  /** Mezcla con blanco (a > 0) o con negro (a < 0). */
  tone(input: string, a: number) {
    const id = this.id('c')
    const slope = r(1 - Math.abs(a))
    const icpt = a > 0 ? r(a) : 0
    this.add(
      `<feComponentTransfer in="${input}" result="${id}"><feFuncR type="linear" slope="${slope}" intercept="${icpt}"/><feFuncG type="linear" slope="${slope}" intercept="${icpt}"/><feFuncB type="linear" slope="${slope}" intercept="${icpt}"/></feComponentTransfer>`
    )
    return id
  }
  /** Más claro, o más intenso si el cuerpo ya es muy claro. */
  bright(input: string, a: number) {
    return this.ink === 'claro' ? this.tone(input, a) : this.tone(this.hue(0, 1.6, input), -a * 0.5)
  }
  flood(color: string) {
    const id = this.id('f')
    this.add(`<feFlood flood-color="${color}" result="${id}"/>`)
    return id
  }
  // —— máscaras (solo cuenta el canal alfa) ——
  noise(freq: [number, number], octaves: number, seed: number, table?: number[], type: 'fractalNoise' | 'turbulence' = 'fractalNoise') {
    const t = this.id('n')
    const a = this.id('na')
    this.add(
      `<feTurbulence type="${type}" baseFrequency="${r(freq[0] / (this.k * this.g))} ${r(freq[1] / (this.k * this.g))}" numOctaves="${octaves}" seed="${seed}" result="${t}"/>`,
      `<feColorMatrix in="${t}" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0" result="${a}"/>`
    )
    return table ? this.alpha(a, table) : a
  }
  /** El ruido en color (tres canales distintos): da manchas de arcoíris. */
  rainbow(freq: [number, number], seed: number) {
    const t = this.id('rb')
    const c = this.id('rc')
    this.add(
      `<feTurbulence type="fractalNoise" baseFrequency="${r(freq[0] / (this.k * this.g))} ${r(freq[1] / (this.k * this.g))}" numOctaves="2" seed="${seed}" result="${t}"/>`,
      // Estira cada canal para que los colores salgan vivos y deja el alfa entero.
      `<feComponentTransfer in="${t}" result="${c}"><feFuncR type="table" tableValues="0 0 1 1"/><feFuncG type="table" tableValues="0 0 1 1"/><feFuncB type="table" tableValues="0 0 1 1"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>`
    )
    return c
  }
  /**
   * Una tesela que se repite. Con `move`, el dibujo se desliza sin cortes (la tesela se corre un tamaño entero en
   * `dur` segundos): `dx`/`dy` es la dirección (−1, 0 o 1).
   */
  tile(w: number, h: number, body: string, defs = '', move?: { dx?: number; dy?: number; dur: number }) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`
    const t = this.id('ti')
    const m = this.id('tm')
    const o = r(this.o)
    const slide = move
      ? (move.dx ? this.anim('x', [o, r(this.o + move.dx * this.gu(w))], move.dur) : '') + (move.dy ? this.anim('y', [o, r(this.o + move.dy * this.gu(h))], move.dur) : '')
      : ''
    this.add(
      `<feImage href="data:image/svg+xml;utf8,${encodeURIComponent(svg)}" x="${o}" y="${o}" width="${this.gu(w)}" height="${this.gu(h)}" preserveAspectRatio="none" result="${t}">${slide}</feImage>`,
      `<feTile in="${t}" result="${m}"/>`
    )
    return m
  }
  /** Un degradado en las unidades del motor (la caja va de −150 a 150; y hacia abajo). */
  grad(x1: number, y1: number, x2: number, y2: number, stops: [number, number][], sweep?: { dur: number; pause: number }) {
    const st = stops.map(([off, a]) => `<stop offset="${off}" stop-color="#fff" stop-opacity="${a}"/>`).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="-200 -200 400 400"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${st}</linearGradient></defs><rect x="-200" y="-200" width="400" height="400" fill="url(#g)"/></svg>`
    const id = this.id('gr')
    const x0 = r(this.o - 200 * this.k)
    // Con `sweep`, el degradado cruza la forma de lado a lado (un destello) y espera `pause` segundos.
    let move = ''
    if (sweep && !this.still) {
      const total = sweep.dur + sweep.pause
      const t = r(sweep.dur / total)
      move = `<animate attributeName="x" values="${r(x0 - this.u(330))};${r(x0 + this.u(330))};${r(x0 + this.u(330))}" keyTimes="0;${t};1" dur="${total}s" repeatCount="indefinite"/>`
    }
    this.add(
      `<feImage href="data:image/svg+xml;utf8,${encodeURIComponent(svg)}" x="${sweep && !this.still ? r(x0 - this.u(330)) : x0}" y="${x0}" width="${this.u(400)}" height="${this.u(400)}" preserveAspectRatio="none" result="${id}">${move}</feImage>`
    )
    return id
  }
  /**
   * Una espiral de piruleta centrada en la forma. Es logarítmica: agrandarla un poco es lo mismo que girarla, así
   * que el giro se hace agrandando la imagen desde el centro y vuelve a empezar sin cortes.
   */
  swirl(arms: number, b: number, dur: number) {
    const parts: string[] = []
    const band = Math.PI / arms
    for (let a = 0; a < arms; a++) {
      const phase = (a * 2 * Math.PI) / arms
      const out: string[] = []
      const back: string[] = []
      for (let t = -12; t <= 24; t += 0.06) {
        const rad = Math.exp(b * t)
        out.push(`${r(rad * Math.cos(t + phase))},${r(rad * Math.sin(t + phase))}`)
        back.unshift(`${r(rad * Math.cos(t + phase + band))},${r(rad * Math.sin(t + phase + band))}`)
      }
      parts.push(`<polygon fill="#fff" points="${out.join(' ')} ${back.join(' ')}"/>`)
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="-200 -200 400 400">${parts.join('')}</svg>`
    const id = this.id('sw')
    const size = this.u(400)
    const x0 = r(this.o - size / 2)
    // Agrandar por e^(b·2π/brazos) equivale a girar un brazo entero.
    const s = Math.exp((b * 2 * Math.PI) / arms)
    const big = r(size * s)
    const x1 = r(this.o - (size * s) / 2)
    const grow = this.still
      ? ''
      : this.anim('width', [size, big], dur) + this.anim('height', [size, big], dur) + this.anim('x', [x0, x1], dur) + this.anim('y', [x0, x1], dur)
    this.add(
      `<feImage href="data:image/svg+xml;utf8,${encodeURIComponent(svg)}" x="${x0}" y="${x0}" width="${size}" height="${size}" preserveAspectRatio="none" result="${id}">${grow}</feImage>`
    )
    return id
  }
  alpha(input: string, table: number[]) {
    const id = this.id('a')
    this.add(`<feComponentTransfer in="${input}" result="${id}"><feFuncA type="table" tableValues="${table.join(' ')}"/></feComponentTransfer>`)
    return id
  }
  blur(input: string, sd: number, grain = false) {
    const id = this.id('b')
    this.add(`<feGaussianBlur in="${input}" stdDeviation="${grain ? this.gu(sd) : this.u(sd)}" result="${id}"/>`)
    return id
  }
  offset(input: string, dx: number, dy: number) {
    const id = this.id('o')
    this.add(`<feOffset in="${input}" dx="${this.u(dx)}" dy="${this.u(dy)}" result="${id}"/>`)
    return id
  }
  /** Mueve un ruido de ida y vuelta (`dx`, `dy` en unidades del motor) para que fluya. */
  drift(input: string, dx: number, dy: number, dur: number) {
    const id = this.id('d')
    const a = this.anim('dx', [0, this.u(dx), 0], dur) + this.anim('dy', [0, this.u(dy), 0], dur)
    this.add(`<feOffset in="${input}" dx="0" dy="0" result="${id}">${a}</feOffset>`)
    return id
  }
  private bend?: string
  /**
   * Curva un dibujo plano sobre el cuerpo, como si estuviera impreso en una pieza abombada: cerca del borde se aprieta
   * y se va hacia los lados. Saca la inclinación de cada punto de la silueta difuminada (dos luces rasantes, una de
   * lado y otra de abajo, dan cuánto mira a cada lado) y desplaza el dibujo con ella.
   */
  wrap(input: string, amount = 34) {
    if (!this.bend) {
      const h = this.blur('SourceAlpha', 26)
      const x = this.id('nx')
      const y = this.id('ny')
      const sc = this.u(70)
      // Con la luz a 30° de altura, una zona plana da 0,5 (sin desplazamiento).
      this.add(
        `<feDiffuseLighting in="${h}" surfaceScale="${sc}" diffuseConstant="1" lighting-color="#ff0000" result="${x}"><feDistantLight azimuth="0" elevation="30"/></feDiffuseLighting>`,
        `<feDiffuseLighting in="${h}" surfaceScale="${sc}" diffuseConstant="1" lighting-color="#00ff00" result="${y}"><feDistantLight azimuth="90" elevation="30"/></feDiffuseLighting>`
      )
      const both = this.id('xy')
      this.add(`<feComposite in="${x}" in2="${y}" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="${both}"/>`)
      // La luz sale a escalones (8 bits) y el dibujo temblaría: se alisa.
      this.bend = this.blur(both, 7)
    }
    const id = this.id('w')
    this.add(`<feDisplacementMap in="${input}" in2="${this.bend}" scale="${this.u(amount)}" xChannelSelector="R" yChannelSelector="G" result="${id}"/>`)
    return id
  }
  /** Lo de dentro de cada pieza, más fuerte en el centro. */
  center(radius: number, table = [0, 0, 0.25, 0.75, 1]) {
    return this.alpha(this.blur('SourceAlpha', radius), table)
  }
  /** El borde de cada pieza, por dentro. */
  rim(width: number, strength = 1) {
    const b = this.blur('SourceAlpha', width)
    const id = this.id('rim')
    this.add(`<feComposite in="SourceAlpha" in2="${b}" operator="out" result="${id}"/>`)
    return this.alpha(id, [0, Math.min(1, 1.6 * strength), Math.min(1, 2 * strength)])
  }
  times(a: string, b: string) {
    const id = this.id('x')
    this.add(`<feComposite in="${a}" in2="${b}" operator="in" result="${id}"/>`)
    return id
  }
  // —— capas ——
  /** Pinta `color` donde dice `mask`, con esta opacidad. */
  paint(color: string, mask: string, opacity = 1, where: 'in' | 'out' = 'in', pulse?: { min: number; dur: number; begin?: number }) {
    const c = this.id('p')
    this.add(`<feComposite in="${color}" in2="${mask}" operator="in" result="${c}"/>`)
    let out = c
    if (opacity !== 1 || pulse) {
      out = this.id('po')
      // Con `pulse`, la capa late entre `min` y su opacidad (centellea, respira).
      const beat = pulse ? this.anim('slope', [r(opacity), r(pulse.min), r(opacity)], pulse.dur, pulse.begin) : ''
      this.add(`<feComponentTransfer in="${c}" result="${out}"><feFuncA type="linear" slope="${r(opacity)}">${beat}</feFuncA></feComponentTransfer>`)
    }
    if (where === 'in') this.layers.push(out)
    else this.outside.push(out)
    return out
  }
  /** Una capa que se mezcla con lo de debajo (screen, soft-light, overlay…). */
  blend(color: string, mode: string, opacity = 1) {
    let top = color
    if (opacity !== 1) {
      top = this.id('bo')
      this.add(`<feComponentTransfer in="${color}" result="${top}"><feFuncA type="linear" slope="${r(opacity)}"/></feComponentTransfer>`)
    }
    const under = this.flatten()
    const id = this.id('bl')
    this.add(`<feBlend in="${top}" in2="${under}" mode="${mode}" result="${id}"/>`)
    this.base = id
    this.layers = []
  }
  /** Junta la base con las capas pintadas hasta ahora. */
  flatten() {
    if (!this.layers.length) return this.base
    const id = this.id('m')
    this.add(`<feMerge result="${id}"><feMergeNode in="${this.base}"/>${this.layers.map((l) => `<feMergeNode in="${l}"/>`).join('')}</feMerge>`)
    this.base = id
    this.layers = []
    return id
  }
  markup(id: string) {
    const body = this.flatten()
    const clip = this.id('clip')
    this.add(`<feComposite in="${body}" in2="SourceAlpha" operator="in" result="${clip}"/>`)
    const merge = [...this.outside, clip].map((l) => `<feMergeNode in="${l}"/>`).join('')
    return `<filter id="${id}" filterUnits="userSpaceOnUse" x="${r(this.o - 220 * this.k)}" y="${r(this.o - 220 * this.k)}" width="${this.u(440)}" height="${this.u(440)}" color-interpolation-filters="sRGB">
  ${this.parts.join('\n  ')}
  <feMerge>${merge}</feMerge>
</filter>`
  }
}

/** Gominola: más luz y más clara en el centro, borde más intenso. La base de lo que va «dentro». */
function jelly(f: F, glow = 0.55, breathe = false) {
  // Más clara y con más luz en el centro; con `breathe`, la luz de dentro respira despacio.
  f.paint(f.bright('SourceGraphic', 0.5), f.center(26), glow, 'in', breathe ? { min: glow * 0.45, dur: 3.2 } : undefined)
  f.paint(f.tone(f.hue(0, 1.6), -0.32), f.rim(10), 0.8)
}

const STAR = (x: number, y: number, s: number): string => {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? s * 0.42 : s
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`)
  }
  return `<polygon fill="#fff" points="${pts.join(' ')}"/>`
}

const HEART = (x: number, y: number, z: number) =>
  `<path fill="#fff" transform="translate(${x} ${y}) scale(${z})" d="M0 3.2C0-1 -6.2-3 -8.2 1.2C-10 5.4 -4.6 9 0 12.4C4.6 9 10 5.4 8.2 1.2C6.2-3 0-1 0 3.2Z"/>`
const SPARK = (x: number, y: number, z: number) =>
  `<path fill="#fff" d="M${x} ${y - z}Q${x + z * 0.16} ${y - z * 0.16} ${x + z} ${y}Q${x + z * 0.16} ${y + z * 0.16} ${x} ${y + z}Q${x - z * 0.16} ${y + z * 0.16} ${x - z} ${y}Q${x - z * 0.16} ${y - z * 0.16} ${x} ${y - z}Z"/>`

/** Un dibujo dentro de la gominola: curvado sobre el cuerpo, con el borde suave y un tono más claro. */
function inside(f: F, mask: string, color: string, opacity = 0.9, soft = 0.5, bend = true) {
  const flat = soft ? f.blur(mask, soft, true) : mask
  const m = bend ? f.wrap(flat) : flat
  f.paint(color, m, opacity)
  return m
}

const RECIPES: Record<Exclude<FigureTexture, 'liso'>, (f: F) => void> = {
  // —— Gominola y lo que lleva dentro ——
  gominola: (f) => {
    jelly(f, 1, true)
    // Un reflejo largo arriba, como en las chuches.
    const s = f.offset('SourceAlpha', 10, 16)
    const crescent = f.id('cr')
    f.add(`<feComposite in="SourceAlpha" in2="${s}" operator="out" result="${crescent}"/>`)
    f.paint(f.flood('#ffffff'), f.blur(crescent, 3), 0.65)
  },
  // Lunares que flotan despacio, curvados sobre el cuerpo.
  lunares: (f) => {
    jelly(f)
    inside(f, f.tile(44, 44, '<circle cx="11" cy="11" r="7" fill="#fff"/><circle cx="33" cy="33" r="7" fill="#fff"/>', '', { dx: 1, dy: -1, dur: 8 }), f.bright(f.hue(-20), 0.55), 0.9, 0.6)
  },
  // Rayas de caramelo que se deslizan.
  rayas: (f) => {
    jelly(f)
    inside(f, f.tile(36, 36, '<polygon fill="#fff" points="0,22 22,0 34,0 0,34"/><polygon fill="#fff" points="22,36 36,22 36,34 34,36"/>', '', { dx: 1, dur: 6 }), f.bright('SourceGraphic', 0.6), 0.75, 0.7, false)
  },
  // Corazones que suben.
  corazones: (f) => {
    jelly(f)
    inside(f, f.tile(52, 52, `${HEART(13, 11, 0.95)}${HEART(39, 37, 0.95)}`, '', { dy: -1, dur: 7 }), f.bright(f.hue(-15), 0.55), 0.9, 0.4)
  },
  // Burbujas que suben.
  burbujas: (f) => {
    jelly(f)
    const up = { dy: -1, dur: 3.5 }
    const ring = '<circle cx="16" cy="18" r="8" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="46" cy="42" r="11" fill="none" stroke="#fff" stroke-width="2"/><circle cx="20" cy="50" r="4.5" fill="none" stroke="#fff" stroke-width="1.4"/><circle cx="52" cy="12" r="3.5" fill="none" stroke="#fff" stroke-width="1.2"/><circle cx="13" cy="15" r="2.2" fill="#fff"/><circle cx="42" cy="38" r="3" fill="#fff"/>'
    const fill = '<circle cx="16" cy="18" r="8" fill="#fff"/><circle cx="46" cy="42" r="11" fill="#fff"/><circle cx="20" cy="50" r="4.5" fill="#fff"/><circle cx="52" cy="12" r="3.5" fill="#fff"/>'
    inside(f, f.tile(64, 64, fill, '', up), f.bright('SourceGraphic', 0.6), 0.35, 0)
    inside(f, f.tile(64, 64, ring, '', up), f.flood('#ffffff'), 0.8, 0.3)
  },
  // Chispas de tres tonos que centellean a destiempo.
  purpurina: (f) => {
    jelly(f, 0.4)
    const sets: [string, string, number][] = [
      [f.flood('#ffffff'), `${SPARK(8, 9, 5)}${SPARK(31, 27, 3.5)}${SPARK(20, 40, 2.5)}<circle cx="40" cy="8" r="1.3" fill="#fff"/>`, 0],
      [f.bright(f.hue(50, 1.4), 0.45), `${SPARK(26, 8, 4)}${SPARK(7, 30, 3)}<circle cx="16" cy="20" r="1.4" fill="#fff"/><circle cx="38" cy="40" r="1.2" fill="#fff"/>`, 0.45],
      [f.bright(f.hue(-60, 1.4), 0.45), `${SPARK(40, 19, 3.5)}${SPARK(14, 46, 3)}<circle cx="27" cy="34" r="1.3" fill="#fff"/><circle cx="4" cy="44" r="1" fill="#fff"/>`, 0.9]
    ]
    for (const [color, body, begin] of sets) {
      const m = f.wrap(f.tile(48, 48, body))
      f.paint(color, f.blur(m, 1.4, true), 0.85, 'in', { min: 0.1, dur: 1.3, begin })
      f.paint(color, m, 1, 'in', { min: 0.2, dur: 1.3, begin })
    }
  },
  // Estrellas que brillan y viajan despacio.
  estrellitas: (f) => {
    jelly(f)
    const stars = f.wrap(f.tile(60, 60, `${STAR(15, 16, 7)}${STAR(43, 40, 5)}${STAR(46, 12, 3)}${STAR(14, 46, 3.5)}`, '', { dx: -1, dur: 9 }))
    f.paint(f.bright('SourceGraphic', 0.7), f.blur(stars, 3, true), 0.9, 'in', { min: 0.2, dur: 1.6 })
    f.paint(f.flood('#ffffff'), stars, 0.95)
  },
  // Virutas de colores que caen.
  confeti: (f) => {
    jelly(f, 0.45)
    const bar = (x: number, y: number, a: number) => `<rect x="${x - 6}" y="${y - 2.2}" width="12" height="4.4" rx="2.2" fill="#fff" transform="rotate(${a} ${x} ${y})"/>`
    inside(f, f.tile(70, 70, `${bar(12, 14, 30)}${bar(50, 44, -40)}`, '', { dy: 1, dur: 5 }), f.bright(f.hue(140, 1.3), 0.25), 1, 0)
    inside(f, f.tile(70, 70, `${bar(40, 12, 70)}${bar(18, 52, -10)}`, '', { dy: 1, dur: 6.5 }), f.bright(f.hue(-110, 1.3), 0.25), 1, 0)
    inside(f, f.tile(70, 70, `${bar(56, 24, 15)}${bar(30, 34, -65)}`, '', { dy: 1, dur: 4.2 }), f.flood('#ffffff'), 0.95, 0)
  },
  // Espiral de piruleta que gira despacio.
  espiral: (f) => {
    jelly(f)
    inside(f, f.swirl(4, 0.24, 4), f.bright('SourceGraphic', 0.6), 0.8, 0.6, false)
  },
  // Desenfoque: manchas grandes de tonos vecinos, muy difuminadas, que se mueven despacio por dentro.
  desenfoque: (f) => {
    f.base = f.bright('SourceGraphic', 0.1)
    f.paint(f.hue(-80, 1.5), f.blur(f.drift(f.noise([0.013, 0.013], 1, 5, [0, 0, 0.4, 1, 1]), 45, 25, 8), 14), 1)
    f.paint(f.hue(80, 1.5), f.blur(f.drift(f.noise([0.013, 0.013], 1, 11, [0, 0, 0, 1, 1]), -35, 30, 10), 14), 1)
    f.paint(f.tone('SourceGraphic', 0.7), f.blur(f.drift(f.noise([0.015, 0.015], 1, 17, [0, 0, 0, 0.9, 1]), 30, -35, 12), 12), 0.8)
  },
  // —— Color ——
  // Dos tonos vecinos que se van turnando.
  degradado: (f) => {
    f.paint(f.bright(f.hue(10, 1, 'SourceGraphic', { to: -10, dur: 6 }), 0.4), f.grad(0, -120, 0, 40, [[0, 1], [1, 0]]), 1)
    f.paint(f.hue(-45, 1.25, 'SourceGraphic', { to: -25, dur: 6 }), f.grad(0, 140, 0, -20, [[0, 1], [1, 0]]), 1)
  },
  // Arcoíris que va cambiando de color, como una pegatina holográfica, con un destello que la cruza.
  holografico: (f) => {
    f.base = f.tone('SourceGraphic', 0.35)
    f.blend(f.hue(0, 1, f.wrap(f.rainbow([0.006, 0.016], 8), 50), { to: 360, dur: 5 }), 'soft-light', 0.9)
    f.blend(f.hue(180, 1, f.rainbow([0.01, 0.01], 3), { to: 540, dur: 7 }), 'screen', 0.3)
    f.paint(f.flood('#ffffff'), f.grad(-200, -60, 200, 60, [[0.45, 0], [0.5, 0.6], [0.55, 0]], { dur: 1.2, pause: 2.8 }), 1)
  },
  perla: (f) => {
    f.base = f.tone('SourceGraphic', 0.5)
    f.blend(f.hue(0, 1, f.rainbow([0.008, 0.012], 14), { to: 360, dur: 10 }), 'soft-light', 0.55)
    f.paint(f.flood('#ffffff'), f.center(30, [0, 0, 0.1, 0.5, 0.8]), 0.35)
  },
  // Nebulosas que se mueven y estrellas que titilan.
  galaxia: (f) => {
    // Cielo de noche (siempre azul muy oscuro) con nebulosas del color del agente.
    f.base = f.flood('#0c0b24')
    f.paint(f.tone(f.hue(0, 1.6), 0.1), f.blur(f.drift(f.noise([0.012, 0.012], 3, 21, [0, 0, 0, 0.6, 1]), 30, 10, 14), 4), 0.8)
    f.paint(f.bright(f.hue(-45, 1.6), 0.25), f.blur(f.drift(f.noise([0.016, 0.016], 3, 33, [0, 0, 0, 0, 0.7, 1]), -25, 12, 12), 4), 0.6)
    const stars = f.wrap(f.tile(70, 70, `${SPARK(12, 14, 3.5)}<circle cx="40" cy="20" r="1.2" fill="#fff"/><circle cx="58" cy="44" r="1.5" fill="#fff"/>${SPARK(30, 52, 2.5)}<circle cx="8" cy="60" r="1" fill="#fff"/><circle cx="50" cy="64" r="1.1" fill="#fff"/>`, '', { dx: -1, dur: 20 }))
    f.paint(f.flood('#ffffff'), f.blur(stars, 1.2, true), 0.8, 'in', { min: 0.1, dur: 1.8 })
    f.paint(f.flood('#ffffff'), stars, 1)
  },
  // Casi negro por dentro y un tubo de luz del color del agente por el borde, que zumba.
  neon: (f) => {
    f.base = f.tone(f.hue(0, 1.2), -0.82)
    f.paint(f.hue(0, 2.2), f.rim(10, 0.9), 0.95, 'in', { min: 0.5, dur: 1.8 })
    f.paint(f.tone(f.hue(0, 2.2), 0.6), f.rim(4, 1.3), 1)
    f.paint(f.flood('#ffffff'), f.rim(1.6, 1), 0.8)
  },
  // —— Brillantes ——
  metalizado: (f) => {
    f.base = f.hue(0, 1.4)
    f.paint(f.tone('SourceGraphic', 0.55), f.wrap(f.grad(-150, -150, 150, 150, [[0, 0], [0.3, 0.9], [0.42, 0], [0.6, 0], [0.7, 0.6], [0.8, 0]]), 60), 0.9)
    f.paint(f.tone('SourceGraphic', -0.45), f.wrap(f.grad(-150, -150, 150, 150, [[0.42, 0], [0.5, 0.8], [0.6, 0]]), 60), 0.8)
    f.paint(f.flood('#ffffff'), f.grad(-200, -60, 200, 60, [[0.45, 0], [0.5, 0.7], [0.55, 0]], { dur: 1.2, pause: 3 }), 1)
  },
  cristal: (f) => {
    const t = f.id('gl')
    f.add(`<feComponentTransfer in="SourceGraphic" result="${t}"><feFuncA type="linear" slope="0.5"/></feComponentTransfer>`)
    f.base = f.tone(t, 0.2)
    f.paint(f.flood('#ffffff'), f.rim(4, 1), 0.85)
    f.paint(f.flood('#ffffff'), f.grad(-200, -200, 200, 200, [[0.4, 0], [0.46, 0.75], [0.49, 0], [0.53, 0.45], [0.56, 0]], { dur: 1.4, pause: 2.4 }), 1)
  },
  // Mate y suave: el borde recoge la luz, como el terciopelo.
  terciopelo: (f) => {
    f.base = f.tone(f.hue(0, 1.25), -0.22)
    f.paint(f.bright('SourceGraphic', 0.55), f.rim(12, 0.9), 0.85)
  }
}

/**
 * Las recetas están pensadas para una forma grande (unos 200 px). En las pequeñas, lo de dentro (lunares, estrellas,
 * purpurina) sería de menos de un píxel: se agranda. Igual que el volumen, va por tamaños.
 */
const SIZES = [
  { id: 's', upTo: 44, grow: 2.4 },
  { id: 'm', upTo: 76, grow: 1.8 },
  { id: 'l', upTo: 140, grow: 1.3 },
  { id: 'xl', upTo: Infinity, grow: 1 }
] as const

const PREFIX = 'kywai-textura-'

/** Si el sistema pide menos movimiento, los acabados se quedan quietos. */
const stillPreferred = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function filterMarkup(id: string, texture: Exclude<FigureTexture, 'liso'>, ink: TextureInk, k: number, o: number, g: number): string {
  const f = new F(k, o, g, ink, stillPreferred())
  RECIPES[texture](f)
  return f.markup(id)
}

let defs: SVGDefsElement | null = null
const made = new Set<string>()

function holder(): SVGDefsElement | null {
  if (defs) return defs
  if (typeof document === 'undefined' || !document.body) return null
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none'
  box.innerHTML = '<svg width="0" height="0" focusable="false"><defs></defs></svg>'
  document.body.appendChild(box)
  defs = box.querySelector('defs')
  return defs
}

function ensure(id: string, markup: () => string): void {
  if (made.has(id)) return
  const d = holder()
  if (!d) return
  made.add(id)
  d.insertAdjacentHTML('beforeend', markup())
}

/** Si un color de cuerpo es muy claro (ahí «más claro» no se nota). */
export function textureInk(body: string): TextureInk {
  const n = parseInt(body.slice(1), 16)
  if (!Number.isFinite(n)) return 'claro'
  const lum = 0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)
  return lum > 200 ? 'oscuro' : 'claro'
}

const known = (t: FigureTexture | undefined): t is Exclude<FigureTexture, 'liso'> => !!t && t !== 'liso' && t in RECIPES

/**
 * El filtro del acabado para una caja de `px` píxeles (el peluche de un agente, PlushAvatar): el 0 en el centro y las
 * medidas a la escala de la caja. Va por tamaños redondeados, para no crear un filtro por cada medida. null si es liso.
 */
export function figureTextureBoxFilter(texture: FigureTexture | undefined, body: string, px: number): string | null {
  if (!known(texture)) return null
  const ink = textureInk(body)
  const box = BOXES.find((x) => px <= x) ?? BOXES[BOXES.length - 1]
  const sz = SIZES.find((x) => box <= x.upTo) ?? SIZES[SIZES.length - 1]
  const id = `${PREFIX}${texture}-${ink}-caja${box}`
  ensure(id, () => filterMarkup(id, texture, ink, box / 300, box / 2, sz.grow))
  return `url(#${id})`
}
const BOXES = [24, 32, 48, 64, 96, 128, 192, 256, 384]
